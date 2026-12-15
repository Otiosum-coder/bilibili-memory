import {
  DEFAULT_FAV_AUTO_SYNC_ENABLED,
  DEFAULT_FAV_SYNC_INTERVAL_MINUTES,
  DEFAULT_FOLLOWING_AUTO_SYNC_ENABLED,
  DEFAULT_FOLLOWING_SYNC_INTERVAL_MINUTES,
  DEFAULT_INTERACTIONS_AUTO_SYNC_ENABLED,
  DEFAULT_INTERACTIONS_SYNC_INTERVAL_MINUTES,
  FAVORITES_AUTO_SYNC_ENABLED,
  FAVORITES_LAST_SYNC,
  FAVORITES_SYNC_INTERVAL,
  FOLLOWING_AUTO_SYNC_ENABLED,
  FOLLOWING_LAST_SYNC,
  FOLLOWING_SYNC_INTERVAL,
  HISTORY_LAST_SYNC,
  INTERACTIONS_AUTO_SYNC_ENABLED,
  INTERACTIONS_LAST_SYNC,
  INTERACTIONS_SYNC_INTERVAL,
  SYNC_INTERVAL,
} from "./constants";

const schedules = [
  {
    name: "历史记录",
    last: HISTORY_LAST_SYNC,
    interval: SYNC_INTERVAL,
    defaultMinutes: 1,
    toggle: null,
    defaultEnabled: true,
  },
  {
    name: "关注列表",
    last: FOLLOWING_LAST_SYNC,
    interval: FOLLOWING_SYNC_INTERVAL,
    defaultMinutes: DEFAULT_FOLLOWING_SYNC_INTERVAL_MINUTES,
    toggle: FOLLOWING_AUTO_SYNC_ENABLED,
    defaultEnabled: DEFAULT_FOLLOWING_AUTO_SYNC_ENABLED,
  },
  {
    name: "收藏夹",
    last: FAVORITES_LAST_SYNC,
    interval: FAVORITES_SYNC_INTERVAL,
    defaultMinutes: DEFAULT_FAV_SYNC_INTERVAL_MINUTES,
    toggle: FAVORITES_AUTO_SYNC_ENABLED,
    defaultEnabled: DEFAULT_FAV_AUTO_SYNC_ENABLED,
  },
  {
    name: "点赞与投币",
    last: INTERACTIONS_LAST_SYNC,
    interval: INTERACTIONS_SYNC_INTERVAL,
    defaultMinutes: DEFAULT_INTERACTIONS_SYNC_INTERVAL_MINUTES,
    toggle: INTERACTIONS_AUTO_SYNC_ENABLED,
    defaultEnabled: DEFAULT_INTERACTIONS_AUTO_SYNC_ENABLED,
  },
] as const;

export const DASHBOARD_SYNC_KEYS = schedules.flatMap(({ last, interval, toggle }) =>
  toggle ? [last, interval, toggle] : [last, interval],
);

const formatInterval = (minutes: number) => {
  if (minutes === 1) return "每分钟";
  if (minutes === 1440) return "每天";
  if (minutes % 1440 === 0) return `每 ${minutes / 1440} 天`;
  if (minutes % 60 === 0) return `每 ${minutes / 60} 小时`;
  return `每 ${minutes} 分钟`;
};

export const buildDashboardSync = (
  values: Record<string, unknown>,
  now: number,
  loggedIn: boolean | null,
  folderCount: number | null,
) => {
  const rows = schedules.map((schedule) => {
    const enabled = !schedule.toggle || (values[schedule.toggle] ?? schedule.defaultEnabled);
    const minutes = Number(values[schedule.interval] ?? schedule.defaultMinutes);
    const hasInterval = Number.isFinite(minutes) && minutes > 0;
    const timestamp = Number(values[schedule.last]);
    const last = timestamp > 0 && Number.isFinite(new Date(timestamp).getTime()) ? timestamp : null;
    const estimate = () => {
      if (!enabled) return "自动同步已关闭";
      if (loggedIn === false) return "等待登录";
      if (schedule.last === FAVORITES_LAST_SYNC) {
        if (folderCount === null) return "读取中…";
        if (folderCount === 0) return "暂无收藏夹";
      }
      if (!hasInterval) return "间隔未确定";
      if (!last) return "等待首次同步";
      const next = last + minutes * 60_000;
      if (!Number.isFinite(new Date(next).getTime())) return "间隔未确定";
      return next <= now ? "已到预计时间" : next;
    };
    return {
      name: schedule.name,
      cadence: enabled && hasInterval ? formatInterval(minutes) : "",
      last,
      next: estimate(),
    };
  });

  let upcoming: { name: string; at: number } | null = null;
  let due: { name: string; due: true } | null = null;
  for (const { name, next } of rows) {
    if (typeof next === "number" && (!upcoming || next < upcoming.at)) {
      upcoming = { name, at: next };
    } else if (next === "已到预计时间" && !due) {
      due = { name, due: true };
    }
  }
  return { rows, upcoming: due ?? upcoming };
};
