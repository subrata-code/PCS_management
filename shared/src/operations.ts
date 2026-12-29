import { z } from 'zod';

// ---------------------------------------------------------------------------
// Recruitment
// ---------------------------------------------------------------------------
export const JOB_STATUSES = ['open', 'paused', 'closed'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const CANDIDATE_STAGES = [
  'applied',
  'screening',
  'interview',
  'offer',
  'joined',
  'rejected',
] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];

export const CANDIDATE_STAGE_LABELS: Record<CandidateStage, string> = {
  applied: 'Applied',
  screening: 'Screening',
  interview: 'Interview',
  offer: 'Offer',
  joined: 'Joined',
  rejected: 'Rejected',
};

export const CANDIDATE_SOURCES = ['direct', 'referral', 'agency', 'portal'] as const;
export type CandidateSource = (typeof CANDIDATE_SOURCES)[number];

export const createJobOpeningSchema = z.object({
  title: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(80).default('India · Hybrid'),
  openings: z.coerce.number().int().min(1).max(100).default(1),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(JOB_STATUSES).default('open'),
});
export type CreateJobOpeningInput = z.infer<typeof createJobOpeningSchema>;

export const updateJobOpeningSchema = createJobOpeningSchema.partial();

export const createCandidateSchema = z.object({
  jobOpeningId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(30).optional(),
  source: z.enum(CANDIDATE_SOURCES).default('direct'),
  resumeNote: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(1000).optional(),
});
export type CreateCandidateInput = z.infer<typeof createCandidateSchema>;

export const createReferralSchema = z.object({
  jobOpeningId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(30).optional(),
  resumeNote: z.string().trim().max(1000).optional(),
});
export type CreateReferralInput = z.infer<typeof createReferralSchema>;

export const updateCandidateSchema = z.object({
  stage: z.enum(CANDIDATE_STAGES).optional(),
  notes: z.string().trim().max(1000).optional(),
  interviewDate: z.string().trim().max(40).nullable().optional(),
});
export type UpdateCandidateInput = z.infer<typeof updateCandidateSchema>;

export interface JobOpeningDto {
  id: string;
  title: string;
  department: string;
  location: string;
  openings: number;
  description: string | null;
  status: JobStatus;
  createdAt: string;
}

