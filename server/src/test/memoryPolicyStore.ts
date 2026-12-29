import { randomUUID } from 'node:crypto';
import type { PolicyDocumentRecord, PolicyStore } from '../services/policyStore.js';

export class MemoryPolicyStore implements PolicyStore {
  public readonly docs = new Map<string, PolicyDocumentRecord>();

  async listPolicies(): Promise<PolicyDocumentRecord[]> {
    return Array.from(this.docs.values())
      .filter((d) => !d.isDeleted)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async createPolicy(
    input: Omit<PolicyDocumentRecord, 'id' | 'isDeleted' | 'createdAt' | 'updatedAt'>,
  ): Promise<PolicyDocumentRecord> {
    const now = new Date();
    const rec: PolicyDocumentRecord = {
      ...input,
      id: randomUUID(),
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    this.docs.set(rec.id, rec);
    return { ...rec };
  }

  async softDeletePolicy(id: string): Promise<boolean> {
    const existing = this.docs.get(id);
    if (!existing || existing.isDeleted) return false;
    existing.isDeleted = true;
    existing.updatedAt = new Date();
    return true;
  }
}
