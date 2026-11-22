const DAY_MS = 86_400_000;

/** 固定本轮时间边界，近期和较早记录恰好覆盖全年，不重复读取边界秒。 */
export const getDashboardHistoryWindows = (
  nowMs: number,
  initialDays = 90,
  maximumDays = 365,
) => {
  const recentFrom = Math.floor((nowMs - initialDays * DAY_MS) / 1000);
  return {
    recent: { from: recentFrom, to: Math.floor(nowMs / 1000) },
    older: maximumDays > initialDays
      ? { from: Math.floor((nowMs - maximumDays * DAY_MS) / 1000), to: recentFrom - 1 }
      : null,
  };
};

/** 两段记录都就绪才发布，避免把近 90 天的数量暂时显示成「本年」。 */
export const readDashboardHistoryWindow = async <T>(
  windows: ReturnType<typeof getDashboardHistoryWindows>,
  read: (fromSec: number, toSec: number) => Promise<T[]>,
): Promise<T[]> => {
  const [recent, older] = await Promise.all([
    read(windows.recent.from, windows.recent.to),
    windows.older
      ? read(windows.older.from, windows.older.to)
      : Promise.resolve([]),
  ]);
  return [...older, ...recent];
};

/** 合并并发刷新；读取期间又发生变化时，至少再读取一次，不能吞掉同步完成通知。 */
export const createCoalescedRefresh = <T>(refresh: (options: T) => Promise<void>) => {
  let active: Promise<void> | null = null;
  let pending: { options: T } | null = null;

  return (options: T): Promise<void> => {
    pending = { options };
    if (active) return active;
    active = Promise.resolve().then(async () => {
      try {
        while (pending) {
          const current = pending.options;
          pending = null;
          await refresh(current);
        }
      } finally {
        active = null;
      }
    });
    return active;
  };
};
