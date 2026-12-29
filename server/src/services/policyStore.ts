import mongoose from 'mongoose';
import { PolicyDocumentModel, type PolicyDocumentDoc } from '../models/PolicyDocument.js';

export interface PolicyDocumentRecord {
  id: string;
  title: string;
  sectionTitle: string;
  category: 'leave' | 'attendance' | 'conduct' | 'benefits' | 'it' | 'general';
  content: string;
  createdBy: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PolicyStore {
  listPolicies(): Promise<PolicyDocumentRecord[]>;
  createPolicy(
    input: Omit<PolicyDocumentRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<PolicyDocumentRecord>;
  softDeletePolicy(id: string): Promise<boolean>;
}

const toRecord = (d: PolicyDocumentDoc): PolicyDocumentRecord => ({
  id: d._id.toString(),
  title: d.title,
  sectionTitle: d.sectionTitle,
  category: d.category,
  content: d.content,
  createdBy: d.createdBy ? d.createdBy.toString() : null,
  isDeleted: Boolean(d.isDeleted),
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
});

export class MongoosePolicyStore implements PolicyStore {
  async listPolicies(): Promise<PolicyDocumentRecord[]> {
    const docs = await PolicyDocumentModel.find({ isDeleted: false })
      .sort({ updatedAt: -1 })
      .limit(100);
    return docs.map(toRecord);
  }

  async createPolicy(
    input: Omit<PolicyDocumentRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<PolicyDocumentRecord> {
    const doc = await PolicyDocumentModel.create({
      ...input,
      createdBy:
        input.createdBy && mongoose.isValidObjectId(input.createdBy)
          ? new mongoose.Types.ObjectId(input.createdBy)
          : null,
    });
    return toRecord(doc);
  }

  async softDeletePolicy(id: string): Promise<boolean> {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await PolicyDocumentModel.findOneAndUpdate(
      { _id: id, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true },
    );
    return Boolean(res);
  }
}
