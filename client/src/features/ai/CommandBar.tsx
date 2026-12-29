import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Command, Search } from 'lucide-react';
import type { CommandParseResponse } from '@office-pulse/shared';
import { aiApi } from '@/lib/aiApi';
import { Button, InlineBanner, Input, Modal, StatusPill } from '@/components/ui';

export function CommandBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CommandParseResponse | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setPreview(null);
      setError(null);
    }
  }, [open]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await aiApi.parseCommand(query.trim());
      if (!res.requiresConfirmation && res.targetPath) {
        navigate(res.targetPath);
        onClose();
        return;
      }
      setPreview(res);
    } catch {
      setError('Could not process that command right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Command bar (Ctrl + K)">
      <div className="space-y-4">
        <form onSubmit={(e) => void handleRun(e)} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              aria-label="Plain English command"
              className="pl-9"
              placeholder='Try "apply leave next Friday" or "open payroll"'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          <Button type="submit" variant="primary" size="sm" loading={loading}>
            Preview
          </Button>
        </form>

        {error ? <InlineBanner tone="error">{error}</InlineBanner> : null}

        {preview ? (
          <div className="space-y-3 rounded-[6px] border-[1.5px] border-border-strong bg-surface-sunk p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase text-ink">
                <Command className="h-3.5 w-3.5" aria-hidden="true" />
                {preview.requiresConfirmation ? 'Confirmation required' : 'Result'}
              </span>
              <StatusPill tone="primary" label={preview.kind.replace(/_/g, ' ')} />
            </div>
            <p className="text-ink">{preview.summary}</p>
            {preview.suggestedPayload ? (
              <pre className="tabular-mono overflow-x-auto rounded-[4px] border border-border-strong bg-surface p-2 text-xs text-ink-muted">
                {JSON.stringify(preview.suggestedPayload, null, 2)}
              </pre>
            ) : null}
            {preview.targetPath ? (
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>
                  Cancel
                </Button>
                <Button
                  variant="highlight"
                  size="sm"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    navigate(preview.targetPath!);
                    onClose();
                  }}
                >
                  Confirm &amp; open
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-ink-muted">
            Actions always require confirmation before anything is changed. Try: &ldquo;apply leave next Friday&rdquo;, &ldquo;raise ticket&rdquo;, &ldquo;open payroll&rdquo;, or &ldquo;ask hr&rdquo;.
          </p>
        )}
      </div>
    </Modal>
  );
}
