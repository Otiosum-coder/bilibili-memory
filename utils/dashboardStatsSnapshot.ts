import type { DailyViewPoint, PeakHourWindow, TopAuthor, ViewSummary } from "./historyStats";
import { getStorageValue, setStorageValue } from "./storage";

/**
 * 总览「统计视图」快照。
 *
 * 目的只有一个：**让总览首屏立刻有内容**，而不是每次打开都等历史事件读完才画图。
 *
 * 这里刻意只存**已经算好的聚合结果**（每天观看数、时段分布、排行等），
 * 不存任何标题 / UP 名 / 原始事件——体积小、也不涉及隐私内容。
 *
 * 快照永远只是「先用着」：页面打开后仍会按原有链路重新读事件、重算并覆盖它
 * （stale-while-revalidate）。所以即使数据变了，最多先闪一下旧值，随后自动刷新；
 * 跨自然日、筛选口径变了，一律判定为不可用，直接走实时链路。
 */
export const DASHBOARD_STATS_SNAPSHOT = "dashboardStatsSnapshot";

export interface DashboardStatsView {
  dailySeries: DailyViewPoint[];
  realtimeSince: number | null;
  viewSummary: ViewSummary;
  windowSummary: ViewSummary;
  hourSlots: number[];
  peakHour: PeakHourWindow | null;
  topAuthors: TopAuthor[];
}

export interface DashboardStatsSnapshot {
  v: 1;
  at: number;
  /** 生成时的本地自然日，跨天即失效（“今天/本周”的统计口径会变） */
  localDay: string;
  viewWindowDays: number;
  authorRecentDays: number;
  authorSortBy: string;
  recordStartedAtSec: number | null;
  view: DashboardStatsView;
}

/** 本地自然日键，YYYY-MM-DD（与统计口径一致：都按本地时区切日） */
export const localDayKey = (ms: number): string => {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
};

/**
 * 快照是否可用于当前界面口径。
 * 版本、窗口天数、榜单口径、自然日任意一项不符都判不可用——宁可多算一次，
 * 也不能拿旧口径的数字冒充当前筛选的结果。
 */
export const isDashboardStatsSnapshotUsable = (
  snapshot: DashboardStatsSnapshot | null | undefined,
  expected: {
    viewWindowDays: number;
    authorRecentDays: number;
    authorSortBy: string;
    nowMs: number;
  },
): snapshot is DashboardStatsSnapshot => {
  if (!snapshot || snapshot.v !== 1) return false;
  if (!Array.isArray(snapshot.view?.dailySeries)) return false;
  if (snapshot.viewWindowDays !== expected.viewWindowDays) return false;
  if (snapshot.authorRecentDays !== expected.authorRecentDays) return false;
  if (snapshot.authorSortBy !== expected.authorSortBy) return false;
  return snapshot.localDay === localDayKey(expected.nowMs);
};

export const readDashboardStatsSnapshot = async (): Promise<DashboardStatsSnapshot | null> => {
  try {
    return await getStorageValue<DashboardStatsSnapshot | null>(DASHBOARD_STATS_SNAPSHOT, null);
  } catch {
    return null;
  }
};

export const writeDashboardStatsSnapshot = async (
  snapshot: DashboardStatsSnapshot,
): Promise<void> => {
  try {
    await setStorageValue(DASHBOARD_STATS_SNAPSHOT, snapshot);
  } catch {
    // 快照只是加速，写入失败不影响任何功能
  }
};
