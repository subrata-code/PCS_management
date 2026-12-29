import type {
  AskHrCitation,
  CommandParseResponse,
  Role,
} from '@office-pulse/shared';
import type { PolicyDocumentRecord } from './policyStore.js';

/**
 * Strips sensitive Indian identifiers (PAN, Aadhaar, bank numbers, salary figures)
 * before any text is sent to an external AI model (Section 9 AI safety).
 */
export function sanitizeForAi(input: string): string {
  return input
    // PAN pattern: ABCDE1234F
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[REDACTED_PAN]')
    // Aadhaar pattern: 12 digits with optional spaces/dashes
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_AADHAAR]')
    // Explicit bank/account number mentions
    .replace(
      /(?:account(?:\s*no\.?|\s*number)?|a\/c|iban|ifsc)\s*[:#-]?\s*[A-Z0-9]{6,20}/gi,
      '[REDACTED_BANK_INFO]',
    )
    // Explicit salary/CTC/INR figures
    .replace(
      /(?:salary|ctc|pay|compensation|gross|net)\s*(?:is|of|:|=)?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?(?:\s*(?:lpa|lakhs?|crores?|per\s*month|pm|pa))?/gi,
      '[REDACTED_SALARY]',
    );
}

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'a', 'an', 'of', 'to', 'in', 'for', 'on', 'with',
  'and', 'or', 'can', 'i', 'my', 'me', 'we', 'our', 'how', 'what', 'when', 'where',
  'does', 'do', 'if', 'about', 'tell', 'many', 'days', 'get', 'have', 'has',
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function rankPolicySections(
  question: string,
  docs: PolicyDocumentRecord[],
  maxResults = 3,
): AskHrCitation[] {
  const qTokens = tokenizeForSearch(question);
  if (qTokens.length === 0 || docs.length === 0) return [];

  const scored = docs
    .map((doc) => {
      const hay = `${doc.title} ${doc.sectionTitle} ${doc.category} ${doc.content}`.toLowerCase();
      let score = 0;
      for (const token of qTokens) {
        if (doc.title.toLowerCase().includes(token)) score += 3;
        if (doc.sectionTitle.toLowerCase().includes(token)) score += 3;
        if (doc.category.toLowerCase().includes(token)) score += 2;
        if (hay.includes(token)) score += 1;
      }
      return { doc, score };
    })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults);

  return scored.map(({ doc }) => ({
    policyId: doc.id,
    title: doc.title,
    sectionTitle: doc.sectionTitle,
    excerpt: doc.content.slice(0, 320).trim(),
  }));
}

export async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string | null> {
  if (!params.apiKey) return null;

  const safeSystem = sanitizeForAi(params.systemPrompt);
  const safeUser = sanitizeForAi(params.userPrompt);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: safeSystem }] },
        contents: [{ role: 'user', parts: [{ text: safeUser }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 700,
        },
      }),
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function nextWeekdayDateIso(targetDayName: string, now = new Date()): string | null {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const targetIdx = days.indexOf(targetDayName.toLowerCase());
  if (targetIdx < 0) return null;
  const currentIdx = now.getUTCDay();
  let delta = (targetIdx - currentIdx + 7) % 7;
  if (delta === 0) delta = 7;
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + delta));
  return target.toISOString().slice(0, 10);
}

export function parseCommandLocally(query: string, role: Role, now = new Date()): CommandParseResponse {
  const lower = query.toLowerCase().trim();

  // Leave preview: e.g. "apply leave next friday"
  if (/\b(apply|request|take|book)\b.*\bleave\b/.test(lower)) {
    const dayMatch = lower.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
    const suggestedDate = dayMatch?.[1] ? nextWeekdayDateIso(dayMatch[1], now) : null;
    return {
      kind: 'apply_leave_preview',
      summary: suggestedDate
        ? `Open Leave page to review and confirm a leave request starting ${suggestedDate}.`
        : 'Open Leave page to pick dates and confirm your leave request.',
      requiresConfirmation: true,
      targetPath: '/leave',
      suggestedPayload: suggestedDate ? { fromDate: suggestedDate, toDate: suggestedDate } : undefined,
      mode: 'local_parser',
    };
  }

  // Helpdesk ticket preview
  if (/\b(raise|create|open|file)\b.*\b(ticket|helpdesk|issue)\b/.test(lower)) {
    return {
      kind: 'raise_ticket_preview',
      summary: 'Open Helpdesk to review and submit a support ticket.',
      requiresConfirmation: true,
      targetPath: '/helpdesk',
      suggestedPayload: { subject: query.slice(0, 80) },
      mode: 'local_parser',
    };
  }

  // Direct navigation shortcuts respecting role permissions
  const navTargets: Array<{ match: RegExp; path: string; label: string; allowed?: Role[] }> = [
    { match: /\b(attendance|check.?in|heatmap)\b/, path: '/attendance', label: 'Attendance' },
    { match: /\b(leave|holiday)\b/, path: '/leave', label: 'Leave' },
    { match: /\b(payroll|payslip|salary)\b/, path: '/payroll', label: 'Payroll & Payslips' },
    { match: /\b(document|letter|offer)\b/, path: '/documents', label: 'Documents' },
    { match: /\b(hiring|recruit|job|referral|candidate)\b/, path: '/recruitment', label: 'Recruitment' },
    { match: /\b(review|performance|goal|task)\b/, path: '/performance', label: 'Performance & Tasks' },
    { match: /\b(asset|laptop|device)\b/, path: '/assets', label: 'Assets' },
    { match: /\b(helpdesk|ticket|support)\b/, path: '/helpdesk', label: 'Helpdesk' },
    { match: /\b(announcement|notice)\b/, path: '/announcements', label: 'Notice Board' },
    { match: /\b(directory|employee|team|org)\b/, path: '/employees', label: 'Directory' },
    { match: /\b(company setup|settings|shift|department)\b/, path: '/company-setup', label: 'Company Setup', allowed: ['admin', 'hr'] },
    { match: /\b(ask hr|policy|assistant|ai)\b/, path: '/assistant', label: 'Ask HR & AI Assistant' },
    { match: /\b(workspace|dashboard|home|desk|control room)\b/, path: '/workspace', label: 'Workspace' },
  ];

  for (const target of navTargets) {
    if (target.match.test(lower)) {
      if (target.allowed && !target.allowed.includes(role)) {
        return {
          kind: 'unknown',
          summary: `Your role (${role}) does not have permission to open ${target.label}.`,
          requiresConfirmation: false,
          mode: 'local_parser',
        };
      }
      return {
        kind: 'navigate',
        summary: `Navigate to ${target.label}.`,
        requiresConfirmation: false,
        targetPath: target.path,
        mode: 'local_parser',
      };
    }
  }

  return {
    kind: 'ask_hr_redirect',
    summary: `No direct action matched "${query}". Try asking HR in the policy assistant.`,
    requiresConfirmation: true,
    targetPath: '/assistant',
    suggestedPayload: { question: query },
    mode: 'local_parser',
  };
}
