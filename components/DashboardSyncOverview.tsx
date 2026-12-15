import { useEffect, useState } from "react";
import { ChevronDown, Clock3, Heart, History, Star, Users } from "lucide-react";
import { buildDashboardSync, DASHBOARD_SYNC_KEYS } from "../utils/dashboardSync";
import { localDayKey } from "../utils/dashboardStatsSnapshot";
import { formatDateTime } from "../utils/format";

const icons = { 历史记录: History, 关注列表: Users, 收藏夹: Star, 点赞与投币: Heart };

const formatCompactTime = (timestamp: number, now: number) => {
  const date = new Date(timestamp);
  const day = localDayKey(timestamp);
  const today = localDayKey(now);
  const label = day === today ? "今天" : day.slice(0, 4) === today.slice(0, 4) ? day.slice(5) : day;
  return `${label.replaceAll("-", "/")} ${date.toTimeString().slice(0, 5)}`;
};

const SyncTime = ({ at, now }: { at: number; now: number }) => {
  const date = new Date(at);
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(at)} className="tabular-nums">
      {formatCompactTime(at, now)}
    </time>
  );
};

export const DashboardSyncOverview = ({
  loggedIn,
  folderCount,
}: {
  loggedIn: boolean | null;
  folderCount: number | null;
}) => {
  const [expanded, setExpanded] = useState(true);
  const [values, setValues] = useState<Record<string, unknown> | null>();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let revision = 0;
    const read = async () => {
      const current = ++revision;
      const saved = await browser.storage.local.get(DASHBOARD_SYNC_KEYS).catch(() => null);
      if (current !== revision) return;
      setValues(saved);
      setNow(Date.now());
    };
    const onChange = (changes: Record<string, unknown>) => {
      if (DASHBOARD_SYNC_KEYS.some((key) => key in changes)) void read();
    };
    void read();
    browser.storage.local.onChanged.addListener(onChange);
    return () => {
      revision++;
      browser.storage.local.onChanged.removeListener(onChange);
    };
  }, []);

  const overview = values && buildDashboardSync(values, now, loggedIn, folderCount);
  const nextAt = overview?.upcoming && "at" in overview.upcoming ? overview.upcoming.at : null;
  useEffect(() => {
    const delay = nextAt !== null ? Math.min(60_000, nextAt - Date.now()) : 60_000;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, delay));
    return () => window.clearTimeout(timer);
  }, [now, nextAt]);

  if (!overview) {
    return (
      <span role="status" className="text-xs text-gray-500 dark:text-neutral-400">
        {values === null ? "同步时间暂不可用" : "正在读取同步时间…"}
      </span>
    );
  }

  const { rows, upcoming } = overview;
  return (
    <>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="dashboard-sync-times"
        onClick={() => setExpanded(!expanded)}
        title="按上次同步记录和设定间隔估算，实际时间可能稍晚。上次记录不代表同步全部成功。"
        className="inline-flex min-h-11 flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl border border-pink-100/70 bg-white/50 px-3.5 py-2.5 text-sm text-gray-600 shadow-sm transition-colors hover:bg-white/75 hover:text-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 dark:border-white/10 dark:bg-neutral-900/40 dark:text-neutral-300 dark:hover:bg-neutral-800/60 dark:hover:text-pink-300"
      >
        <Clock3 className="h-3.5 w-3.5 text-pink-500" aria-hidden="true" />
        自动同步
        {!expanded && upcoming && (
          <span className="text-xs text-gray-600 dark:text-neutral-300">
            {upcoming.name}
            {"at" in upcoming ? `预计 ${formatCompactTime(upcoming.at, now)}` : "已到预计时间"}
          </span>
        )}
        <ChevronDown className={`h-4 w-4 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <section
        id="dashboard-sync-times"
        aria-label="自动同步时间一览"
        className={
          expanded
            ? "order-last grid w-full grid-cols-1 gap-x-4 gap-y-2 min-[660px]:grid-cols-2 min-[1120px]:grid-cols-4"
            : "hidden"
        }
      >
        {rows.map(({ name, cadence, last, next }) => {
          const Icon = icons[name];
          return (
            <div
              key={name}
              className="min-w-0 border-gray-200/80 dark:border-white/10 min-[660px]:pl-2 min-[660px]:even:border-l min-[1120px]:[&:nth-child(3)]:border-l"
            >
              <div className="mb-0.5 flex flex-wrap items-center justify-between gap-x-2">
                <h2 className="flex items-center gap-1 text-xs font-semibold text-gray-800 dark:text-neutral-100">
                  <Icon className="h-3.5 w-3.5 text-[var(--ui-accent)]" aria-hidden="true" />
                  {name}
                </h2>
                <span className="text-xs text-gray-500 dark:text-neutral-400">{cadence}</span>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs leading-4 text-gray-500 dark:text-neutral-400">
                <span>上次</span>
                <span>{last ? <SyncTime at={last} now={now} /> : "暂无"}</span>
                <span aria-hidden="true">·</span>
                <span>预计</span>
                {typeof next === "number" ? (
                  <span className="font-medium text-[var(--ui-accent)]">
                    <SyncTime at={next} now={now} />
                  </span>
                ) : (
                  <span>{next}</span>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
};
