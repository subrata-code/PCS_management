import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Clock, Home, Plane, XCircle } from 'lucide-react';
import type { FloorPersonDto, FloorRoomDto } from '@office-pulse/shared';
import { EmptyState, Modal, StatusPill } from '@/components/ui';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function personChipColor(status: FloorPersonDto['attendanceStatus']): string {
  if (status === 'present') return 'bg-leaf text-leaf-on border-border-strong';
  if (status === 'remote') return 'bg-peacock text-peacock-on border-border-strong';
  if (status === 'late' || status === 'half_day')
    return 'bg-marigold text-marigold-on border-border-strong';
  if (status === 'leave') return 'bg-peacock-soft text-peacock-text border-peacock-text';
  if (status === 'absent') return 'bg-brick text-brick-on border-border-strong';
  return 'bg-surface-sunk text-ink-muted border-border-subtle';
}

function personStatusPill(status: FloorPersonDto['attendanceStatus']) {
  if (status === 'present') {
    return <StatusPill tone="success" icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />} label="Present" />;
  }
  if (status === 'remote') {
    return <StatusPill tone="primary" icon={<Home className="h-3 w-3" aria-hidden="true" />} label="Remote" />;
  }
  if (status === 'late') {
    return <StatusPill tone="highlight" icon={<Clock className="h-3 w-3" aria-hidden="true" />} label="Late" />;
  }
  if (status === 'half_day') {
    return <StatusPill tone="highlight" label="Half day" />;
  }
  if (status === 'leave') {
    return <StatusPill tone="primary" icon={<Plane className="h-3 w-3" aria-hidden="true" />} label="Leave" />;
  }
  if (status === 'absent') {
    return <StatusPill tone="danger" icon={<XCircle className="h-3 w-3" aria-hidden="true" />} label="Absent" />;
  }
  return <StatusPill tone="neutral" label="Not marked" />;
}

/**
 * Interactive Office Floor Map — departments rendered as crisp paper rooms
 * with avatar badges; clicking any room opens the room details drawer.
 */
export function OfficeFloorMap({ rooms }: { rooms: FloorRoomDto[] }) {
  const [selectedRoom, setSelectedRoom] = useState<FloorRoomDto | null>(null);

  if (rooms.length === 0) {
    return (
      <EmptyState
        title="No office rooms yet"
        description="Add departments and employees in Company Setup and Directory to populate the live floor map."
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((room) => (
          <button
            key={room.id}
            type="button"
            onClick={() => setSelectedRoom(room)}
            className="group flex flex-col overflow-hidden rounded-[8px] border-[1.5px] border-border-strong bg-surface text-left shadow-paper-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-paper-md"
          >
            <div className="flex w-full items-center justify-between gap-2 border-b-[1.5px] border-border-strong bg-surface-sunk px-3.5 py-2">
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-ink">
                <Building2 className="h-4 w-4 text-peacock-text" aria-hidden="true" />
                {room.name}
              </span>
              <span className="tabular-mono rounded-[3px] border border-border-strong bg-chalk px-1.5 py-0.5 text-[10px] font-bold text-ink">
                {room.headcount}
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-3 p-3.5">
              {room.members.length === 0 ? (
                <p className="text-xs text-ink-muted">Room ready — no staff assigned yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {room.members.slice(0, 12).map((m) => (
                    <span
                      key={m.id}
                      title={`${m.fullName} — ${m.attendanceStatus}`}
                      className={`tabular-mono inline-flex h-8 w-8 items-center justify-center rounded-[5px] border-[1.5px] text-[11px] font-bold ${personChipColor(m.attendanceStatus)}`}
                    >
                      {initials(m.fullName)}
                    </span>
                  ))}
                  {room.members.length > 12 ? (
                    <span className="tabular-mono inline-flex h-8 items-center rounded-[5px] border-[1.5px] border-border-subtle bg-surface-sunk px-2 text-[11px] font-semibold text-ink-muted">
                      +{room.members.length - 12}
                    </span>
                  ) : null}
                </div>
              )}

              <div className="tabular-mono flex flex-wrap gap-2 text-[11px] text-ink-muted">
                <span>P:{room.presentCount}</span>
                <span>L:{room.lateCount}</span>
                <span>R:{room.remoteCount}</span>
                <span>Lv:{room.leaveCount}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      <Modal
        open={Boolean(selectedRoom)}
        onClose={() => setSelectedRoom(null)}
        variant="drawer"
        title={selectedRoom ? `${selectedRoom.name} (${selectedRoom.code})` : 'Room'}
        description={selectedRoom ? `${selectedRoom.headcount} team member(s)` : undefined}
      >
        {selectedRoom ? (
          selectedRoom.members.length === 0 ? (
            <EmptyState
              title="Empty room"
              description="Assign employees to this department in the Directory."
            />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {selectedRoom.members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link
                      to={`/employees/${m.id}`}
                      className="truncate font-semibold text-peacock-text hover:underline"
                    >
                      {m.fullName}
                    </Link>
                    <p className="tabular-mono text-[11px] text-ink-muted">
                      {m.employeeCode} · {m.designationName || 'Member'}
                    </p>
                  </div>
                  {personStatusPill(m.attendanceStatus)}
                </li>
              ))}
            </ul>
          )
        ) : null}
      </Modal>
    </>
  );
}
