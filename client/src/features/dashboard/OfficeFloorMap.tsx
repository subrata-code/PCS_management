import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight } from 'lucide-react';
import type { FloorPersonDto, FloorRoomDto } from '@office-pulse/shared';
import { cn } from '@/lib/cn';
import { EmptyState, Modal } from '@/components/ui';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

const STATUS_DOT: Record<FloorPersonDto['attendanceStatus'], string> = {
  present: 'bg-emerald-500',
  remote: 'bg-teal-500',
  late: 'bg-amber-500',
  half_day: 'bg-amber-500',
  leave: 'bg-sky-500',
  absent: 'bg-rose-500',
  unmarked: 'bg-neutral-400',
};

const STATUS_LABEL: Record<FloorPersonDto['attendanceStatus'], string> = {
  present: 'Present',
  remote: 'Remote',
  late: 'Late',
  half_day: 'Half day',
  leave: 'On leave',
  absent: 'Absent',
  unmarked: 'Unmarked',
};

/**
 * Refined Executive Office Floor Map.
 * Uses hairline borders, soft neutral elevation, and dot+text status indicators.
 */
export function OfficeFloorMap({
  rooms,
  theme = 'light',
}: {
  rooms: FloorRoomDto[];
  theme?: 'light' | 'dark';
}) {
  const [selectedRoom, setSelectedRoom] = useState<FloorRoomDto | null>(null);
  const dark = theme === 'dark';

  if (rooms.length === 0) {
    return (
      <EmptyState
        title="No departments yet"
        description="Add departments and employees in Company Setup and Directory to populate live room presence."
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            onClick={() => setSelectedRoom(room)}
            className={cn(
              'group flex flex-col gap-3 rounded-xl border p-4 text-left transition-colors duration-150',
              dark
                ? 'border-white/10 bg-[#171B1B] text-[#F2F4F3] hover:border-white/25 hover:bg-[#1C2121]'
                : 'border-black/[0.08] bg-white text-[#171717] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-black/20 hover:bg-[#FCFCFB]',
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Building2
                  className={cn('h-4 w-4 shrink-0', dark ? 'text-[#5EC2B7]' : 'text-[#525252]')}
                  aria-hidden="true"
                />
                <span className="truncate font-display text-sm font-semibold">{room.name}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'tabular-mono rounded-full px-2 py-0.5 text-[11px] font-medium',
                    dark ? 'bg-white/10 text-[#D4DFDD]' : 'bg-[#F3F4F6] text-[#374151]',
                  )}
                >
                  {room.headcount}
                </span>
                <ChevronRight
                  className={cn(
                    'h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5',
                    dark ? 'text-[#7F918E]' : 'text-[#9CA3AF]',
                  )}
                  aria-hidden="true"
                />
              </div>
            </div>

            {room.members.length === 0 ? (
              <p className={cn('text-xs', dark ? 'text-[#8B9D9A]' : 'text-[#6B7280]')}>
                No staff assigned yet
              </p>
            ) : (
              <div className="flex -space-x-1.5 overflow-hidden">
                {room.members.slice(0, 8).map((m) => (
                  <span
                    key={m.id}
                    title={`${m.fullName} — ${STATUS_LABEL[m.attendanceStatus]}`}
                    className={cn(
                      'relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold',
                      dark
                        ? 'border-[#171B1B] bg-[#242B2B] text-[#E8EEEC]'
                        : 'border-white bg-[#F3F4F6] text-[#1F2937]',
                    )}
                  >
                    {initials(m.fullName)}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute right-0 bottom-0 h-2 w-2 rounded-full ring-1',
                        STATUS_DOT[m.attendanceStatus],
                        dark ? 'ring-[#171B1B]' : 'ring-white',
                      )}
                    />
                  </span>
                ))}
                {room.members.length > 8 ? (
                  <span
                    className={cn(
                      'tabular-mono inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-semibold',
                      dark
                        ? 'border-[#171B1B] bg-[#1F2626] text-[#A4B3B0]'
                        : 'border-white bg-[#E5E7EB] text-[#4B5563]',
                    )}
                  >
                    +{room.members.length - 8}
                  </span>
                ) : null}
              </div>
            )}

            <div
              className={cn(
                'tabular-mono flex flex-wrap gap-3 text-[11px]',
                dark ? 'text-[#8FA09D]' : 'text-[#6B7280]',
              )}
            >
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {room.presentCount} in
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {room.lateCount} late
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-teal-500" aria-hidden="true" />
                {room.remoteCount} remote
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" aria-hidden="true" />
                {room.leaveCount} leave
              </span>
            </div>
          </button>
        ))}
      </div>

      <Modal
        open={Boolean(selectedRoom)}
        onClose={() => setSelectedRoom(null)}
        variant="drawer"
        title={selectedRoom ? `${selectedRoom.name}` : 'Department'}
        description={
          selectedRoom ? `${selectedRoom.code} · ${selectedRoom.headcount} member(s)` : undefined
        }
      >
        {selectedRoom ? (
          selectedRoom.members.length === 0 ? (
            <EmptyState
              title="Empty department"
              description="Assign employees to this department in the Directory."
            />
          ) : (
            <ul className="divide-y divide-black/[0.06] dark:divide-white/10">
              {selectedRoom.members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6] text-xs font-semibold text-[#1F2937] dark:bg-white/10 dark:text-white">
                      {initials(m.fullName)}
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/employees/${m.id}`}
                        className="truncate text-sm font-medium text-ink hover:underline"
                      >
                        {m.fullName}
                      </Link>
                      <p className="tabular-mono truncate text-xs text-ink-muted">
                        {m.employeeCode} · {m.designationName || 'Member'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F9FAFB] px-2.5 py-0.5 text-xs font-medium text-[#374151] dark:border-white/10 dark:bg-white/5 dark:text-[#D1D5DB]">
                    <span
                      className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT[m.attendanceStatus])}
                      aria-hidden="true"
                    />
                    {STATUS_LABEL[m.attendanceStatus]}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Modal>
    </>
  );
}
