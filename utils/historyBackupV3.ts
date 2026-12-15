import type { HistoryEvent, HistoryItem, HistoryTombstone, HistoryUploadMarker } from "./types";

const HISTORY_SNAPSHOT_FIELDS: Array<Exclude<keyof HistoryItem, "uploaded">> = [
  "bvid",
  "title",
  "cover",
  "tag_name",
  "business",
  "view_at",
  "id",
  "cid",
  "author_name",
  "author_mid",
  "uri",
  "progress",
  "duration",
  "is_fav",
];

const isSameSnapshot = (item: HistoryItem, event: HistoryEvent): boolean =>
  HISTORY_SNAPSHOT_FIELDS.every((field) => item[field] === event[field]);

export const parseHistoryBackupNumber = (value: unknown): number | null => {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

export interface HistoryBackupV3Fields {
  formatVersion: 3;
  historyEvents: HistoryEvent[];
  historyTombstones: HistoryTombstone[];
  historyUploadState: HistoryUploadMarker[];
  historyFallback: HistoryItem[];
}

export const normalizeHistoryBackupFallbackRows = (
  rawRows: unknown[],
  isEligible: (snapshot: HistoryItem) => boolean,
): { rows: HistoryItem[]; skipped: number } => {
  const latestById = new Map<number, HistoryItem>();
  let skipped = 0;

  for (const rawRow of rawRows) {
    if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
      skipped += 1;
      continue;
    }

    const rawSnapshot = rawRow as Record<string, unknown>;
    const id = parseHistoryBackupNumber(rawSnapshot.id);
    const viewAt = parseHistoryBackupNumber(rawSnapshot.view_at);
    if (id === null || viewAt === null || typeof rawSnapshot.business !== "string") {
      skipped += 1;
      continue;
    }

    const snapshot = { ...rawSnapshot, id, view_at: viewAt } as HistoryItem;
    if (!isEligible(snapshot)) {
      skipped += 1;
      continue;
    }

    const previous = latestById.get(id);
    if (previous) {
      skipped += 1;
      if (viewAt <= previous.view_at) continue;
    }
    latestById.set(id, snapshot);
  }

  return { rows: [...latestById.values()], skipped };
};

export const buildHistoryBackupV3Fields = (
  history: HistoryItem[],
  events: HistoryEvent[],
  tombstones: HistoryTombstone[],
): HistoryBackupV3Fields => {
  const latestById = new Map<number, HistoryEvent>();
  for (const event of events) {
    const previous = latestById.get(event.id);
    if (!previous || event.view_at >= previous.view_at) latestById.set(event.id, event);
  }

  const historyUploadState: HistoryUploadMarker[] = [];
  const historyFallback: HistoryItem[] = [];

  for (const item of history) {
    const latest = latestById.get(item.id);
    if (!latest || !isSameSnapshot(item, latest)) {
      historyFallback.push(item);
    }
    if (item.uploaded === true) {
      historyUploadState.push([item.id, item.view_at, item.business]);
    }
  }

  return {
    formatVersion: 3,
    historyEvents: events,
    historyTombstones: tombstones,
    historyUploadState,
    historyFallback,
  };
};
