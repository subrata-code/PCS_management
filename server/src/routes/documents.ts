import { Router, type Request } from 'express';
import {
  MAX_DOCUMENT_BYTES,
  formatDateIst,
  formatInr,
  generateLetterSchema,
  hasPermission,
  uploadDocumentSchema,
  type DocumentDto,
} from '@office-pulse/shared';
import type { AppConfig } from '../config/env.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  readPrivateFile,
  sanitizeFileName,
  savePrivateFile,
  signDocumentDownloadToken,
  verifyDocumentDownloadToken,
} from '../security/signedUrls.js';
import type { AuthStore } from '../services/authStore.js';
import type { OrgStore } from '../services/orgStore.js';
import type { DocumentRecord, PayrollStore } from '../services/payrollStore.js';
import { sendSuccess } from '../utils/respond.js';

function auditMeta(req: Request) {
  return {
    ip: req.ip ?? null,
    userAgent: req.header('user-agent')?.slice(0, 200) ?? null,
    requestId: req.requestId ?? null,
  };
}

export function createDocumentsRouter(
  config: AppConfig,
  authStore: AuthStore,
  orgStore: OrgStore,
  payrollStore: PayrollStore,
  storageRoot?: string,
): Router {
  const router = Router();
  const { authenticate, requirePermission } = createAuthMiddleware(authStore, config);
  const signingSecret = config.jwtAccessSecret;

  // GET /api/documents/:id/download?token=... (expiring HMAC-SHA256 signed private download)
  router.get('/:id/download', async (req, res, next) => {
    try {
      const id = req.params.id ?? '';
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      if (!token || !verifyDocumentDownloadToken({ documentId: id, token, secret: signingSecret })) {
        throw new AppError(403, 'DOWNLOAD_LINK_INVALID', 'Download link is invalid or has expired');
      }
      const doc = await payrollStore.findDocumentById(id);
      if (!doc) throw new AppError(404, 'NOT_FOUND', 'Document not found');

      const buffer = await readPrivateFile({ storageKey: doc.storageKey, storageRoot });
      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeFileName(doc.fileName)}"`,
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  // Everything below requires authentication.
  router.use(authenticate);

  const present = (d: DocumentRecord, empName: Map<string, string>): DocumentDto => ({
    id: d.id,
    employeeId: d.employeeId,
    employeeName: d.employeeId ? (empName.get(d.employeeId) ?? null) : null,
    category: d.category,
    title: d.title,
    fileName: d.fileName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    isConfidential: d.isConfidential,
    createdAt: d.createdAt.toISOString(),
  });

  // GET /api/documents (HR/Admin all; Employee own docs + public policies)
  router.get('/', async (req, res, next) => {
    try {
      const canSeeAll = hasPermission(req.authUser!.role, 'employees:manage');
      const requestedEmpId =
        typeof req.query.employeeId === 'string' && req.query.employeeId
          ? req.query.employeeId
          : undefined;

      const [docs, emps] = await Promise.all([
        payrollStore.listDocuments({
          employeeId: canSeeAll ? requestedEmpId : undefined,
          includeAllConfidential: canSeeAll,
          actorUserId: req.authUser!.id,
        }),
        orgStore.listEmployees(),
      ]);
      const empName = new Map(emps.map((e) => [e.id, e.fullName]));
      sendSuccess(req, res, { items: docs.map((d) => present(d, empName)) });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/documents/upload (private storage, MIME allow-list, <= 5 MB)
  router.post('/upload', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const input = uploadDocumentSchema.parse(req.body);
      const buffer = Buffer.from(input.contentBase64, 'base64');
      if (buffer.length === 0) {
        throw new AppError(400, 'EMPTY_FILE', 'Uploaded file is empty');
      }
      if (buffer.length > MAX_DOCUMENT_BYTES) {
        throw new AppError(400, 'FILE_TOO_LARGE', 'Maximum document size is 5 MB');
      }

      let targetUserId: string | null = null;
      if (input.employeeId) {
        const emp = await orgStore.findEmployeeById(input.employeeId);
        if (!emp) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
        targetUserId = emp.userId;
      }

      const saved = await savePrivateFile({ fileName: input.fileName, buffer, storageRoot });
      const doc = await payrollStore.createDocument({
        employeeId: input.employeeId ?? null,
        userId: targetUserId,
        category: input.category,
        title: input.title,
        fileName: sanitizeFileName(input.fileName),
        mimeType: input.mimeType,
        sizeBytes: saved.sizeBytes,
        storageKey: saved.storageKey,
        isConfidential: input.category === 'policy' ? input.isConfidential : true,
        uploadedBy: req.authUser!.id,
      });

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'document.uploaded',
        targetType: 'Document',
        targetId: doc.id,
        metadata: { category: doc.category, sizeBytes: doc.sizeBytes },
        ...auditMeta(req),
      });

      const emps = await orgStore.listEmployees();
      sendSuccess(
        req,
        res,
        { document: present(doc, new Map(emps.map((e) => [e.id, e.fullName]))) },
        201,
      );
    } catch (err) {
      next(err);
    }
  });

  // POST /api/documents/letters (Offer / Experience letter generator saved privately)
  router.post('/letters', requirePermission('employees:manage'), async (req, res, next) => {
    try {
      const input = generateLetterSchema.parse(req.body);
      const emp = await orgStore.findEmployeeById(input.employeeId);
      if (!emp) throw new AppError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');

      const [depts, desigs, sal] = await Promise.all([
        orgStore.listDepartments(),
        orgStore.listDesignations(),
        payrollStore.findSalaryByEmployeeId(emp.id),
      ]);
      const dept = depts.find((d) => d.id === emp.departmentId)?.name ?? 'General';
      const desig = desigs.find((d) => d.id === emp.designationId)?.name ?? 'Team Member';
      const todayIst = formatDateIst(new Date());
      const joinedIst = formatDateIst(`${emp.joinedOn}T06:00:00Z`);

      const gross = sal
        ? sal.monthlyBasic + sal.hra + sal.specialAllowance + sal.otherAllowance + sal.bonus
        : null;

      const textBody =
        input.kind === 'offer_letter'
          ? [
              `OFFICE PULSE — OFFER LETTER`,
              `Date: ${todayIst}`,
              ``,
              `Dear ${emp.fullName} (${emp.employeeCode}),`,
              ``,
              `We are pleased to offer you the position of ${desig} in the ${dept} department, joining on ${joinedIst}.`,
              gross !== null
                ? `Proposed monthly gross compensation: ${formatInr(gross)} (annualized ${formatInr(gross * 12)}). Statutory deductions are configurable — verify rates with accounts team.`
                : `Compensation details will be confirmed separately by HR.`,
              input.extraNote ? `\nAdditional terms: ${input.extraNote}` : '',
              ``,
              `Sincerely,`,
              `Human Resources, Office Pulse`,
            ]
              .filter(Boolean)
              .join('\n')
          : [
              `OFFICE PULSE — EXPERIENCE LETTER`,
              `Date: ${todayIst}`,
              ``,
              `To Whom It May Concern,`,
              ``,
              `This certifies that ${emp.fullName} (${emp.employeeCode}) worked with Office Pulse as ${desig} in ${dept} from ${joinedIst}${emp.offboardedAt ? ` to ${formatDateIst(`${emp.offboardedAt}T06:00:00Z`)}` : ' to present'}.`,
              input.extraNote ? `\nRemarks: ${input.extraNote}` : '',
              ``,
              `Sincerely,`,
              `Human Resources, Office Pulse`,
            ]
              .filter(Boolean)
              .join('\n');

      const buffer = Buffer.from(textBody, 'utf8');
      const fileName = `${input.kind}-${emp.employeeCode}.txt`;
      const saved = await savePrivateFile({ fileName, buffer, storageRoot });

      const doc = await payrollStore.createDocument({
        employeeId: emp.id,
        userId: emp.userId,
        category: input.kind,
        title:
          input.kind === 'offer_letter'
            ? `Offer Letter — ${emp.fullName}`
            : `Experience Letter — ${emp.fullName}`,
        fileName: sanitizeFileName(fileName),
        mimeType: 'text/plain',
        sizeBytes: saved.sizeBytes,
        storageKey: saved.storageKey,
        isConfidential: true,
        uploadedBy: req.authUser!.id,
      });

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'document.letter_generated',
        targetType: 'Document',
        targetId: doc.id,
        metadata: { kind: input.kind, employeeCode: emp.employeeCode },
        ...auditMeta(req),
      });

      sendSuccess(req, res, { document: present(doc, new Map([[emp.id, emp.fullName]])) }, 201);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/documents/:id/signed-url (returns 5-minute expiring signed download path)
  router.post('/:id/signed-url', async (req, res, next) => {
    try {
      const doc = await payrollStore.findDocumentById(req.params.id ?? '');
      if (!doc) throw new AppError(404, 'NOT_FOUND', 'Document not found');

      const isAdminOrHr = hasPermission(req.authUser!.role, 'employees:manage');
      const isOwner = doc.userId === req.authUser!.id;
      const isPublicPolicy = doc.category === 'policy' && !doc.isConfidential;

      if (!isAdminOrHr && !isOwner && !isPublicPolicy) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this document');
      }

      const signed = signDocumentDownloadToken({
        documentId: doc.id,
        ttlSeconds: 300,
        secret: signingSecret,
      });

      await authStore.createAuditLog({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'document.signed_link_issued',
        targetType: 'Document',
        targetId: doc.id,
        ...auditMeta(req),
      });

      sendSuccess(req, res, {
        downloadUrl: `/api/documents/${doc.id}/download?token=${encodeURIComponent(signed.token)}`,
        expiresAt: new Date(signed.expiresAt).toISOString(),
        ttlSeconds: 300,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
