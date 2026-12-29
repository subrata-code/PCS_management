import { z } from 'zod';

// ---------------------------------------------------------------------------
// Policy Documents (for Ask HR RAG grounding)
// ---------------------------------------------------------------------------
export const createPolicyDocSchema = z.object({
  title: z.string().trim().min(2).max(160),
  sectionTitle: z.string().trim().min(2).max(120),
  category: z.enum(['leave', 'attendance', 'conduct', 'benefits', 'it', 'general']).default('general'),
  content: z.string().trim().min(10).max(12_000),
});
export type CreatePolicyDocInput = z.infer<typeof createPolicyDocSchema>;

export interface PolicyDocumentDto {
  id: string;
  title: string;
  sectionTitle: string;
  category: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// 1. Ask HR
// ---------------------------------------------------------------------------
export const askHrSchema = z.object({
  question: z.string().trim().min(3, 'Enter a question').max(600),
});

export interface AskHrCitation {
  policyId: string;
  title: string;
  sectionTitle: string;
  excerpt: string;
}

export interface AskHrResponse {
  answer: string;
  found: boolean;
  citations: AskHrCitation[];
  suggestTicket: boolean;
  mode: 'gemini' | 'local_search';
}

// ---------------------------------------------------------------------------
// 2. Command Bar (Ctrl+K) — always returns a preview requiring confirmation
// ---------------------------------------------------------------------------
export const commandParseSchema = z.object({
  query: z.string().trim().min(2).max(300),
});

export type CommandActionKind =
  | 'navigate'
  | 'apply_leave_preview'
  | 'raise_ticket_preview'
  | 'ask_hr_redirect'
  | 'unknown';

export interface CommandParseResponse {
  kind: CommandActionKind;
  summary: string;
  requiresConfirmation: boolean;
  targetPath?: string;
  suggestedPayload?: Record<string, string>;
  mode: 'gemini' | 'local_parser';
}

// ---------------------------------------------------------------------------
// 3. Leave Clash Insight (Admin / HR)
// ---------------------------------------------------------------------------
export const leaveClashInsightSchema = z.object({
  department: z.string().trim().max(80).optional(),
  fromDate: z.string().trim().min(8).max(30).optional(),
  toDate: z.string().trim().min(8).max(30).optional(),
});

export interface LeaveClashInsightResponse {
  summary: string;
  riskLevel: 'low' | 'medium' | 'high';
  awayCount: number;
  teamSize: number;
  awayPct: number;
  overlappingRequests: Array<{ employeeName: string; fromDate: string; toDate: string; status: string }>;
  mode: 'gemini' | 'local_analysis';
}

// ---------------------------------------------------------------------------
// 4. Draft Helper (Announcements & Letters — human edits and sends)
// ---------------------------------------------------------------------------
export const draftHelperSchema = z.object({
  kind: z.enum(['announcement', 'offer_letter', 'experience_letter']),
  tone: z.enum(['formal', 'warm', 'concise']).default('formal'),
  topic: z.string().trim().min(3).max(200),
  keyPoints: z.string().trim().max(1500).optional(),
});

export interface DraftHelperResponse {
  subject: string;
  body: string;
  notice: string;
  mode: 'gemini' | 'local_template';
}

// ---------------------------------------------------------------------------
// 5. Weekly Attendance Summary (Admin / HR)
// ---------------------------------------------------------------------------
export interface WeeklySummaryResponse {
  periodLabel: string;
  narrative: string;
  metrics: {
    totalRecords: number;
    lateCount: number;
    halfDayCount: number;
    overtimeCount: number;
    absentCount: number;
    activeEmployees: number;
  };
  flags: string[];
  mode: 'gemini' | 'local_analysis';
}
