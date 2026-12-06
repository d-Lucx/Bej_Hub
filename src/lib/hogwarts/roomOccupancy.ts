import type { RoomId } from './floor-map-layout.ts';
import { hourlyTelemetry, type TelemetrySample } from './office-types.ts';

export interface RoomOccupancySample extends TelemetrySample {
  room: RoomId;
}

export function getRoom24hOccupancy(room: RoomId, samples: readonly RoomOccupancySample[], now = new Date()) {
  return hourlyTelemetry(samples.filter(sample => sample.room === room && Number.isSafeInteger(sample.value)), now);
}
