import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSignature, FileText, Upload } from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABELS,
  formatDateIst,
  type DocumentCategory,
  type DocumentDto,
} from '@office-pulse/shared';
import { ApiClientError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { employeesApi } from '@/lib/orgApi';
import { documentsApi } from '@/lib/payrollApi';
import { AppShell } from '@/components/layout/AppShell';
import { RequireAuth } from '@/components/auth/RequireAuth';
import {
  Button,
  DataTable,
  Field,
  InlineBanner,
  Input,
  Modal,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/components/ui';

export function DocumentsPage() {
  return (
    <AppShell>
      <RequireAuth>
        <DocumentsInner />
      </RequireAuth>
    </AppShell>
  );
}

function DocumentsInner() {
  const { can } = useAuth();
  const { pushToast } = useToast();
  const qc = useQueryClient();
  const canManage = can('employees:manage');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('policy');
  const [employeeId, setEmployeeId] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [pickedFile, setPickedFile] = useState<{
    fileName: string;
    mimeType: string;
    contentBase64: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [letterEmpId, setLetterEmpId] = useState('');
  const [letterKind, setLetterKind] = useState<'offer_letter' | 'experience_letter'>('offer_letter');
  const [letterNote, setLetterNote] = useState('');

  const docsQuery = useQuery({ queryKey: ['documents'], queryFn: () => documentsApi.list() });
  const empsQuery = useQuery({
    queryKey: ['employees', 'all'],
    queryFn: () => employeesApi.list(),
    enabled: canManage,
  });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFileError('Maximum upload size is 5 MB.');
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < buf.length; i += 1) binary += String.fromCharCode(buf[i] ?? 0);
    setPickedFile({
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      contentBase64: btoa(binary),
    });
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    setFileError(null);
  };

  const uploadMut = useMutation({
    mutationFn: () =>
      documentsApi.upload({
        employeeId: employeeId || null,
        category,
        title,
        fileName: pickedFile!.fileName,
        mimeType: pickedFile!.mimeType,
        contentBase64: pickedFile!.contentBase64,
        isConfidential: category !== 'policy',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['documents'] });
      setUploadOpen(false);
      setPickedFile(null);
      setTitle('');
      pushToast({ tone: 'success', title: 'Document stored privately' });
    },
    onError: (err) => setFileError(err instanceof ApiClientError ? err.message : 'Upload failed.'),
  });

  const letterMut = useMutation({
    mutationFn: () =>
      documentsApi.generateLetter({
        employeeId: letterEmpId,
        kind: letterKind,
        extraNote: letterNote,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['documents'] });
      setLetterOpen(false);
      setLetterNote('');
      pushToast({ tone: 'success', title: 'Letter generated & stored privately' });
    },
    onError: (err) =>
      pushToast({
        tone: 'error',
        title: 'Letter failed',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      }),
  });

  const handleDownload = async (doc: DocumentDto) => {
    try {
      const signed = await documentsApi.getSignedUrl(doc.id);
      window.open(signed.downloadUrl, '_blank', 'noopener,noreferrer');
      pushToast({
        tone: 'info',
        title: 'Expiring download link issued',
        description: `Valid for ${Math.floor(signed.ttlSeconds / 60)} minutes.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Download denied',
        description: err instanceof ApiClientError ? err.message : 'Request failed.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Documents &amp; Letters
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Private storage served only through 5-minute expiring HMAC-signed download links.
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" leftIcon={<FileSignature className="h-4 w-4" aria-hidden="true" />} onClick={() => setLetterOpen(true)}>
              Generate letter
            </Button>
            <Button variant="primary" leftIcon={<Upload className="h-4 w-4" aria-hidden="true" />} onClick={() => { setFileError(null); setUploadOpen(true); }}>
              Upload document
            </Button>
          </div>
        ) : null}
      </div>

      <DataTable<DocumentDto>
        caption="Private documents"
        rows={docsQuery.data ?? []}
        rowKey={(r) => r.id}
        loading={docsQuery.isPending}
        error={docsQuery.isError ? docsQuery.error.message : null}
        onRetry={() => void docsQuery.refetch()}
        emptyTitle="No documents yet"
        emptyDescription="Offer letters, experience letters, tax docs, and company policies appear here."
        columns={[
          { key: 'title', header: 'Title', render: (r) => <span className="inline-flex items-center gap-1.5 font-semibold"><FileText className="h-4 w-4 text-peacock-text" aria-hidden="true" />{r.title}</span> },
          { key: 'cat', header: 'Category', render: (r) => <StatusPill tone={r.category === 'policy' ? 'primary' : 'neutral'} label={DOCUMENT_CATEGORY_LABELS[r.category]} /> },
          { key: 'emp', header: 'Employee', render: (r) => r.employeeName || 'Company-wide' },
          { key: 'size', header: 'Size', mono: true, render: (r) => `${Math.max(1, Math.round(r.sizeBytes / 1024))} KB` },
          { key: 'date', header: 'Added', mono: true, render: (r) => formatDateIst(r.createdAt) },
          {
            key: 'dl',
            header: '',
            align: 'right',
            render: (r) => (
              <Button size="sm" variant="secondary" leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => void handleDownload(r)}>
                Download
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload private document"
        description="Allowed: PDF, PNG, JPG, TXT, MD (max 5 MB)."
        footer={
          <>
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!pickedFile || !title.trim()} loading={uploadMut.isPending} onClick={() => uploadMut.mutate()}>
              Upload securely
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          {fileError ? <InlineBanner tone="error">{fileError}</InlineBanner> : null}
          <input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.md" className="sr-only" onChange={(e) => void handleFile(e)} />
          <Button variant="secondary" size="sm" leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />} onClick={() => fileRef.current?.click()}>
            {pickedFile ? pickedFile.fileName : 'Choose file'}
          </Button>
          <Field label="Title" htmlFor="doc-title" required>
            <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="doc-cat">
            <Select id="doc-cat" value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{DOCUMENT_CATEGORY_LABELS[c]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Assign to employee (optional)" htmlFor="doc-emp">
            <Select id="doc-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Company-wide / none</option>
              {(empsQuery.data ?? []).map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={letterOpen}
        onClose={() => setLetterOpen(false)}
        title="Generate HR letter"
        description="Creates an Offer or Experience letter from real employee data and stores it privately."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLetterOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!letterEmpId} loading={letterMut.isPending} onClick={() => letterMut.mutate()}>
              Generate &amp; save
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Field label="Employee" htmlFor="let-emp" required>
            <Select id="let-emp" value={letterEmpId} onChange={(e) => setLetterEmpId(e.target.value)}>
              <option value="">Select employee…</option>
              {(empsQuery.data ?? []).map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </Select>
          </Field>
          <Field label="Letter type" htmlFor="let-kind">
            <Select id="let-kind" value={letterKind} onChange={(e) => setLetterKind(e.target.value as 'offer_letter' | 'experience_letter')}>
              <option value="offer_letter">Offer letter</option>
              <option value="experience_letter">Experience letter</option>
            </Select>
          </Field>
          <Field label="Additional remarks (optional)" htmlFor="let-note">
            <Textarea id="let-note" value={letterNote} onChange={(e) => setLetterNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
