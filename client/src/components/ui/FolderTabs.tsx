import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface FolderTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  content: ReactNode;
}

export interface FolderTabsProps {
  items: FolderTabItem[];
  defaultTabId?: string;
  activeTabId?: string;
  onChange?: (tabId: string) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Manila-folder style tab bar with full keyboard navigation (Arrow/Home/End).
 */
export function FolderTabs({
  items,
  defaultTabId,
  activeTabId,
  onChange,
  ariaLabel,
  className,
}: FolderTabsProps) {
  const firstId = items[0]?.id ?? '';
  const [internalId, setInternalId] = useState(defaultTabId ?? firstId);
  const currentId = activeTabId ?? internalId;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (id: string) => {
    if (activeTabId === undefined) {
      setInternalId(id);
    }
    onChange?.(id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (items.length === 0) return;
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = items.length - 1;
    if (nextIndex === -1) return;

    event.preventDefault();
    const targetItem = items[nextIndex];
    if (targetItem) {
      select(targetItem.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const activeItem = items.find((item) => item.id === currentId) ?? items[0];

  return (
    <div className={cn('w-full', className)}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-nowrap gap-1 overflow-x-auto pb-0 [scrollbar-width:thin]"
      >
        {items.map((item, index) => {
          const isActive = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={isActive}
              aria-controls={`panel-${item.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => select(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={cn(
                'relative inline-flex shrink-0 items-center gap-1.5 rounded-t-[6px] border-[1.5px] border-b-0 border-border-strong px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm',
                isActive
                  ? 'z-10 -mb-[1.5px] bg-surface pb-[9.5px] text-ink'
                  : 'bg-surface-sunk text-ink-muted hover:bg-surface-hover hover:text-ink',
              )}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] rounded-t-[4px] bg-marigold"
                />
              ) : null}
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span className="tabular-mono rounded-[3px] border border-border-strong bg-chalk px-1.5 py-0.5 text-[10px] leading-none text-ink">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeItem ? (
        <div
          role="tabpanel"
          id={`panel-${activeItem.id}`}
          aria-labelledby={`tab-${activeItem.id}`}
          tabIndex={0}
          className="rounded-b-[6px] rounded-tr-[6px] border-[1.5px] border-border-strong bg-surface p-4 shadow-paper-sm sm:p-5"
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}
