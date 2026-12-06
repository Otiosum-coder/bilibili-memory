import { describe, expect, it } from "vitest";
import {
  isDashboardStatsSnapshotUsable,
  localDayKey,
  type DashboardStatsSnapshot,
} from "./dashboardStatsSnapshot";

const makeSnapshot = (overrides: Partial<DashboardStatsSnapshot> = {}): DashboardStatsSnapshot => ({
  v: 1,
  at: 1,
  localDay: "2026-12-06",
  viewWindowDays: 30,
  authorRecentDays: 30,
  authorSortBy: "watchSeconds",
  recordStartedAtSec: null,
  view: {
    dailySeries: [{ day: "2026-12-06", views: 1, uniqueContents: 1 }],
    realtimeSince: null,
    // 这里用最小占位对象，可用性判断不读这些字段内部
    viewSummary: {} as never,
    windowSummary: {} as never,
    hourSlots: new Array(24).fill(0),
    peakHour: null,
    topAuthors: [],
  },
  ...overrides,
});

describe("localDayKey", () => {
  it("按本地时区输出 YYYY-MM-DD", () => {
    const ms = new Date(2026, 11, 6, 23, 59, 0).getTime();
    expect(localDayKey(ms)).toBe("2026-12-06");
  });
});

describe("isDashboardStatsSnapshotUsable", () => {
  const nowMs = new Date(2026, 11, 6, 10, 0, 0).getTime();
  const base = { viewWindowDays: 30, authorRecentDays: 30, authorSortBy: "watchSeconds", nowMs };

  it("口径与自然日一致时可用", () => {
    expect(isDashboardStatsSnapshotUsable(makeSnapshot(), base)).toBe(true);
  });

  it("跨自然日不可用", () => {
    expect(
      isDashboardStatsSnapshotUsable(makeSnapshot({ localDay: "2026-12-05" }), base),
    ).toBe(false);
  });

  it("窗口天数不同不可用", () => {
    expect(isDashboardStatsSnapshotUsable(makeSnapshot(), { ...base, viewWindowDays: 7 })).toBe(
      false,
    );
  });

  it("榜单口径不同不可用", () => {
    expect(
      isDashboardStatsSnapshotUsable(makeSnapshot(), { ...base, authorSortBy: "recentVideos" }),
    ).toBe(false);
  });

  it("版本不符或为空不可用", () => {
    expect(isDashboardStatsSnapshotUsable(null, base)).toBe(false);
    expect(
      isDashboardStatsSnapshotUsable(makeSnapshot({ v: 2 as unknown as 1 }), base),
    ).toBe(false);
  });
});
