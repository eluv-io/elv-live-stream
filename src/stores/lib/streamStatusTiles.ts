// Status summary bar tiles: per-tile match rules and counts over stream records.
import {QUALITY_MAP, STATUS_MAP} from "@/utils/constants";
import {LogEntries} from "@/utils/stream/stream";

export type StatusTileKey = "running" | "inactive" | "warning" | "error" | "degraded";

export interface StatusTileStream {
  status?: string;
  errors?: unknown;
  warnings?: unknown;
  quality?: unknown;
}

export interface StatusTile {
  key: StatusTileKey;
  label: string;
  Matches: (stream: StatusTileStream) => boolean;
}

const INACTIVE_STATUSES: string[] = [
  STATUS_MAP.INACTIVE,
  STATUS_MAP.STOPPED,
  STATUS_MAP.UNINITIALIZED,
  STATUS_MAP.UNCONFIGURED
];

const DEGRADED_QUALITIES: unknown[] = [QUALITY_MAP.DEGRADED, QUALITY_MAP.SEVERE];

// Tiles overlap: warning/error/degraded come from live status, so they can also be running.
export const STATUS_TILES: StatusTile[] = [
  {key: "running", label: "Running", Matches: stream => stream.status === STATUS_MAP.RUNNING},
  {key: "inactive", label: "Inactive", Matches: stream => INACTIVE_STATUSES.includes(stream.status ?? "")},
  {key: "warning", label: "Warning", Matches: stream => LogEntries(stream.warnings).length > 0},
  {key: "error", label: "Error", Matches: stream => LogEntries(stream.errors).length > 0},
  {key: "degraded", label: "Degraded", Matches: stream => DEGRADED_QUALITIES.includes(stream.quality)}
];

/** Count of streams per tile key, plus `total`. */
export const CountByTile = (streams: StatusTileStream[]): Record<StatusTileKey | "total", number> => {
  const counts = {total: streams.length} as Record<StatusTileKey | "total", number>;
  STATUS_TILES.forEach(tile => {
    counts[tile.key] = streams.filter(tile.Matches).length;
  });
  return counts;
};

/** Whether a stream matches any selected tile; an empty selection matches everything. */
export const MatchesTiles = (stream: StatusTileStream, selected: StatusTileKey[]): boolean => {
  if(!selected?.length) { return true; }
  return STATUS_TILES.some(tile => selected.includes(tile.key) && tile.Matches(stream));
};
