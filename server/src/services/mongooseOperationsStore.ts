import mongoose from 'mongoose';
import {
  AnnouncementModel,
  AssetAssignmentModel,
  AssetModel,
  CandidateModel,
  GoalModel,
  JobOpeningModel,
  ReviewCycleModel,
  ReviewModel,
  TaskModel,
  TicketModel,
  type AnnouncementDoc,
  type AssetAssignmentDoc,
  type AssetDoc,
  type CandidateDoc,
  type GoalDoc,
  type JobOpeningDoc,
  type ReviewCycleDoc,
  type ReviewDoc,
  type TaskDoc,
  type TicketDoc,
} from '../models/OperationsModels.js';
import type {
  AnnouncementRecord,
  AssetAssignmentRecord,
  AssetRecord,
  CandidateRecord,
  GoalRecord,
  JobOpeningRecord,
  OperationsStore,
  ReviewCycleRecord,
  ReviewRecord,
  TaskRecord,
  TicketCommentRecord,
  TicketRecord,
} from './operationsStore.js';

function oid(id: string | null | undefined): mongoose.Types.ObjectId | null {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

const toJob = (d: JobOpeningDoc): JobOpeningRecord => ({
  id: d._id.toString(),
  title: d.title,
  department: d.department,
  location: d.location,
  openings: d.openings,
  description: d.description ?? null,
  status: d.status,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toCandidate = (d: CandidateDoc): CandidateRecord => ({
  id: d._id.toString(),
  jobOpeningId: d.jobOpeningId.toString(),
  name: d.name,
  email: d.email,
  phone: d.phone ?? null,
  source: d.source,
  stage: d.stage,
  referredByUserId: d.referredByUserId ? d.referredByUserId.toString() : null,
  resumeNote: d.resumeNote ?? null,
  notes: d.notes ?? null,
  interviewDate: d.interviewDate ?? null,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toCycle = (d: ReviewCycleDoc): ReviewCycleRecord => ({
  id: d._id.toString(),
  title: d.title,
  periodLabel: d.periodLabel,
  startDate: d.startDate,
  endDate: d.endDate,
  status: d.status,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toReview = (d: ReviewDoc): ReviewRecord => ({
  id: d._id.toString(),
  cycleId: d.cycleId.toString(),
  userId: d.userId.toString(),
  status: d.status,
  selfSummary: d.selfSummary ?? null,
  selfRating: d.selfRating ?? null,
  selfSubmittedAt: d.selfSubmittedAt ?? null,
  managerFeedback: d.managerFeedback ?? null,
  finalRating: d.finalRating ?? null,
  reviewedByUserId: d.reviewedByUserId ? d.reviewedByUserId.toString() : null,
  completedAt: d.completedAt ?? null,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toGoal = (d: GoalDoc): GoalRecord => ({
  id: d._id.toString(),
  ownerUserId: d.ownerUserId.toString(),
  title: d.title,
  description: d.description ?? null,
  targetDate: d.targetDate ?? null,
  progressPct: d.progressPct,
  status: d.status,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toTask = (d: TaskDoc): TaskRecord => ({
  id: d._id.toString(),
  assigneeUserId: d.assigneeUserId.toString(),
  title: d.title,
  description: d.description ?? null,
  dueDate: d.dueDate ?? null,
  priority: d.priority,
  status: d.status,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toAsset = (d: AssetDoc): AssetRecord => ({
  id: d._id.toString(),
  assetTag: d.assetTag,
  name: d.name,
  category: d.category,
  serialNumber: d.serialNumber ?? null,
  status: d.status,
  notes: d.notes ?? null,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toAssignment = (d: AssetAssignmentDoc): AssetAssignmentRecord => ({
  id: d._id.toString(),
  assetId: d.assetId.toString(),
  assigneeUserId: d.assigneeUserId.toString(),
  assignedAt: d.assignedAt,
  returnedAt: d.returnedAt ?? null,
  conditionNote: d.conditionNote ?? null,
  issueReported: Boolean(d.issueReported),
  issueNote: d.issueNote ?? null,
  issueReportedAt: d.issueReportedAt ?? null,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toTicket = (d: TicketDoc): TicketRecord => ({
  id: d._id.toString(),
  ticketCode: d.ticketCode,
  requesterUserId: d.requesterUserId.toString(),
  subject: d.subject,
  category: d.category,
  priority: d.priority,
  status: d.status,
  description: d.description,
  assignedToUserId: d.assignedToUserId ? d.assignedToUserId.toString() : null,
  resolutionNote: d.resolutionNote ?? null,
  comments: (d.comments ?? []).map((c) => ({
    id: c._id.toString(),
    authorUserId: c.authorUserId.toString(),
    authorName: c.authorName,
    authorRole: c.authorRole,
    message: c.message,
    createdAt: c.createdAt,
  })),
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

const toAnnouncement = (d: AnnouncementDoc): AnnouncementRecord => ({
  id: d._id.toString(),
  title: d.title,
  body: d.body,
  category: d.category,
  pinned: Boolean(d.pinned),
  authorName: d.authorName,
  acknowledgedByUserIds: (d.acknowledgedByUserIds ?? []).map((id) => id.toString()),
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

export class MongooseOperationsStore implements OperationsStore {
  async listJobs(onlyOpen = false): Promise<JobOpeningRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (onlyOpen) query.status = 'open';
    const docs = await JobOpeningModel.find(query).sort({ createdAt: -1 }).limit(100);
    return docs.map(toJob);
  }

  async findJobById(id: string): Promise<JobOpeningRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await JobOpeningModel.findOne({ _id: id, isDeleted: false });
    return doc ? toJob(doc) : null;
  }

  async createJob(
    input: Omit<JobOpeningRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<JobOpeningRecord> {
    const doc = await JobOpeningModel.create({
      ...input,
      createdBy: oid(input.createdBy),
    });
    return toJob(doc);
  }

  async updateJob(id: string, patch: Partial<JobOpeningRecord>): Promise<JobOpeningRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, ...rest } = patch;
    const doc = await JobOpeningModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toJob(doc) : null;
  }

  async listCandidates(filter?: {
    referredByUserId?: string;
    jobOpeningId?: string;
  }): Promise<CandidateRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.referredByUserId) query.referredByUserId = oid(filter.referredByUserId);
    if (filter?.jobOpeningId) query.jobOpeningId = oid(filter.jobOpeningId);
    const docs = await CandidateModel.find(query).sort({ updatedAt: -1 }).limit(200);
    return docs.map(toCandidate);
  }

  async findCandidateById(id: string): Promise<CandidateRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await CandidateModel.findOne({ _id: id, isDeleted: false });
    return doc ? toCandidate(doc) : null;
  }

  async createCandidate(
    input: Omit<CandidateRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<CandidateRecord> {
    const doc = await CandidateModel.create({
      ...input,
      jobOpeningId: new mongoose.Types.ObjectId(input.jobOpeningId),
      referredByUserId: oid(input.referredByUserId),
      createdBy: oid(input.createdBy),
    });
    return toCandidate(doc);
  }

  async updateCandidate(
    id: string,
    patch: Partial<CandidateRecord>,
  ): Promise<CandidateRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, jobOpeningId: _j, referredByUserId: _r, ...rest } = patch;
    const doc = await CandidateModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toCandidate(doc) : null;
  }

  async listReviewCycles(excludeDraft = false): Promise<ReviewCycleRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (excludeDraft) query.status = { $in: ['active', 'closed'] };
    const docs = await ReviewCycleModel.find(query).sort({ startDate: -1 }).limit(50);
    return docs.map(toCycle);
  }

  async findReviewCycleById(id: string): Promise<ReviewCycleRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await ReviewCycleModel.findOne({ _id: id, isDeleted: false });
    return doc ? toCycle(doc) : null;
  }

  async createReviewCycle(
    input: Omit<ReviewCycleRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<ReviewCycleRecord> {
    const doc = await ReviewCycleModel.create({ ...input, createdBy: oid(input.createdBy) });
    return toCycle(doc);
  }

  async updateReviewCycle(
    id: string,
    patch: Partial<ReviewCycleRecord>,
  ): Promise<ReviewCycleRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, ...rest } = patch;
    const doc = await ReviewCycleModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toCycle(doc) : null;
  }

  async listReviews(filter?: { userId?: string; cycleId?: string }): Promise<ReviewRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.userId) query.userId = oid(filter.userId);
    if (filter?.cycleId) query.cycleId = oid(filter.cycleId);
    const docs = await ReviewModel.find(query).sort({ updatedAt: -1 }).limit(200);
    return docs.map(toReview);
  }

  async findReviewById(id: string): Promise<ReviewRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await ReviewModel.findOne({ _id: id, isDeleted: false });
    return doc ? toReview(doc) : null;
  }

  async findReviewByCycleAndUser(cycleId: string, userId: string): Promise<ReviewRecord | null> {
    if (!mongoose.isValidObjectId(cycleId) || !mongoose.isValidObjectId(userId)) return null;
    const doc = await ReviewModel.findOne({
      cycleId: new mongoose.Types.ObjectId(cycleId),
      userId: new mongoose.Types.ObjectId(userId),
      isDeleted: false,
    });
    return doc ? toReview(doc) : null;
  }

  async upsertSelfReview(input: {
    cycleId: string;
    userId: string;
    selfSummary: string;
    selfRating: number;
    createdBy: string;
  }): Promise<ReviewRecord> {
    const doc = await ReviewModel.findOneAndUpdate(
      {
        cycleId: new mongoose.Types.ObjectId(input.cycleId),
        userId: new mongoose.Types.ObjectId(input.userId),
        isDeleted: false,
      },
      {
        $set: {
          selfSummary: input.selfSummary,
          selfRating: input.selfRating,
          selfSubmittedAt: new Date(),
          status: 'self_submitted',
        },
        $setOnInsert: {
          createdBy: oid(input.createdBy),
        },
      },
      { upsert: true, new: true },
    );
    return toReview(doc);
  }

  async updateReview(id: string, patch: Partial<ReviewRecord>): Promise<ReviewRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const update: Record<string, unknown> = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.managerFeedback !== undefined) update.managerFeedback = patch.managerFeedback;
    if (patch.finalRating !== undefined) update.finalRating = patch.finalRating;
    if (patch.reviewedByUserId !== undefined) update.reviewedByUserId = oid(patch.reviewedByUserId);
    if (patch.completedAt !== undefined) update.completedAt = patch.completedAt;
    const doc = await ReviewModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toReview(doc) : null;
  }

  async listGoals(filter?: { ownerUserIds?: string[] }): Promise<GoalRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.ownerUserIds) {
      query.ownerUserId = {
        $in: filter.ownerUserIds.map((id) => oid(id)).filter(Boolean),
      };
    }
    const docs = await GoalModel.find(query).sort({ updatedAt: -1 }).limit(200);
    return docs.map(toGoal);
  }

  async findGoalById(id: string): Promise<GoalRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await GoalModel.findOne({ _id: id, isDeleted: false });
    return doc ? toGoal(doc) : null;
  }

  async createGoal(
    input: Omit<GoalRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<GoalRecord> {
    const doc = await GoalModel.create({
      ...input,
      ownerUserId: new mongoose.Types.ObjectId(input.ownerUserId),
      createdBy: oid(input.createdBy),
    });
    return toGoal(doc);
  }

  async updateGoal(id: string, patch: Partial<GoalRecord>): Promise<GoalRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, ownerUserId: _o, ...rest } = patch;
    const doc = await GoalModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toGoal(doc) : null;
  }

  async listTasks(filter?: { assigneeUserIds?: string[] }): Promise<TaskRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.assigneeUserIds) {
      query.assigneeUserId = {
        $in: filter.assigneeUserIds.map((id) => oid(id)).filter(Boolean),
      };
    }
    const docs = await TaskModel.find(query).sort({ updatedAt: -1 }).limit(200);
    return docs.map(toTask);
  }

  async findTaskById(id: string): Promise<TaskRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await TaskModel.findOne({ _id: id, isDeleted: false });
    return doc ? toTask(doc) : null;
  }

  async createTask(
    input: Omit<TaskRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<TaskRecord> {
    const doc = await TaskModel.create({
      ...input,
      assigneeUserId: new mongoose.Types.ObjectId(input.assigneeUserId),
      createdBy: oid(input.createdBy),
    });
    return toTask(doc);
  }

  async updateTask(id: string, patch: Partial<TaskRecord>): Promise<TaskRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, assigneeUserId: _a, ...rest } = patch;
    const doc = await TaskModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toTask(doc) : null;
  }

  async listAssets(): Promise<AssetRecord[]> {
    const docs = await AssetModel.find({ isDeleted: false }).sort({ createdAt: -1 }).limit(200);
    return docs.map(toAsset);
  }

  async findAssetById(id: string): Promise<AssetRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AssetModel.findOne({ _id: id, isDeleted: false });
    return doc ? toAsset(doc) : null;
  }

  async findAssetByTag(tag: string): Promise<AssetRecord | null> {
    const doc = await AssetModel.findOne({ assetTag: tag.trim().toUpperCase(), isDeleted: false });
    return doc ? toAsset(doc) : null;
  }

  async createAsset(
    input: Omit<AssetRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<AssetRecord> {
    const doc = await AssetModel.create({ ...input, createdBy: oid(input.createdBy) });
    return toAsset(doc);
  }

  async updateAsset(id: string, patch: Partial<AssetRecord>): Promise<AssetRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, ...rest } = patch;
    const doc = await AssetModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toAsset(doc) : null;
  }

  async listActiveAssignments(filter?: {
    assigneeUserId?: string;
  }): Promise<AssetAssignmentRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false, returnedAt: null };
    if (filter?.assigneeUserId) query.assigneeUserId = oid(filter.assigneeUserId);
    const docs = await AssetAssignmentModel.find(query).sort({ assignedAt: -1 }).limit(200);
    return docs.map(toAssignment);
  }

  async findActiveAssignmentByAssetId(assetId: string): Promise<AssetAssignmentRecord | null> {
    if (!mongoose.isValidObjectId(assetId)) return null;
    const doc = await AssetAssignmentModel.findOne({
      assetId: new mongoose.Types.ObjectId(assetId),
      returnedAt: null,
      isDeleted: false,
    });
    return doc ? toAssignment(doc) : null;
  }

  async createAssetAssignment(input: {
    assetId: string;
    assigneeUserId: string;
    conditionNote: string | null;
    createdBy: string;
  }): Promise<AssetAssignmentRecord> {
    const doc = await AssetAssignmentModel.create({
      assetId: new mongoose.Types.ObjectId(input.assetId),
      assigneeUserId: new mongoose.Types.ObjectId(input.assigneeUserId),
      assignedAt: new Date(),
      returnedAt: null,
      conditionNote: input.conditionNote,
      createdBy: oid(input.createdBy),
    });
    return toAssignment(doc);
  }

  async updateAssetAssignment(
    id: string,
    patch: Partial<AssetAssignmentRecord>,
  ): Promise<AssetAssignmentRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const { id: _id, createdAt: _c, updatedAt: _u, createdBy: _cb, assetId: _a, assigneeUserId: _u2, ...rest } = patch;
    const doc = await AssetAssignmentModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: rest },
      { new: true },
    );
    return doc ? toAssignment(doc) : null;
  }

  async listTickets(filter?: { requesterUserId?: string }): Promise<TicketRecord[]> {
    const query: Record<string, unknown> = { isDeleted: false };
    if (filter?.requesterUserId) query.requesterUserId = oid(filter.requesterUserId);
    const docs = await TicketModel.find(query).sort({ updatedAt: -1 }).limit(200);
    return docs.map(toTicket);
  }

  async findTicketById(id: string): Promise<TicketRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await TicketModel.findOne({ _id: id, isDeleted: false });
    return doc ? toTicket(doc) : null;
  }

  async createTicket(
    input: Omit<TicketRecord, 'id' | 'comments' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<TicketRecord> {
    const doc = await TicketModel.create({
      ...input,
      requesterUserId: new mongoose.Types.ObjectId(input.requesterUserId),
      assignedToUserId: oid(input.assignedToUserId),
      createdBy: oid(input.createdBy),
      comments: [],
    });
    return toTicket(doc);
  }

  async updateTicket(id: string, patch: Partial<TicketRecord>): Promise<TicketRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const update: Record<string, unknown> = {};
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.priority !== undefined) update.priority = patch.priority;
    if (patch.assignedToUserId !== undefined) update.assignedToUserId = oid(patch.assignedToUserId);
    if (patch.resolutionNote !== undefined) update.resolutionNote = patch.resolutionNote;
    const doc = await TicketModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: update },
      { new: true },
    );
    return doc ? toTicket(doc) : null;
  }

  async addTicketComment(
    ticketId: string,
    comment: Omit<TicketCommentRecord, 'id' | 'createdAt'>,
  ): Promise<TicketRecord | null> {
    if (!mongoose.isValidObjectId(ticketId)) return null;
    const doc = await TicketModel.findOneAndUpdate(
      { _id: ticketId, isDeleted: false },
      {
        $push: {
          comments: {
            authorUserId: new mongoose.Types.ObjectId(comment.authorUserId),
            authorName: comment.authorName,
            authorRole: comment.authorRole,
            message: comment.message,
            createdAt: new Date(),
          },
        },
      },
      { new: true },
    );
    return doc ? toTicket(doc) : null;
  }

  async listAnnouncements(): Promise<AnnouncementRecord[]> {
    const docs = await AnnouncementModel.find({ isDeleted: false })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(100);
    return docs.map(toAnnouncement);
  }

  async createAnnouncement(
    input: Omit<
      AnnouncementRecord,
      'id' | 'acknowledgedByUserIds' | 'isDeleted' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<AnnouncementRecord> {
    const doc = await AnnouncementModel.create({
      ...input,
      createdBy: oid(input.createdBy),
      acknowledgedByUserIds: [],
    });
    return toAnnouncement(doc);
  }

  async acknowledgeAnnouncement(id: string, userId: string): Promise<AnnouncementRecord | null> {
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(userId)) return null;
    const doc = await AnnouncementModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $addToSet: { acknowledgedByUserIds: new mongoose.Types.ObjectId(userId) } },
      { new: true },
    );
    return doc ? toAnnouncement(doc) : null;
  }
}
