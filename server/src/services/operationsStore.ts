import type {
  AnnouncementCategory,
  AssetCategory,
  AssetStatus,
  CandidateSource,
  CandidateStage,
  GoalStatus,
  JobStatus,
  ReviewCycleStatus,
  ReviewStatus,
  Role,
  TaskPriority,
  TaskStatus,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@office-pulse/shared';

export interface JobOpeningRecord {
  id: string;
  title: string;
  department: string;
  location: string;
  openings: number;
  description: string | null;
  status: JobStatus;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CandidateRecord {
  id: string;
  jobOpeningId: string;
  name: string;
  email: string;
  phone: string | null;
  source: CandidateSource;
  stage: CandidateStage;
  referredByUserId: string | null;
  resumeNote: string | null;
  notes: string | null;
  interviewDate: Date | null;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewCycleRecord {
  id: string;
  title: string;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  status: ReviewCycleStatus;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewRecord {
  id: string;
  cycleId: string;
  userId: string;
  status: ReviewStatus;
  selfSummary: string | null;
  selfRating: number | null;
  selfSubmittedAt: Date | null;
  managerFeedback: string | null;
  finalRating: number | null;
  reviewedByUserId: string | null;
  completedAt: Date | null;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface GoalRecord {
  id: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  targetDate: Date | null;
  progressPct: number;
  status: GoalStatus;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskRecord {
  id: string;
  assigneeUserId: string;
  title: string;
  description: string | null;
  dueDate: Date | null;
  priority: TaskPriority;
  status: TaskStatus;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetRecord {
  id: string;
  assetTag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string | null;
  status: AssetStatus;
  notes: string | null;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssetAssignmentRecord {
  id: string;
  assetId: string;
  assigneeUserId: string;
  assignedAt: Date;
  returnedAt: Date | null;
  conditionNote: string | null;
  issueReported: boolean;
  issueNote: string | null;
  issueReportedAt: Date | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketCommentRecord {
  id: string;
  authorUserId: string;
  authorName: string;
  authorRole: Role;
  message: string;
  createdAt: Date;
}

export interface TicketRecord {
  id: string;
  ticketCode: string;
  requesterUserId: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  description: string;
  assignedToUserId: string | null;
  resolutionNote: string | null;
  comments: TicketCommentRecord[];
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  acknowledgedByUserIds: string[];
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OperationsStore {
  // Recruitment
  listJobs(onlyOpen?: boolean): Promise<JobOpeningRecord[]>;
  findJobById(id: string): Promise<JobOpeningRecord | null>;
  createJob(input: Omit<JobOpeningRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<JobOpeningRecord>;
  updateJob(id: string, patch: Partial<JobOpeningRecord>): Promise<JobOpeningRecord | null>;

  listCandidates(filter?: { referredByUserId?: string; jobOpeningId?: string }): Promise<CandidateRecord[]>;
  findCandidateById(id: string): Promise<CandidateRecord | null>;
  createCandidate(input: Omit<CandidateRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<CandidateRecord>;
  updateCandidate(id: string, patch: Partial<CandidateRecord>): Promise<CandidateRecord | null>;

  // Performance
  listReviewCycles(excludeDraft?: boolean): Promise<ReviewCycleRecord[]>;
  findReviewCycleById(id: string): Promise<ReviewCycleRecord | null>;
  createReviewCycle(input: Omit<ReviewCycleRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<ReviewCycleRecord>;
  updateReviewCycle(id: string, patch: Partial<ReviewCycleRecord>): Promise<ReviewCycleRecord | null>;

  listReviews(filter?: { userId?: string; cycleId?: string }): Promise<ReviewRecord[]>;
  findReviewById(id: string): Promise<ReviewRecord | null>;
  findReviewByCycleAndUser(cycleId: string, userId: string): Promise<ReviewRecord | null>;
  upsertSelfReview(input: {
    cycleId: string;
    userId: string;
    selfSummary: string;
    selfRating: number;
    createdBy: string;
  }): Promise<ReviewRecord>;
  updateReview(id: string, patch: Partial<ReviewRecord>): Promise<ReviewRecord | null>;

  listGoals(filter?: { ownerUserIds?: string[] }): Promise<GoalRecord[]>;
  findGoalById(id: string): Promise<GoalRecord | null>;
  createGoal(input: Omit<GoalRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<GoalRecord>;
  updateGoal(id: string, patch: Partial<GoalRecord>): Promise<GoalRecord | null>;

  listTasks(filter?: { assigneeUserIds?: string[] }): Promise<TaskRecord[]>;
  findTaskById(id: string): Promise<TaskRecord | null>;
  createTask(input: Omit<TaskRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<TaskRecord>;
  updateTask(id: string, patch: Partial<TaskRecord>): Promise<TaskRecord | null>;

  // Assets
  listAssets(): Promise<AssetRecord[]>;
  findAssetById(id: string): Promise<AssetRecord | null>;
  findAssetByTag(tag: string): Promise<AssetRecord | null>;
  createAsset(input: Omit<AssetRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<AssetRecord>;
  updateAsset(id: string, patch: Partial<AssetRecord>): Promise<AssetRecord | null>;

  listActiveAssignments(filter?: { assigneeUserId?: string }): Promise<AssetAssignmentRecord[]>;
  findActiveAssignmentByAssetId(assetId: string): Promise<AssetAssignmentRecord | null>;
  createAssetAssignment(input: {
    assetId: string;
    assigneeUserId: string;
    conditionNote: string | null;
    createdBy: string;
  }): Promise<AssetAssignmentRecord>;
  updateAssetAssignment(id: string, patch: Partial<AssetAssignmentRecord>): Promise<AssetAssignmentRecord | null>;

  // Helpdesk
  listTickets(filter?: { requesterUserId?: string }): Promise<TicketRecord[]>;
  findTicketById(id: string): Promise<TicketRecord | null>;
  createTicket(input: Omit<TicketRecord, 'id' | 'comments' | 'isDeleted' | 'createdAt' | 'updatedAt'>): Promise<TicketRecord>;
  updateTicket(id: string, patch: Partial<TicketRecord>): Promise<TicketRecord | null>;
  addTicketComment(ticketId: string, comment: Omit<TicketCommentRecord, 'id' | 'createdAt'>): Promise<TicketRecord | null>;

  // Announcements
  listAnnouncements(): Promise<AnnouncementRecord[]>;
  createAnnouncement(
    input: Omit<AnnouncementRecord, 'id' | 'acknowledgedByUserIds' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<AnnouncementRecord>;
  acknowledgeAnnouncement(id: string, userId: string): Promise<AnnouncementRecord | null>;
}