export interface CandidateDto {
  id: string;
  jobOpeningId: string;
  jobTitle?: string;
  name: string;
  email: string;
  phone: string | null;
  source: CandidateSource;
  stage: CandidateStage;
  referredByUserId: string | null;
  resumeNote: string | null;
  notes: string | null;
  interviewDate: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Performance (ReviewCycle, Review, Goal, Task)
// ---------------------------------------------------------------------------
export const REVIEW_CYCLE_STATUSES = ['draft', 'active', 'closed'] as const;
export type ReviewCycleStatus = (typeof REVIEW_CYCLE_STATUSES)[number];

export const REVIEW_STATUSES = ['pending', 'self_submitted', 'completed'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const createReviewCycleSchema = z.object({
  title: z.string().trim().min(2).max(120),
  periodLabel: z.string().trim().min(2).max(60),
  startDate: z.string().trim().min(8).max(40),
  endDate: z.string().trim().min(8).max(40),
  status: z.enum(REVIEW_CYCLE_STATUSES).default('active'),
});
export type CreateReviewCycleInput = z.infer<typeof createReviewCycleSchema>;

export const updateReviewCycleSchema = createReviewCycleSchema.partial();

export const submitSelfReviewSchema = z.object({
  cycleId: z.string().trim().min(1),
  selfSummary: z.string().trim().min(10, 'Add a brief summary (min 10 characters)').max(3000),
  selfRating: z.coerce.number().int().min(1).max(5),
});
export type SubmitSelfReviewInput = z.infer<typeof submitSelfReviewSchema>;

export const completeReviewSchema = z.object({
  managerFeedback: z.string().trim().min(5).max(3000),
  finalRating: z.coerce.number().int().min(1).max(5),
});
export type CompleteReviewInput = z.infer<typeof completeReviewSchema>;

export interface ReviewCycleDto {
  id: string;
  title: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  status: ReviewCycleStatus;
  createdAt: string;
}

export interface ReviewDto {
  id: string;
  cycleId: string;
  cycleTitle?: string;
  userId: string;
  userName?: string;
  department?: string | null;
  status: ReviewStatus;
  selfSummary: string | null;
  selfRating: number | null;
  selfSubmittedAt: string | null;
  managerFeedback: string | null;
  finalRating: number | null;
  reviewedByUserId: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export const GOAL_STATUSES = ['not_started', 'in_progress', 'completed'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const createGoalSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  targetDate: z.string().trim().min(8).max(40).optional(),
  progressPct: z.coerce.number().int().min(0).max(100).default(0),
  status: z.enum(GOAL_STATUSES).default('not_started'),
  ownerUserId: z.string().trim().min(1).optional(),
});
export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  progressPct: z.coerce.number().int().min(0).max(100).optional(),
  status: z.enum(GOAL_STATUSES).optional(),
  targetDate: z.string().trim().max(40).nullable().optional(),
});
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export interface GoalDto {
  id: string;
  ownerUserId: string;
  ownerName?: string;
  title: string;
  description: string | null;
  targetDate: string | null;
  progressPct: number;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export const TASK_STATUSES = ['todo', 'in_progress', 'done', 'blocked'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  assigneeUserId: z.string().trim().min(1).optional(),
  dueDate: z.string().trim().max(40).optional(),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  status: z.enum(TASK_STATUSES).default('todo'),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  dueDate: z.string().trim().max(40).nullable().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export interface TaskDto {
  id: string;
  assigneeUserId: string;
  assigneeName?: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------
export const ASSET_CATEGORIES = ['laptop', 'phone', 'monitor', 'id_card', 'accessory', 'other'] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const ASSET_STATUSES = ['available', 'assigned', 'maintenance', 'retired'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const createAssetSchema = z.object({
  assetTag: z.string().trim().toUpperCase().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  category: z.enum(ASSET_CATEGORIES).default('laptop'),
  serialNumber: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type CreateAssetInput = z.infer<typeof createAssetSchema>;

export const updateAssetSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.enum(ASSET_CATEGORIES).optional(),
  serialNumber: z.string().trim().max(80).nullable().optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type UpdateAssetInput = z.infer<typeof updateAssetSchema>;

export const assignAssetSchema = z.object({
  assigneeUserId: z.string().trim().min(1),
  conditionNote: z.string().trim().max(400).optional(),
});
export type AssignAssetInput = z.infer<typeof assignAssetSchema>;

export const returnAssetSchema = z.object({
  conditionNote: z.string().trim().max(400).optional(),
});

export const reportAssetIssueSchema = z.object({
  issueNote: z.string().trim().min(5, 'Describe the issue (min 5 characters)').max(600),
});

export interface AssetAssignmentDto {
  id: string;
  assetId: string;
  assigneeUserId: string;
  assigneeName?: string;
  assignedAt: string;
  returnedAt: string | null;
  conditionNote: string | null;
  issueReported: boolean;
  issueNote: string | null;
  issueReportedAt: string | null;
}

export interface AssetDto {
  id: string;
  assetTag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string | null;
  status: AssetStatus;
  notes: string | null;
  activeAssignment: AssetAssignmentDto | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Helpdesk Tickets
// ---------------------------------------------------------------------------
export const TICKET_CATEGORIES = ['it', 'hr', 'payroll', 'facilities', 'other'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  category: z.enum(TICKET_CATEGORIES).default('hr'),
  priority: z.enum(TICKET_PRIORITIES).default('medium'),
  description: z.string().trim().min(5).max(2000),
});
export type CreateTicketInput = z.infer<typeof createTicketSchema>;

export const updateTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedToUserId: z.string().trim().min(1).nullable().optional(),
  resolutionNote: z.string().trim().max(1000).optional(),
});
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;

export const addTicketCommentSchema = z.object({
  message: z.string().trim().min(1).max(1200),
});

export interface TicketCommentDto {
  id: string;
  authorUserId: string;
  authorName: string;
  authorRole: 'admin' | 'hr' | 'employee';
  message: string;
  createdAt: string;
}

export interface TicketDto {
  id: string;
  ticketCode: string;
  requesterUserId: string;
  requesterName?: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  description: string;
  assignedToUserId: string | null;
  resolutionNote: string | null;
  comments: TicketCommentDto[];
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------
export const ANNOUNCEMENT_CATEGORIES = ['general', 'policy', 'event', 'urgent'] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5).max(4000),
  category: z.enum(ANNOUNCEMENT_CATEGORIES).default('general'),
  pinned: z.boolean().default(false),
});
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;

export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  acknowledgedCount: number;
  acknowledgedByMe: boolean;
  createdAt: string;
}
