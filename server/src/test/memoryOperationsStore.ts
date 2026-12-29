import { randomUUID } from 'node:crypto';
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
} from '../services/operationsStore.js';

export class MemoryOperationsStore implements OperationsStore {
  public readonly jobs = new Map<string, JobOpeningRecord>();
  public readonly candidates = new Map<string, CandidateRecord>();
  public readonly cycles = new Map<string, ReviewCycleRecord>();
  public readonly reviews = new Map<string, ReviewRecord>();
  public readonly goals = new Map<string, GoalRecord>();
  public readonly tasks = new Map<string, TaskRecord>();
  public readonly assets = new Map<string, AssetRecord>();
  public readonly assignments = new Map<string, AssetAssignmentRecord>();
  public readonly tickets = new Map<string, TicketRecord>();
  public readonly announcements = new Map<string, AnnouncementRecord>();

  async listJobs(onlyOpen = false): Promise<JobOpeningRecord[]> {
    return Array.from(this.jobs.values())
      .filter((j) => !j.isDeleted && (!onlyOpen || j.status === 'open'))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  async findJobById(id: string): Promise<JobOpeningRecord | null> {
    const j = this.jobs.get(id);
    return j && !j.isDeleted ? { ...j } : null;
  }
  async createJob(
    input: Omit<JobOpeningRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<JobOpeningRecord> {
    const now = new Date();
    const rec: JobOpeningRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.jobs.set(rec.id, rec);
    return { ...rec };
  }
  async updateJob(id: string, patch: Partial<JobOpeningRecord>): Promise<JobOpeningRecord | null> {
    const existing = this.jobs.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.jobs.set(id, updated);
    return { ...updated };
  }

  async listCandidates(filter?: { referredByUserId?: string; jobOpeningId?: string }): Promise<CandidateRecord[]> {
    return Array.from(this.candidates.values())
      .filter(
        (c) =>
          !c.isDeleted &&
          (!filter?.referredByUserId || c.referredByUserId === filter.referredByUserId) &&
          (!filter?.jobOpeningId || c.jobOpeningId === filter.jobOpeningId),
      )
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }
  async findCandidateById(id: string): Promise<CandidateRecord | null> {
    const c = this.candidates.get(id);
    return c && !c.isDeleted ? { ...c } : null;
  }
  async createCandidate(
    input: Omit<CandidateRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<CandidateRecord> {
    const now = new Date();
    const rec: CandidateRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.candidates.set(rec.id, rec);
    return { ...rec };
  }
  async updateCandidate(id: string, patch: Partial<CandidateRecord>): Promise<CandidateRecord | null> {
    const existing = this.candidates.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.candidates.set(id, updated);
    return { ...updated };
  }

  async listReviewCycles(excludeDraft = false): Promise<ReviewCycleRecord[]> {
    return Array.from(this.cycles.values())
      .filter((c) => !c.isDeleted && (!excludeDraft || c.status !== 'draft'))
      .sort((a, b) => b.startDate.getTime() - a.startDate.getTime());
  }
  async findReviewCycleById(id: string): Promise<ReviewCycleRecord | null> {
    const c = this.cycles.get(id);
    return c && !c.isDeleted ? { ...c } : null;
  }
  async createReviewCycle(
    input: Omit<ReviewCycleRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<ReviewCycleRecord> {
    const now = new Date();
    const rec: ReviewCycleRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.cycles.set(rec.id, rec);
    return { ...rec };
  }
  async updateReviewCycle(id: string, patch: Partial<ReviewCycleRecord>): Promise<ReviewCycleRecord | null> {
    const existing = this.cycles.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.cycles.set(id, updated);
    return { ...updated };
  }

  async listReviews(filter?: { userId?: string; cycleId?: string }): Promise<ReviewRecord[]> {
    return Array.from(this.reviews.values()).filter(
      (r) =>
        !r.isDeleted &&
        (!filter?.userId || r.userId === filter.userId) &&
        (!filter?.cycleId || r.cycleId === filter.cycleId),
    );
  }
  async findReviewById(id: string): Promise<ReviewRecord | null> {
    const r = this.reviews.get(id);
    return r && !r.isDeleted ? { ...r } : null;
  }
  async findReviewByCycleAndUser(cycleId: string, userId: string): Promise<ReviewRecord | null> {
    for (const r of this.reviews.values()) {
      if (!r.isDeleted && r.cycleId === cycleId && r.userId === userId) return { ...r };
    }
    return null;
  }
  async upsertSelfReview(input: {
    cycleId: string;
    userId: string;
    selfSummary: string;
    selfRating: number;
    createdBy: string;
  }): Promise<ReviewRecord> {
    const existing = await this.findReviewByCycleAndUser(input.cycleId, input.userId);
    const now = new Date();
    if (existing) {
      const updated: ReviewRecord = {
        ...existing,
        selfSummary: input.selfSummary,
        selfRating: input.selfRating,
        selfSubmittedAt: now,
        status: 'self_submitted',
        updatedAt: now,
      };
      this.reviews.set(existing.id, updated);
      return { ...updated };
    }
    const rec: ReviewRecord = {
      id: randomUUID(),
      cycleId: input.cycleId,
      userId: input.userId,
      status: 'self_submitted',
      selfSummary: input.selfSummary,
      selfRating: input.selfRating,
      selfSubmittedAt: now,
      managerFeedback: null,
      finalRating: null,
      reviewedByUserId: null,
      completedAt: null,
      createdBy: input.createdBy,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    this.reviews.set(rec.id, rec);
    return { ...rec };
  }
  async updateReview(id: string, patch: Partial<ReviewRecord>): Promise<ReviewRecord | null> {
    const existing = this.reviews.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.reviews.set(id, updated);
    return { ...updated };
  }

  async listGoals(filter?: { ownerUserIds?: string[] }): Promise<GoalRecord[]> {
    return Array.from(this.goals.values()).filter(
      (g) => !g.isDeleted && (!filter?.ownerUserIds || filter.ownerUserIds.includes(g.ownerUserId)),
    );
  }
  async findGoalById(id: string): Promise<GoalRecord | null> {
    const g = this.goals.get(id);
    return g && !g.isDeleted ? { ...g } : null;
  }
  async createGoal(
    input: Omit<GoalRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<GoalRecord> {
    const now = new Date();
    const rec: GoalRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.goals.set(rec.id, rec);
    return { ...rec };
  }
  async updateGoal(id: string, patch: Partial<GoalRecord>): Promise<GoalRecord | null> {
    const existing = this.goals.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.goals.set(id, updated);
    return { ...updated };
  }

  async listTasks(filter?: { assigneeUserIds?: string[] }): Promise<TaskRecord[]> {
    return Array.from(this.tasks.values()).filter(
      (t) => !t.isDeleted && (!filter?.assigneeUserIds || filter.assigneeUserIds.includes(t.assigneeUserId)),
    );
  }
  async findTaskById(id: string): Promise<TaskRecord | null> {
    const t = this.tasks.get(id);
    return t && !t.isDeleted ? { ...t } : null;
  }
  async createTask(
    input: Omit<TaskRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<TaskRecord> {
    const now = new Date();
    const rec: TaskRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.tasks.set(rec.id, rec);
    return { ...rec };
  }
  async updateTask(id: string, patch: Partial<TaskRecord>): Promise<TaskRecord | null> {
    const existing = this.tasks.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.tasks.set(id, updated);
    return { ...updated };
  }

  async listAssets(): Promise<AssetRecord[]> {
    return Array.from(this.assets.values()).filter((a) => !a.isDeleted);
  }
  async findAssetById(id: string): Promise<AssetRecord | null> {
    const a = this.assets.get(id);
    return a && !a.isDeleted ? { ...a } : null;
  }
  async findAssetByTag(tag: string): Promise<AssetRecord | null> {
    const norm = tag.trim().toUpperCase();
    for (const a of this.assets.values()) {
      if (!a.isDeleted && a.assetTag === norm) return { ...a };
    }
    return null;
  }
  async createAsset(
    input: Omit<AssetRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<AssetRecord> {
    const now = new Date();
    const rec: AssetRecord = { ...input, id: randomUUID(), isDeleted: false, createdAt: now, updatedAt: now };
    this.assets.set(rec.id, rec);
    return { ...rec };
  }
  async updateAsset(id: string, patch: Partial<AssetRecord>): Promise<AssetRecord | null> {
    const existing = this.assets.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.assets.set(id, updated);
    return { ...updated };
  }

  async listActiveAssignments(filter?: { assigneeUserId?: string }): Promise<AssetAssignmentRecord[]> {
    return Array.from(this.assignments.values()).filter(
      (a) => !a.returnedAt && (!filter?.assigneeUserId || a.assigneeUserId === filter.assigneeUserId),
    );
  }
  async findActiveAssignmentByAssetId(assetId: string): Promise<AssetAssignmentRecord | null> {
    for (const a of this.assignments.values()) {
      if (a.assetId === assetId && !a.returnedAt) return { ...a };
    }
    return null;
  }
  async createAssetAssignment(input: {
    assetId: string;
    assigneeUserId: string;
    conditionNote: string | null;
    createdBy: string;
  }): Promise<AssetAssignmentRecord> {
    const now = new Date();
    const rec: AssetAssignmentRecord = {
      id: randomUUID(),
      assetId: input.assetId,
      assigneeUserId: input.assigneeUserId,
      assignedAt: now,
      returnedAt: null,
      conditionNote: input.conditionNote,
      issueReported: false,
      issueNote: null,
      issueReportedAt: null,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.assignments.set(rec.id, rec);
    return { ...rec };
  }
  async updateAssetAssignment(
    id: string,
    patch: Partial<AssetAssignmentRecord>,
  ): Promise<AssetAssignmentRecord | null> {
    const existing = this.assignments.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.assignments.set(id, updated);
    return { ...updated };
  }

  async listTickets(filter?: { requesterUserId?: string }): Promise<TicketRecord[]> {
    return Array.from(this.tickets.values())
      .filter((t) => !t.isDeleted && (!filter?.requesterUserId || t.requesterUserId === filter.requesterUserId))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }
  async findTicketById(id: string): Promise<TicketRecord | null> {
    const t = this.tickets.get(id);
    return t && !t.isDeleted ? { ...t, comments: [...t.comments] } : null;
  }
  async createTicket(
    input: Omit<TicketRecord, 'id' | 'comments' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<TicketRecord> {
    const now = new Date();
    const rec: TicketRecord = { ...input, id: randomUUID(), comments: [], isDeleted: false, createdAt: now, updatedAt: now };
    this.tickets.set(rec.id, rec);
    return { ...rec, comments: [] };
  }
  async updateTicket(id: string, patch: Partial<TicketRecord>): Promise<TicketRecord | null> {
    const existing = this.tickets.get(id);
    if (!existing || existing.isDeleted) return null;
    const updated = { ...existing, ...patch, id, updatedAt: new Date() };
    this.tickets.set(id, updated);
    return { ...updated, comments: [...updated.comments] };
  }
  async addTicketComment(
    ticketId: string,
    comment: Omit<TicketCommentRecord, 'id' | 'createdAt'>,
  ): Promise<TicketRecord | null> {
    const existing = this.tickets.get(ticketId);
    if (!existing || existing.isDeleted) return null;
    const now = new Date();
    existing.comments.push({ ...comment, id: randomUUID(), createdAt: now });
    existing.updatedAt = now;
    return { ...existing, comments: [...existing.comments] };
  }

  async listAnnouncements(): Promise<AnnouncementRecord[]> {
    return Array.from(this.announcements.values())
      .filter((a) => !a.isDeleted)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.getTime() - a.createdAt.getTime());
  }
  async createAnnouncement(
    input: Omit<AnnouncementRecord, 'id' | 'acknowledgedByUserIds' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<AnnouncementRecord> {
    const now = new Date();
    const rec: AnnouncementRecord = {
      ...input,
      id: randomUUID(),
      acknowledgedByUserIds: [],
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    this.announcements.set(rec.id, rec);
    return { ...rec, acknowledgedByUserIds: [] };
  }
  async acknowledgeAnnouncement(id: string, userId: string): Promise<AnnouncementRecord | null> {
    const existing = this.announcements.get(id);
    if (!existing || existing.isDeleted) return null;
    if (!existing.acknowledgedByUserIds.includes(userId)) {
      existing.acknowledgedByUserIds.push(userId);
      existing.updatedAt = new Date();
    }
    return { ...existing, acknowledgedByUserIds: [...existing.acknowledgedByUserIds] };
  }
}
