import mongoose, { Schema, type Model } from 'mongoose';
import {
  ANNOUNCEMENT_CATEGORIES,
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  CANDIDATE_SOURCES,
  CANDIDATE_STAGES,
  GOAL_STATUSES,
  JOB_STATUSES,
  REVIEW_CYCLE_STATUSES,
  REVIEW_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type AnnouncementCategory,
  type AssetCategory,
  type AssetStatus,
  type CandidateSource,
  type CandidateStage,
  type GoalStatus,
  type JobStatus,
  type ReviewCycleStatus,
  type ReviewStatus,
  type Role,
  type TaskPriority,
  type TaskStatus,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '@office-pulse/shared';
import { applyAuditFields, type AuditFields } from './plugins/auditFields.js';

export interface JobOpeningDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  department: string;
  location: string;
  openings: number;
  description: string | null;
  status: JobStatus;
}

const jobOpeningSchema = new Schema<JobOpeningDoc>({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  department: { type: String, required: true, trim: true, maxlength: 80, index: true },
  location: { type: String, required: true, trim: true, maxlength: 80 },
  openings: { type: Number, required: true, min: 1, default: 1 },
  description: { type: String, trim: true, default: null },
  status: { type: String, enum: JOB_STATUSES, required: true, default: 'open', index: true },
});
applyAuditFields(jobOpeningSchema);

export interface CandidateDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  jobOpeningId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string | null;
  source: CandidateSource;
  stage: CandidateStage;
  referredByUserId: mongoose.Types.ObjectId | null;
  resumeNote: string | null;
  notes: string | null;
  interviewDate: Date | null;
}

const candidateSchema = new Schema<CandidateDoc>({
  jobOpeningId: { type: Schema.Types.ObjectId, ref: 'JobOpening', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, index: true },
  phone: { type: String, trim: true, default: null },
  source: { type: String, enum: CANDIDATE_SOURCES, required: true, default: 'direct' },
  stage: { type: String, enum: CANDIDATE_STAGES, required: true, default: 'applied', index: true },
  referredByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  resumeNote: { type: String, trim: true, default: null },
  notes: { type: String, trim: true, default: null },
  interviewDate: { type: Date, default: null },
});
applyAuditFields(candidateSchema);

export interface ReviewCycleDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  status: ReviewCycleStatus;
}

const reviewCycleSchema = new Schema<ReviewCycleDoc>({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  periodLabel: { type: String, required: true, trim: true, maxlength: 60 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: { type: String, enum: REVIEW_CYCLE_STATUSES, required: true, default: 'active', index: true },
});
applyAuditFields(reviewCycleSchema);

export interface ReviewDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  cycleId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  status: ReviewStatus;
  selfSummary: string | null;
  selfRating: number | null;
  selfSubmittedAt: Date | null;
  managerFeedback: string | null;
  finalRating: number | null;
  reviewedByUserId: mongoose.Types.ObjectId | null;
  completedAt: Date | null;
}

const reviewSchema = new Schema<ReviewDoc>({
  cycleId: { type: Schema.Types.ObjectId, ref: 'ReviewCycle', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: REVIEW_STATUSES, required: true, default: 'pending', index: true },
  selfSummary: { type: String, trim: true, default: null },
  selfRating: { type: Number, min: 1, max: 5, default: null },
  selfSubmittedAt: { type: Date, default: null },
  managerFeedback: { type: String, trim: true, default: null },
  finalRating: { type: Number, min: 1, max: 5, default: null },
  reviewedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  completedAt: { type: Date, default: null },
});
applyAuditFields(reviewSchema);
reviewSchema.index({ cycleId: 1, userId: 1 }, { unique: true });

export interface GoalDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  ownerUserId: mongoose.Types.ObjectId;
  title: string;
  description: string | null;
  targetDate: Date | null;
  progressPct: number;
  status: GoalStatus;
}

const goalSchema = new Schema<GoalDoc>({
  ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, default: null },
  targetDate: { type: Date, default: null },
  progressPct: { type: Number, min: 0, max: 100, default: 0 },
  status: { type: String, enum: GOAL_STATUSES, required: true, default: 'not_started' },
});
applyAuditFields(goalSchema);

export interface TaskDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  assigneeUserId: mongoose.Types.ObjectId;
  title: string;
  description: string | null;
  dueDate: Date | null;
  priority: TaskPriority;
  status: TaskStatus;
}

const taskSchema = new Schema<TaskDoc>({
  assigneeUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, default: null },
  dueDate: { type: Date, default: null },
  priority: { type: String, enum: TASK_PRIORITIES, required: true, default: 'medium' },
  status: { type: String, enum: TASK_STATUSES, required: true, default: 'todo', index: true },
});
applyAuditFields(taskSchema);

export interface AssetDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  assetTag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string | null;
  status: AssetStatus;
  notes: string | null;
}

