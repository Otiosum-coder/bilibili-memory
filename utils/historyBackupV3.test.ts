import { describe, expect, it } from "vitest";
import { buildHistoryBackupV3Fields, normalizeHistoryBackupFallbackRows } from "./historyBackupV3";
import type { HistoryEvent, HistoryItem, HistoryTombstone } from "./types";

const historyItem = (overrides: Partial<HistoryItem> = {}): HistoryItem => ({
  id: 1,
  bvid: "BV1test",
  title: "Test video",
  cover: "cover.jpg",
  business: "archive",
  view_at: 1_700_000_000,
  author_name: "Uploader",
  author_mid: 10,
  ...overrides,
});

const historyEvent = ({ uploaded: _uploaded, ...item }: HistoryItem): HistoryEvent => ({
  ...item,
  event_id: `${item.business}:${item.id}:${item.view_at}`,
  content_key: `${item.business}:${item.id}`,
  observed_at: item.view_at,
  schema_version: 1,
});

describe("buildHistoryBackupV3Fields", () => {
  it("omits the duplicated projection and keeps events and tombstones", () => {
    const item = historyItem();
    const event = historyEvent(item);
    const tombstone: HistoryTombstone = {
      tombstone_id: "deleted-event",
      scope: "event",
      event_id: event.event_id,
      deleted_through_view_at: item.view_at,
      deleted_at: item.view_at + 1,
      source: "extension-ui",
    };

    const fields = buildHistoryBackupV3Fields([item], [event], [tombstone]);

    expect(fields).toMatchObject({
      formatVersion: 3,
      historyEvents: [event],
      historyTombstones: [tombstone],
      historyUploadState: [],
      historyFallback: [],
    });
    expect(fields).not.toHaveProperty("history");
  });

  it("stores upload state compactly for matching snapshots", () => {
    const item = historyItem({ uploaded: true });

    const fields = buildHistoryBackupV3Fields([item], [historyEvent(item)], []);

    expect(fields.historyEvents[0]).not.toHaveProperty("uploaded");
    expect(fields.historyUploadState).toEqual([[item.id, item.view_at, item.business]]);
    expect(fields.historyFallback).toEqual([]);
  });

  it("keeps the original projection when a same-second event would win on import", () => {
    const video = historyItem({ uploaded: true });
    const stream = historyItem({ business: "live" });
    const earlier = historyItem({ view_at: video.view_at - 1 });
    const events = [historyEvent(video), historyEvent(stream), historyEvent(earlier)];

    const fields = buildHistoryBackupV3Fields([video], events, []);

    expect(fields.historyFallback).toEqual([video]);
    expect(fields.historyUploadState).toEqual([[video.id, video.view_at, "archive"]]);
    expect(buildHistoryBackupV3Fields([stream], events, []).historyFallback).toEqual([]);
  });

  it("keeps only unreconstructable rows and their upload state", () => {
    const matching = historyItem({ uploaded: true });
    const fallback = historyItem({ id: 2, title: "Legacy title", uploaded: true });
    const staleEvent = historyEvent({ ...fallback, title: "Different title" });

    const fields = buildHistoryBackupV3Fields(
      [matching, fallback],
      [historyEvent(matching), staleEvent],
      [],
    );

    expect(fields.historyUploadState).toEqual([
      [matching.id, matching.view_at, matching.business],
      [fallback.id, fallback.view_at, fallback.business],
    ]);
    expect(fields.historyFallback).toEqual([fallback]);
  });
});

describe("normalizeHistoryBackupFallbackRows", () => {
  it("converts decimal strings to numbers before checking eligibility and deduplicating", () => {
    const row = historyItem({ id: 7, view_at: 120 });
    const result = normalizeHistoryBackupFallbackRows(
      [{ ...row, id: "007", view_at: "120" }, historyItem({ id: 7, view_at: 90 })],
      (snapshot) => snapshot.id === 7 && snapshot.view_at <= 120,
    );

    expect(result).toEqual({ rows: [row], skipped: 1 });
  });

  it("rejects invalid IDs and timestamps without coercing them into valid keys", () => {
    const invalid = [
      true,
      [7],
      {},
      null,
      0,
      -1,
      1.5,
      "7.0",
      " 7",
      "1e2",
      Number.MAX_SAFE_INTEGER + 1,
    ];
    const candidates = invalid.flatMap((value) => [
      { ...historyItem(), id: value },
      { ...historyItem(), view_at: value },
    ]);

    const result = normalizeHistoryBackupFallbackRows(candidates, () => true);

    expect(result).toEqual({ rows: [], skipped: candidates.length });
  });

  it("normalizes numeric string IDs, rejects invalid snapshots, and keeps the newest duplicate", () => {
    const result = normalizeHistoryBackupFallbackRows(
      [
        { ...historyItem({ id: 7 }), id: "7", view_at: "100" },
        historyItem({ id: 7, view_at: 120 }),
        historyItem({ id: 7, view_at: 90 }),
        { ...historyItem({ id: 8 }), view_at: "invalid" },
        { ...historyItem({ id: 9 }), business: "unknown" },
      ],
      (snapshot) => snapshot.business === "archive",
    );

    expect(result.rows).toMatchObject([{ id: 7, view_at: 120 }]);
    expect(result.skipped).toBe(4);
  });

  it("retains the latest eligible snapshot when the newest visit was deleted", () => {
    const original = historyItem({ view_at: 100 });
    const deleted = historyItem({ view_at: 110 });

    const result = normalizeHistoryBackupFallbackRows(
      [deleted, original],
      (snapshot) => snapshot.view_at !== deleted.view_at,
    );

    expect(result).toEqual({ rows: [original], skipped: 1 });
  });

  it("keeps a rewatch after the deletion cutoff while filtering all earlier visits", () => {
    const rewatch = historyItem({ view_at: 101 });
    const result = normalizeHistoryBackupFallbackRows(
      [historyItem({ view_at: 99 }), rewatch, historyItem({ view_at: 100 })],
      (snapshot) => snapshot.view_at > 100,
    );

    expect(result).toEqual({ rows: [rewatch], skipped: 2 });
  });
});
