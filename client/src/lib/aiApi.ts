import type {
  AskHrResponse,
  CommandParseResponse,
  CreatePolicyDocInput,
  DraftHelperResponse,
  LeaveClashInsightResponse,
  PolicyDocumentDto,
  WeeklySummaryResponse,
} from '@office-pulse/shared';
import { apiRequest } from './api';

export const aiApi = {
  policies: () => apiRequest<{ policies: PolicyDocumentDto[] }>('/ai/policies'),
  createPolicy: (body: CreatePolicyDocInput) =>
    apiRequest<{ policy: PolicyDocumentDto }>('/ai/policies', { method: 'POST', body }),
  deletePolicy: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/ai/policies/${id}`, { method: 'DELETE' }),
  askHr: (question: string) =>
    apiRequest<AskHrResponse>('/ai/ask-hr', { method: 'POST', body: { question } }),
  parseCommand: (query: string) =>
    apiRequest<CommandParseResponse>('/ai/command', { method: 'POST', body: { query } }),
  leaveClashInsight: (body: { department?: string; fromDate?: string; toDate?: string }) =>
    apiRequest<LeaveClashInsightResponse>('/ai/leave-clash-insight', { method: 'POST', body }),
  draftHelper: (body: {
    kind: 'announcement' | 'offer_letter' | 'experience_letter';
    tone: 'formal' | 'warm' | 'concise';
    topic: string;
    keyPoints?: string;
  }) => apiRequest<DraftHelperResponse>('/ai/draft-helper', { method: 'POST', body }),
  weeklySummary: () => apiRequest<WeeklySummaryResponse>('/ai/weekly-summary'),
};
