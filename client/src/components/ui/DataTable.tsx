import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { EmptyState, ErrorState, Skeleton } from './Feedback';

export interface ColumnDef<T> {
  key: string;
  header: string;
  mono?: boolean;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: Array<ColumnDef<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  caption: string;
  className?: string;
}

/**
 * Responsive paper table shell with built-in loading, empty, and error states.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records yet',
  emptyDescription = 'Items will appear here once they are added.',
  caption,
  className,
}: DataTableProps<T>) {
  if (error) {
    return <ErrorState message={error} onRetry={onRetry} className={className} />;
  }

  if (loading) {
    return (
      <div
        className={cn(
          'space-y-2 rounded-[6px] border-[1.5px] border-border-strong bg-surface p-4 shadow-paper-sm',
          className,
        )}
        aria-busy="true"
        aria-label={`Loading ${caption}`}
      >
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-5/6" />
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} className={className} />;
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[6px] border-[1.5px] border-border-strong bg-surface shadow-paper-sm',
        className,
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b-[1.5px] border-border-strong bg-surface-sunk">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'px-3.5 py-2.5 text-xs font-bold tracking-wider text-ink uppercase whitespace-nowrap',
                    col.align === 'right' && 'text-right',
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="transition-colors hover:bg-surface-hover">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-3.5 py-2.5 text-ink align-middle',
                      col.mono && 'tabular-mono text-xs sm:text-sm',
                      col.align === 'right' && 'text-right',
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