const assetSchema = new Schema<AssetDoc>({
  assetTag: { type: String, required: true, trim: true, uppercase: true, unique: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, enum: ASSET_CATEGORIES, required: true, default: 'laptop' },
  serialNumber: { type: String, trim: true, default: null },
  status: { type: String, enum: ASSET_STATUSES, required: true, default: 'available', index: true },
  notes: { type: String, trim: true, default: null },
});
applyAuditFields(assetSchema);

export interface AssetAssignmentDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  assetId: mongoose.Types.ObjectId;
  assigneeUserId: mongoose.Types.ObjectId;
  assignedAt: Date;
  returnedAt: Date | null;
  conditionNote: string | null;
  issueReported: boolean;
  issueNote: string | null;
  issueReportedAt: Date | null;
}

const assetAssignmentSchema = new Schema<AssetAssignmentDoc>({
  assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true, index: true },
  assigneeUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  assignedAt: { type: Date, required: true, default: Date.now },
  returnedAt: { type: Date, default: null, index: true },
  conditionNote: { type: String, trim: true, default: null },
  issueReported: { type: Boolean, default: false },
  issueNote: { type: String, trim: true, default: null },
  issueReportedAt: { type: Date, default: null },
});
applyAuditFields(assetAssignmentSchema);

export interface TicketCommentSubdoc {
  _id: mongoose.Types.ObjectId;
  authorUserId: mongoose.Types.ObjectId;
  authorName: string;
  authorRole: Role;
  message: string;
  createdAt: Date;
}

export interface TicketDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  ticketCode: string;
  requesterUserId: mongoose.Types.ObjectId;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  description: string;
  assignedToUserId: mongoose.Types.ObjectId | null;
  resolutionNote: string | null;
  comments: TicketCommentSubdoc[];
}

const ticketCommentSchema = new Schema<TicketCommentSubdoc>(
  {
    authorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true, trim: true },
    authorRole: { type: String, enum: ['admin', 'hr', 'employee'], required: true },
    message: { type: String, required: true, trim: true, maxlength: 1200 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const ticketSchema = new Schema<TicketDoc>({
  ticketCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
  requesterUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, enum: TICKET_CATEGORIES, required: true, default: 'hr' },
  priority: { type: String, enum: TICKET_PRIORITIES, required: true, default: 'medium' },
  status: { type: String, enum: TICKET_STATUSES, required: true, default: 'open', index: true },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  resolutionNote: { type: String, trim: true, default: null },
  comments: { type: [ticketCommentSchema], default: [] },
});
applyAuditFields(ticketSchema);

export interface AnnouncementDoc extends AuditFields {
  _id: mongoose.Types.ObjectId;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorName: string;
  acknowledgedByUserIds: mongoose.Types.ObjectId[];
}

const announcementSchema = new Schema<AnnouncementDoc>({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  body: { type: String, required: true, trim: true, maxlength: 4000 },
  category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, required: true, default: 'general' },
  pinned: { type: Boolean, default: false, index: true },
  authorName: { type: String, required: true, trim: true },
  acknowledgedByUserIds: { type: [Schema.Types.ObjectId], default: [] },
});
applyAuditFields(announcementSchema);

export const JobOpeningModel: Model<JobOpeningDoc> =
  mongoose.models.JobOpening ?? mongoose.model<JobOpeningDoc>('JobOpening', jobOpeningSchema);
export const CandidateModel: Model<CandidateDoc> =
  mongoose.models.Candidate ?? mongoose.model<CandidateDoc>('Candidate', candidateSchema);
export const ReviewCycleModel: Model<ReviewCycleDoc> =
  mongoose.models.ReviewCycle ?? mongoose.model<ReviewCycleDoc>('ReviewCycle', reviewCycleSchema);
export const ReviewModel: Model<ReviewDoc> =
  mongoose.models.Review ?? mongoose.model<ReviewDoc>('Review', reviewSchema);
export const GoalModel: Model<GoalDoc> =
  mongoose.models.Goal ?? mongoose.model<GoalDoc>('Goal', goalSchema);
export const TaskModel: Model<TaskDoc> =
  mongoose.models.Task ?? mongoose.model<TaskDoc>('Task', taskSchema);
export const AssetModel: Model<AssetDoc> =
  mongoose.models.Asset ?? mongoose.model<AssetDoc>('Asset', assetSchema);
export const AssetAssignmentModel: Model<AssetAssignmentDoc> =
  mongoose.models.AssetAssignment ??
  mongoose.model<AssetAssignmentDoc>('AssetAssignment', assetAssignmentSchema);
export const TicketModel: Model<TicketDoc> =
  mongoose.models.Ticket ?? mongoose.model<TicketDoc>('Ticket', ticketSchema);
export const AnnouncementModel: Model<AnnouncementDoc> =
  mongoose.models.Announcement ??
  mongoose.model<AnnouncementDoc>('Announcement', announcementSchema);
