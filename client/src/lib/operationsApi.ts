import type {
  AnnouncementDto,
  AssetDto,
  CandidateDto,
  CandidateStage,
  CompleteReviewInput,
  CreateAnnouncementInput,
  CreateAssetInput,
  CreateCandidateInput,
  CreateGoalInput,
  CreateJobOpeningInput,
  CreateReferralInput,
  CreateReviewCycleInput,
  CreateTaskInput,
  CreateTicketInput,
  GoalDto,
  JobOpeningDto,
  ReviewCycleDto,
  ReviewDto,
  SubmitSelfReviewInput,
  TaskDto,
  TicketDto,
  UpdateGoalInput,
  UpdateTaskInput,
  UpdateTicketInput,
} from '@office-pulse/shared';
import { apiRequest } from './api';

export const recruitmentApi = {
  jobs: () => apiRequest<{ jobs: JobOpeningDto[] }>('/recruitment/jobs'),
  createJob: (body: CreateJobOpeningInput) =>
    apiRequest<{ job: JobOpeningDto }>('/recruitment/jobs', { method: 'POST', body }),
  candidates: () => apiRequest<{ candidates: CandidateDto[] }>('/recruitment/candidates'),
  createCandidate: (body: CreateCandidateInput) =>
    apiRequest<{ candidate: CandidateDto }>('/recruitment/candidates', { method: 'POST', body }),
  refer: (body: CreateReferralInput) =>
    apiRequest<{ candidate: CandidateDto }>('/recruitment/referrals', { method: 'POST', body }),
  updateCandidate: (id: string, body: { stage?: CandidateStage; notes?: string }) =>
    apiRequest<{ candidate: CandidateDto }>(`/recruitment/candidates/${id}`, {
      method: 'PATCH',
      body,
    }),
};

export const performanceApi = {
  cycles: () => apiRequest<{ cycles: ReviewCycleDto[] }>('/performance/cycles'),
  createCycle: (body: CreateReviewCycleInput) =>
    apiRequest<{ cycle: ReviewCycleDto }>('/performance/cycles', { method: 'POST', body }),
  reviews: () => apiRequest<{ reviews: ReviewDto[] }>('/performance/reviews'),
  submitSelf: (body: SubmitSelfReviewInput) =>
    apiRequest<{ review: ReviewDto }>('/performance/reviews/self', { method: 'POST', body }),
  completeReview: (id: string, body: CompleteReviewInput) =>
    apiRequest<{ review: ReviewDto }>(`/performance/reviews/${id}`, { method: 'PATCH', body }),
  goals: () => apiRequest<{ goals: GoalDto[] }>('/performance/goals'),
  createGoal: (body: CreateGoalInput) =>
    apiRequest<{ goal: GoalDto }>('/performance/goals', { method: 'POST', body }),
  updateGoal: (id: string, body: UpdateGoalInput) =>
    apiRequest<{ goal: GoalDto }>(`/performance/goals/${id}`, { method: 'PATCH', body }),
  tasks: () => apiRequest<{ tasks: TaskDto[] }>('/performance/tasks'),
  createTask: (body: CreateTaskInput) =>
    apiRequest<{ task: TaskDto }>('/performance/tasks', { method: 'POST', body }),
  updateTask: (id: string, body: UpdateTaskInput) =>
    apiRequest<{ task: TaskDto }>(`/performance/tasks/${id}`, { method: 'PATCH', body }),
};

export const assetsApi = {
  list: () => apiRequest<{ assets: AssetDto[] }>('/assets'),
  create: (body: CreateAssetInput) =>
    apiRequest<{ asset: AssetDto }>('/assets', { method: 'POST', body }),
  assign: (id: string, body: { assigneeUserId: string; conditionNote?: string }) =>
    apiRequest<{ asset: AssetDto }>(`/assets/${id}/assign`, { method: 'POST', body }),
  returnAsset: (id: string, conditionNote?: string) =>
    apiRequest<{ asset: AssetDto }>(`/assets/${id}/return`, {
      method: 'POST',
      body: { conditionNote },
    }),
  reportIssue: (id: string, issueNote: string) =>
    apiRequest<{ asset: AssetDto }>(`/assets/${id}/report-issue`, {
      method: 'POST',
      body: { issueNote },
    }),
};

export const helpdeskApi = {
  list: () => apiRequest<{ tickets: TicketDto[] }>('/helpdesk'),
  create: (body: CreateTicketInput) =>
    apiRequest<{ ticket: TicketDto }>('/helpdesk', { method: 'POST', body }),
  update: (id: string, body: UpdateTicketInput) =>
    apiRequest<{ ticket: TicketDto }>(`/helpdesk/${id}`, { method: 'PATCH', body }),
  addComment: (id: string, message: string) =>
    apiRequest<{ ticket: TicketDto }>(`/helpdesk/${id}/comments`, {
      method: 'POST',
      body: { message },
    }),
};

export const announcementsApi = {
  list: () => apiRequest<{ announcements: AnnouncementDto[] }>('/announcements'),
  create: (body: CreateAnnouncementInput) =>
    apiRequest<{ announcement: AnnouncementDto }>('/announcements', { method: 'POST', body }),
  acknowledge: (id: string) =>
    apiRequest<{ announcement: AnnouncementDto }>(`/announcements/${id}/acknowledge`, {
      method: 'POST',
    }),
};
