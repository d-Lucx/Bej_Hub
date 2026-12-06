import { isoDay } from '../../hogwarts/contracts.ts';
import type { RoomId } from './floor-map-layout.ts';

export function parseScheduledSlotRange(slot: string): [number, number] | null {
  const match = /^(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})$/.exec(slot.trim());
  if (!match) return null;
  const [, h1, m1, h2, m2] = match.map(Number);
  if (h1 > 23 || h2 > 24 || m1 > 59 || m2 > 59 || (h2 === 24 && m2 !== 0)) return null;
  const start = h1 * 60 + m1;
  const end = h2 * 60 + m2;
  return start < end ? [start, end] : null;
}

interface RoomBooking { id: string; room: RoomId; date: string; slot: string; }

export function detectRoomProximityConflicts(bookings: readonly RoomBooking[]) {
  const groups = new Map<string, Array<RoomBooking & { start: number; end: number }>>();
  for (const booking of bookings) {
    const range = parseScheduledSlotRange(booking.slot);
    if (!range || !isoDay.safeParse(booking.date).success) continue;
    const key = `${booking.date}:${booking.room}`;
    const group = groups.get(key) ?? [];
    group.push({ ...booking, start: range[0], end: range[1] });
    groups.set(key, group);
  }
  return [...groups.values()].flatMap(group => {
    group.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    return group.flatMap((first, index) => group.slice(index + 1)
      .filter(second => first.id !== second.id && second.start < first.end)
      .map(second => ({ room: first.room, date: first.date, ids: [first.id, second.id], start: second.start, end: Math.min(first.end, second.end) })));
  });
}
