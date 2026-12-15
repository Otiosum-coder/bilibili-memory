import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FileText, LayoutDashboard, LogIn, RefreshCw, X } from "lucide-react";
import { DashboardSyncOverview } from "../components/DashboardSyncOverview";
import {
  DailyChangeChart,
  DailyViewChart,
  DailyViewLineChart,
  STACK_ORDER,
  STACK_TYPE,
  TREND_CHART_HEIGHT,
  TREND_SUMMARY_HEIGHT,
  formatDayLabel,
  HOUR_HEADER_HEIGHT,
} from "../components/dashboard/dailyCharts";
import { DailyViewHeatmap } from "../components/dashboard/heatmap";
import {
  HourSlotChart,
  ProportionBar,
  formatReportDuration,
} from "../components/dashboard/reportCharts";
import { HistoryReportModal } from "../components/dashboard/HistoryReportModal";
import { formatCount } from "../utils/format";
import {
  FOLLOWING_LAST_SYNC,
  HISTORY_LAST_SYNC,
  FAVORITES_LAST_SYNC,
  FAVORITES_LAST_FULL_SYNC,
  INTERACTIONS_LAST_SYNC,
  FOLLOWING_SYNC_PROGRESS,
  FAVORITE_FOLDER_SYNC_PROGRESS,
  ALL_FAVORITE_FOLDERS_SYNC_PROGRESS,
  COLLECTION_ARCHIVE_SYNC_PROGRESS,
  COLLECTION_LATEST_UPDATED_ID,
  INTERACTIONS_SYNC_PROGRESS,
  FAV_COVER_ARCHIVE_PROGRESS,
  COLLECTION_COVER_ARCHIVE_PROGRESS,
  HAS_FULL_FOLLOWING_SYNC,
} from "../utils/constants";
import {
  countFavResources,
  countVanishArchive,
  countAssets,
  countSubscribedCollectionResources,
  getAllFavFolders,
  getAllFollowing,
  getAllFollowingEvents,
  getAllInteractions,
  getAllSubscribedCollections,
  getAllVanishedFavResources,
  getAllVanishArchive,
  getEarliestHistoryEventViewAt,
  getHistoryEventsInRange,
  getLatestFavoriteFolderId,
  getLatestUpdatedCollectionId,
  getTotalHistoryCount,
} from "../utils/db";
import { isInvalidatedResource } from "../utils/favVanishedDiff";
import {
  createCoalescedRefresh,
  getDashboardHistoryWindows,
  readDashboardHistoryWindow,
} from "../utils/dashboardLoading";
import {
  collectLiveVanishArchive,
  enrichArchiveFromLive,
  mergeArchiveWithLegacy,
  mergeVanishArchive,
  normalizeArchiveReasons,
} from "../utils/vanishArchive";
import {
  CHANGE_TYPE_COLOR,
  CHANGE_TYPE_LABEL,
  buildDailyChangeSeries,
  buildDashboardMetrics,
  buildRecentEvents,
  earliestEventDay,
  summarizeEventTypes,
  type EventTypeTotals,
} from "../utils/followingStats";
import { buildFollowingStats } from "../utils/followingQuery";
import { INTERACTION_TYPE_LABEL, buildInteractionStats } from "../utils/interactionQuery";
import {
  REPORT_KINDS,
  REPORT_KIND_LABEL,
  REQUIRED_COVERAGE_DAYS,
  buildDailyViewSeries,
  buildHistoryReport,
  buildHourHistogram,
  buildHourAxisLabels,
  buildReportAvailability,
  buildTopAuthors,
  findPeakDay,
  findPeakHourWindow,
  filterEventsInRange,
  formatHourWindow,
  resolvePeriodStartMs,
  startOfLocalDaySec,
  summarizeViewCounts,
  toDayKey,
  toStatsEvents,
  type ReportKind,
} from "../utils/historyStats";
import {
  getTrendChartForRange,
  getTrendChartOptions,
  type TrendChartKind,
} from "../utils/dashboardCharts";
import { getStorageValue, setStorageValue } from "../utils/storage";
import {
  type DashboardStatsSnapshot,
  isDashboardStatsSnapshotUsable,
  localDayKey,
  readDashboardStatsSnapshot,
  writeDashboardStatsSnapshot,
} from "../utils/dashboardStatsSnapshot";
import type { FollowingEvent, HistoryEvent } from "../utils/types";
import type { FollowingSyncProgress } from "../utils/followingSync";
import type { InteractionSyncProgress } from "../utils/interactionSync";
import type { CoverArchiveProgress } from "../utils/favCoverArchive";
import { FollowingChangeDetailModal } from "../components/FollowingChangeDetailModal";
import { FollowingChangeListModal } from "../components/FollowingChangeListModal";

/** 「最近变动」面板里直接展示的预览条数；更早的在「查看更多」弹窗里 */
const CHANGE_PREVIEW_SIZE = 6;

/**
 * KPI 涨跌的基准。只存「上次打开总览时」的六个数字：
 * 用 storage.local 是因为它跟随扩展 ID 保留，扩展升级/浏览器重启后仍然在。
 */
const DASHBOARD_KPI_SNAPSHOT = "dashboardKpiSnapshot";

interface DashboardKpiSnapshot {
  at: number;
  values: Record<string, number>;
}

interface DashboardMetrics {
  historyCount: number;
  favoriteCount: number;
  folderCount: number;
  collectionCount: number;
  collectionResourceCount: number;
  vanishedCount: number;
}

/** 每个 KPI 点进去对应的页面；失效内容单独走消失档案 */
const KPI_ROUTES: Record<string, string> = {
  historyCount: "/history",
  favoriteCount: "/favorites",
  collectionCount: "/collections",
  collectionResourceCount: "/collections",
  followingCount: "/following",
  vanishedCount: "/vanished",
};

const RANGES = [
  { days: 7, label: "近 7 天" },
  { days: 30, label: "近 30 天" },
  { days: 90, label: "近 90 天" },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 观看统计的窗口选项。上限就是年报需要的天数（365），
 * 这样"本年"始终落在已加载的窗口内，不必再查一次库。
 */
const VIEW_WINDOW_OPTIONS = [
  { days: 7, label: "近 7 天" },
  { days: 30, label: "近 30 天" },
  { days: 90, label: "近 90 天" },
  { days: 365, label: "近一年" },
] as const;

const MAX_VIEW_WINDOW_DAYS = 365;
/** 首屏只读最近 90 天，全年记录在第二段后台补齐，避免首次进入被整年事件拖住 */
const INITIAL_VIEW_WINDOW_DAYS = 90;

/** 「最近在看的 UP 主」用的近期窗口 */
const AUTHOR_RECENT_OPTIONS = [
  { days: 7, label: "近 7 天" },
  { days: 30, label: "近 30 天" },
  { days: 90, label: "近 90 天" },
] as const;

type AuthorSortKey = "watchSeconds" | "recentVideos";

const AUTHOR_SORT_OPTIONS: { key: AuthorSortKey; label: string }[] = [
  { key: "watchSeconds", label: "观看时长" },
  { key: "recentVideos", label: "视频数" },
];

/** 报告清单里的统计周期说明 */
const REPORT_KIND_WINDOW_LABEL: Record<ReportKind, string> = {
  week: "最近 7 天",
  month: "最近 30 天",
  year: "自然年",
};

/** 总览「最近在看的 UP 主」最多展示几位，用来和右侧报告区高度对齐 */
const DASHBOARD_TOP_AUTHOR_LIMIT = 9;

// 星期分布已废弃：周几看得多对回顾没有指导意义，改画"时段分布"

/** 记录起点只展示日期，不展示时分 */
const formatRecordStart = (timestampSec: number): string =>
  new Date(timestampSec * 1000).toLocaleDateString();

const formatRelativeDay = (day: string): string => {
  const today = new Date();
  const todayDay = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, "0")}-${`${today.getDate()}`.padStart(2, "0")}`;
  return day === todayDay ? "今天" : day;
};

const WatchStatsSkeleton = () => (
  <div role="status" aria-label="正在加载观看记录统计">
    <div className="flex flex-wrap gap-x-6 gap-y-2" aria-hidden="true">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="w-14">
          <div className="h-4 w-8 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
          <div className="mt-0.5 h-7 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
        </div>
      ))}
    </div>
    <div className="mt-2 h-4 w-44 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
    <div className="mt-4 flex flex-wrap items-center gap-2" aria-hidden="true">
      {VIEW_WINDOW_OPTIONS.map((option) => (
        <span
          key={option.days}
          className="animate-pulse rounded-full bg-gray-100 px-3 py-1 text-sm text-transparent"
        >
          {option.label}
        </span>
      ))}
      <span className="ml-auto h-5 w-24 animate-pulse rounded-full bg-gray-100" />
    </div>
    <div className={`${TREND_SUMMARY_HEIGHT} mb-2`} aria-hidden="true">
      <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
    </div>
    <div
      className={`mt-3 ${TREND_CHART_HEIGHT} animate-pulse rounded-lg bg-gray-50 dark:bg-neutral-800/50`}
    />
    <div className="mt-4 rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
      <div className={`${HOUR_HEADER_HEIGHT} mb-1`} aria-hidden="true">
        <div className="h-5 w-44 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
      </div>
      <div className="mt-3 h-[132px] animate-pulse rounded bg-gray-50 dark:bg-neutral-800/50" />
      <div className="mt-1 h-[9px] animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start" aria-hidden="true">
      <div>
        <div className="mb-2 h-6 w-48 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
        <div className="h-5 animate-pulse rounded bg-gray-50 dark:bg-neutral-800/50" />
        <div className="mt-0.5">
          {Array.from({ length: DASHBOARD_TOP_AUTHOR_LIMIT }).map((_, index) => (
            <div key={index} className="flex h-7 items-center gap-3">
              <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
              <div className="ml-auto h-3 w-20 animate-pulse rounded bg-gray-100" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col">
        <div className="h-5 w-20 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
        <div className="mt-1 h-4 w-4/5 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
        <div className="mt-3 space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-14 animate-pulse rounded-lg bg-gray-50 dark:bg-neutral-800/50"
            />
          ))}
        </div>
        <div className="mt-3 h-12 animate-pulse rounded bg-gray-50 dark:bg-neutral-800/50" />
      </div>
    </div>
    <span className="sr-only">正在读取完整观看统计</span>
  </div>
);

const Panel = ({
  title,
  hint,
  action,
  children,
  className = "",
  loading = false,
  loadingContent,
}: {
  title: string;
  loading?: boolean;
  loadingContent?: React.ReactNode;
  hint?: string;
  /** 标题右侧的操作入口（如「查看更多」）。入口放右上角，不占正文高度 */
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    className={`ui-panel rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 ${className}`}
  >
    <div className="ui-panel-heading mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-gray-900 dark:text-neutral-100">{title}</h2>
      <div className="flex shrink-0 items-center gap-3">
        {hint ? <span className="text-xs text-gray-400 dark:text-neutral-500">{hint}</span> : null}
        {action}
      </div>
    </div>
    {loading
      ? (loadingContent ?? (
          <div role="status" aria-label={"正在加载" + title} className="space-y-3 py-3">
            <div className="h-4 w-1/3 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
            <div className="h-24 animate-pulse rounded-lg bg-gray-50 dark:bg-neutral-800/50" />
          </div>
        ))
      : children}
  </section>
);

/**
 * 小问号说明。长口径不该一直摊在面板里，但「完整播放是下限」这类警告
 * 仍然要有一行可见的摘要，细节收进这里。
 */
const InfoTip = ({
  label,
  align = "left",
  children,
}: {
  label: string;
  align?: "left" | "right";
  children: React.ReactNode;
}) => (
  <span className="group relative inline-flex shrink-0 items-center align-middle">
    <button
      type="button"
      aria-label={label}
      className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-gray-300 text-[9px] leading-none text-gray-400 transition-colors hover:border-pink-300 hover:text-pink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 dark:border-neutral-600 dark:text-neutral-500 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
    >
      ?
    </button>
    <span
      role="tooltip"
      className={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-72 rounded-lg bg-gray-900 p-3 text-left text-xs font-normal leading-relaxed text-gray-100 shadow-lg group-hover:block group-focus-within:block dark:bg-neutral-700 ${
        align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
      }`}
    >
      {children}
    </span>
  </span>
);

export const Dashboard = () => {
  const count = formatCount;
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [viewLoading, setViewLoading] = useState(true);
  const [followingLoading, setFollowingLoading] = useState(true);
  const [archiveLoading, setArchiveLoading] = useState(true);
  const [assetsLoading, setAssetsLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [rangeDays, setRangeDays] = useState<number>(30);
  /** 「最近变动」面板：预览条数由常量决定，完整列表在弹窗里 */
  const [changeListOpen, setChangeListOpen] = useState(false);
  /** 正在看明细的那条变动；`null` 表示弹窗关闭 */
  const [activeChangeEvent, setActiveChangeEvent] = useState<FollowingEvent | null>(null);
  const [viewEvents, setViewEvents] = useState<HistoryEvent[]>([]);
  const [recordStartedAt, setRecordStartedAt] = useState<number | null>(null);
  const [viewWindowDays, setViewWindowDays] = useState<number>(30);
  const [trendChart, setTrendChart] = useState<TrendChartKind>("bar");
  const [authorRecentDays, setAuthorRecentDays] = useState<number>(30);
  const [authorSortBy, setAuthorSortBy] = useState<AuthorSortKey>("watchSeconds");
  /** 首屏加速：上一次算好的统计视图，只在首屏短暂展示，后台读完后覆盖 */
  const [snapshotView, setSnapshotView] = useState<DashboardStatsSnapshot["view"] | null>(null);
  const [reportKind, setReportKind] = useState<ReportKind | null>(null);
  const [metrics, setMetrics] = useState({
    historyCount: 0,
    favoriteCount: 0,
    folderCount: 0,
    collectionCount: 0,
    collectionResourceCount: 0,
    vanishedCount: 0,
  });
  /** 上次打开总览时的 KPI，用来算涨跌；null 表示第一次打开，没有基准 */
  const [kpiBaseline, setKpiBaseline] = useState<Record<string, number> | null>(null);
  const kpiBaselineLoadedRef = useRef(false);
  /** 收藏封面的条目覆盖率：分子有本地字节，分母有封面地址 */
  const [favoriteCoverStats, setFavoriteCoverStats] = useState({ archived: 0, total: 0 });
  const [interactionProgress, setInteractionProgress] = useState<InteractionSyncProgress | null>(
    null,
  );
  const [interactionSyncing, setInteractionSyncing] = useState(false);
  const [following, setFollowing] = useState<Awaited<ReturnType<typeof getAllFollowing>>>([]);
  const [events, setEvents] = useState<FollowingEvent[]>([]);
  const [interactions, setInteractions] = useState<Awaited<ReturnType<typeof getAllInteractions>>>(
    [],
  );
  const [progress, setProgress] = useState<FollowingSyncProgress | null>(null);
  const [hasBaseline, setHasBaseline] = useState(false);
  const [assetCount, setAssetCount] = useState(0);
  const [avatarAssetCount, setAvatarAssetCount] = useState(0);
  const [coverAssetCount, setCoverAssetCount] = useState(0);
  const [coverArchiveProgress, setCoverArchiveProgress] = useState<CoverArchiveProgress | null>(
    null,
  );
  const [collectionCoverArchiveProgress, setCollectionCoverArchiveProgress] =
    useState<CoverArchiveProgress | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [biliLoggedIn, setBiliLoggedIn] = useState<boolean | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("https://api.bilibili.com/x/web-interface/nav", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { data?: { isLogin?: boolean } } | null) => {
        if (!active) return;
        setBiliLoggedIn(Boolean(payload?.data?.isLogin));
      })
      .catch(() => {
        if (!active) return;
        setBiliLoggedIn(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const dashboardMountedRef = useRef(true);
  useEffect(() => {
    dashboardMountedRef.current = true;
    return () => {
      dashboardMountedRef.current = false;
    };
  }, []);

  /**
   * 首屏加速：挂载时读一次上次的统计快照，口径一致才拿来“先画出来”。
   * 真正的数据仍由 loadData 读事件重算，算完会覆盖快照（stale-while-revalidate）。
   * 只在首次挂载读取，避免筛选变化时又被旧快照盖回去。
   */
  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await readDashboardStatsSnapshot();
      if (!active || !saved) return;
      const usable = isDashboardStatsSnapshotUsable(saved, {
        viewWindowDays,
        authorRecentDays,
        authorSortBy,
        nowMs: Date.now(),
      });
      if (!usable) return;
      setSnapshotView(saved.view);
      if (typeof saved.recordStartedAtSec === "number")
        setRecordStartedAt(saved.recordStartedAtSec);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 口径一变，旧快照立即作废，绝不拿旧窗口/旧榜单口径的数字冒充当前筛选 */
  useEffect(() => {
    setSnapshotView(null);
  }, [viewWindowDays, authorRecentDays, authorSortBy]);

  const loadData = useCallback(async (options: { background?: boolean } = {}) => {
    if (!dashboardMountedRef.current) return;
    if (!options.background) {
      setLoading(true);
      setViewLoading(true);
      setFollowingLoading(true);
      setArchiveLoading(true);
      setAssetsLoading(true);
    }
    const windows = getDashboardHistoryWindows(
      Date.now(),
      INITIAL_VIEW_WINDOW_DAYS,
      MAX_VIEW_WINDOW_DAYS,
    );
    try {
      // 顶部只等计数和小目录，不再等观看事件、全年报告或图片归档。
      const [
        historyCount,
        favoriteCount,
        folders,
        collections,
        followingList,
        quickVanishedCount,
        savedKpiSnapshot,
      ] = await Promise.all([
        getTotalHistoryCount(),
        countFavResources(),
        getAllFavFolders(),
        getAllSubscribedCollections(),
        getAllFollowing(),
        countVanishArchive("favorites").catch(() => 0),
        getStorageValue<DashboardKpiSnapshot | null>(DASHBOARD_KPI_SNAPSHOT, null),
      ]);
      const collectionResourceCount = await countSubscribedCollectionResources(
        collections.map((collection) => collection.id),
      );
      if (!dashboardMountedRef.current) return;
      const initialMetrics: DashboardMetrics = {
        historyCount,
        favoriteCount,
        folderCount: folders.length,
        collectionCount: collections.length,
        collectionResourceCount,
        vanishedCount: quickVanishedCount,
      };
      setMetrics(initialMetrics);
      setFollowing(followingList);
      if (!kpiBaselineLoadedRef.current) {
        kpiBaselineLoadedRef.current = true;
        setKpiBaseline(savedKpiSnapshot?.values ?? null);
      }
      setLoading(false);

      const phases = [
        (async () => {
          try {
            const [completeEvents, earliestViewAt] = await Promise.all([
              readDashboardHistoryWindow(windows, getHistoryEventsInRange),
              getEarliestHistoryEventViewAt(),
            ]);
            if (!dashboardMountedRef.current) return;
            // 首次加载和静默刷新都只提交完整窗口，全年统计不显示半成品。
            setViewEvents(completeEvents);
            setRecordStartedAt(earliestViewAt);
          } finally {
            if (dashboardMountedRef.current) setViewLoading(false);
          }
        })(),
        (async () => {
          try {
            const [eventList, savedProgress, savedBaseline] = await Promise.all([
              getAllFollowingEvents(),
              getStorageValue<FollowingSyncProgress | null>(FOLLOWING_SYNC_PROGRESS, null),
              getStorageValue(HAS_FULL_FOLLOWING_SYNC, false),
            ]);
            if (!dashboardMountedRef.current) return;
            setEvents(eventList);
            setProgress(savedProgress);
            setHasBaseline(savedBaseline);
          } finally {
            if (dashboardMountedRef.current) setFollowingLoading(false);
          }
        })(),
        (async () => {
          try {
            const [
              favorites,
              interactionList,
              storedArchive,
              legacyArchive,
              savedInteractionProgress,
            ] = await Promise.all([
              getAllFavResources(),
              getAllInteractions(),
              getAllVanishArchive(),
              getAllVanishedFavResources(),
              getStorageValue<InteractionSyncProgress | null>(INTERACTIONS_SYNC_PROGRESS, null),
            ]);
            if (!dashboardMountedRef.current) return;
            const archiveItems = normalizeArchiveReasons(
              enrichArchiveFromLive(
                mergeVanishArchive(
                  mergeArchiveWithLegacy(storedArchive, legacyArchive),
                  collectLiveVanishArchive({
                    favorites,
                    collections: [],
                    following: followingList,
                    interactions: interactionList,
                    isInvalidated: isInvalidatedResource,
                  }),
                ),
                favorites,
              ),
            );
            const vanishedCount = archiveItems.filter((item) => item.source === "favorites").length;
            const candidates = favorites.filter((item) => Boolean(item.cover));
            setMetrics((current) => ({ ...current, vanishedCount }));
            setFavoriteCoverStats({
              archived: candidates.filter((item) => Boolean(item.coverAssetId)).length,
              total: candidates.length,
            });
            setInteractions(interactionList);
            setInteractionProgress(savedInteractionProgress);
            // 涨跌基准与实际展示的原生计数保持同一口径。
            await setStorageValue<DashboardKpiSnapshot>(DASHBOARD_KPI_SNAPSHOT, {
              at: Date.now(),
              values: {
                historyCount,
                favoriteCount,
                collectionCount: collections.length,
                collectionResourceCount,
                followingCount: followingList.length,
                vanishedCount,
              },
            }).catch((error) => console.warn("保存总览 KPI 快照失败:", error));
          } finally {
            if (dashboardMountedRef.current) setArchiveLoading(false);
          }
        })(),
        (async () => {
          try {
            const [assets, avatarAssets, coverAssets, savedCover, savedCollectionCover] =
              await Promise.all([
                countAssets(),
                countAssets("avatar"),
                countAssets("cover"),
                getStorageValue<CoverArchiveProgress | null>(FAV_COVER_ARCHIVE_PROGRESS, null),
                getStorageValue<CoverArchiveProgress | null>(
                  COLLECTION_COVER_ARCHIVE_PROGRESS,
                  null,
                ),
              ]);
            if (!dashboardMountedRef.current) return;
            setAssetCount(assets);
            setAvatarAssetCount(avatarAssets);
            setCoverAssetCount(coverAssets);
            setCoverArchiveProgress(savedCover);
            setCollectionCoverArchiveProgress(savedCollectionCover);
          } finally {
            if (dashboardMountedRef.current) setAssetsLoading(false);
          }
        })(),
      ];
      const results = await Promise.allSettled(phases);
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error("加载总览分区失败:", index, result.reason);
        }
      });
    } catch (error) {
      console.error("加载总览失败:", error);
      if (dashboardMountedRef.current) toast.error("加载总览失败");
    } finally {
      if (dashboardMountedRef.current) {
        setLoading(false);
        setViewLoading(false);
        setFollowingLoading(false);
        setArchiveLoading(false);
        setAssetsLoading(false);
      }
    }
  }, []);

  // 不缓存结果；并发通知合并，读取期间的变化再补读一轮。
  const refresh = useMemo(() => createCoalescedRefresh(loadData), [loadData]);
  const load = useCallback((options: { background?: boolean } = {}) => refresh(options), [refresh]);

  useEffect(() => {
    // 恢复最早的总览刷新方式：每次进入总览都从 IndexedDB 重新读取，
    // 不使用模块级缓存，避免切页回来仍看到旧数据。
    void load();
  }, [load]);

  // 从后台切回总览（切标签、切应用、合盖恢复）时补一次静默刷新。
  const foregroundRefreshAtRef = useRef(Date.now());
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - foregroundRefreshAtRef.current < 1000) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        foregroundRefreshAtRef.current = Date.now();
        void load({ background: true });
      }, 300);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  // 后台收藏/合集同步完成时自动补一次刷新；页面保持原样，不回骨架。
  useEffect(() => {
    let timer: number | undefined;
    const listener = (changes: Record<string, unknown>) => {
      const completed = [
        FAVORITE_FOLDER_SYNC_PROGRESS,
        ALL_FAVORITE_FOLDERS_SYNC_PROGRESS,
        COLLECTION_ARCHIVE_SYNC_PROGRESS,
        FOLLOWING_SYNC_PROGRESS,
        INTERACTIONS_SYNC_PROGRESS,
      ].some((key) => {
        const next = changes[key] as { newValue?: { status?: string } } | undefined;
        return next?.newValue?.status === "completed";
      });
      const dataChanged = [
        COLLECTION_LATEST_UPDATED_ID,
        HISTORY_LAST_SYNC,
        FOLLOWING_LAST_SYNC,
        FAVORITES_LAST_SYNC,
        FAVORITES_LAST_FULL_SYNC,
      ].some((key) => key in changes);
      if (!completed && !dataChanged) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void load({ background: true });
      }, 500);
    };
    browser.storage.local.onChanged.addListener(listener);
    return () => {
      window.clearTimeout(timer);
      browser.storage.local.onChanged.removeListener(listener);
    };
  }, [load]);

  /**
   * 只重读归档相关的数据，避免整页重载。
   *
   * 归档一轮要跑几十秒，任务会每 20 条写一次进度；面板订阅存储变化实时更新，
   * 用户不必对着静止的界面干等。
   */
  const refreshArchiveStats = useCallback(async () => {
    const [savedCover, savedCollectionCover, avatarCount, coverCount, total] = await Promise.all([
      getStorageValue<CoverArchiveProgress | null>(FAV_COVER_ARCHIVE_PROGRESS, null),
      getStorageValue<CoverArchiveProgress | null>(COLLECTION_COVER_ARCHIVE_PROGRESS, null),
      countAssets("avatar"),
      countAssets("cover"),
      countAssets(),
    ]);
    setCoverArchiveProgress(savedCover);
    setCollectionCoverArchiveProgress(savedCollectionCover);
    setAvatarAssetCount(avatarCount);
    setCoverAssetCount(coverCount);
    setAssetCount(total);
  }, []);

  useEffect(() => {
    const listener = (changes: Record<string, unknown>) => {
      if (FAV_COVER_ARCHIVE_PROGRESS in changes || COLLECTION_COVER_ARCHIVE_PROGRESS in changes) {
        void refreshArchiveStats();
      }
    };
    browser.storage.local.onChanged.addListener(listener);
    return () => browser.storage.local.onChanged.removeListener(listener);
  }, [refreshArchiveStats]);

  /** 关注 / 互动同步的进度会写到 storage，空状态里的按钮靠它显示实时条数 */
  useEffect(() => {
    const listener = (changes: Record<string, { newValue?: unknown }>) => {
      if (FOLLOWING_SYNC_PROGRESS in changes) {
        setProgress(
          (changes[FOLLOWING_SYNC_PROGRESS]?.newValue as FollowingSyncProgress | undefined) ?? null,
        );
      }
      if (INTERACTIONS_SYNC_PROGRESS in changes) {
        setInteractionProgress(
          (changes[INTERACTIONS_SYNC_PROGRESS]?.newValue as InteractionSyncProgress | undefined) ??
            null,
        );
      }
    };
    browser.storage.local.onChanged.addListener(listener);
    return () => browser.storage.local.onChanged.removeListener(listener);
  }, []);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setSyncError(null);
    const completed: string[] = [];
    const failed: string[] = [];
    const incomplete: string[] = [];
    try {
      const tasks = [
        {
          name: "历史记录",
          key: HISTORY_LAST_SYNC,
          run: () => browser.runtime.sendMessage({ action: "syncHistory", isFullSync: false }),
        },
        {
          name: "关注列表",
          key: FOLLOWING_LAST_SYNC,
          run: () => browser.runtime.sendMessage({ action: "syncFollowing" }),
        },
        {
          name: "收藏夹",
          key: FAVORITES_LAST_SYNC,
          run: async () => {
            const folders = await getAllFavFolders();
            if (folders.length === 0) throw new Error("还没有收藏夹，请先在收藏夹页同步一次");
            return browser.runtime.sendMessage({
              action: "syncAllFavoriteFolders",
              folders: folders.map((folder) => ({ id: folder.id, title: folder.title })),
              isFullSync: false,
            });
          },
        },
        {
          name: "点赞与投币",
          key: INTERACTIONS_LAST_SYNC,
          run: () => browser.runtime.sendMessage({ action: "syncInteractions" }),
        },
      ];

      for (const task of tasks) {
        try {
          const response = await task.run();
          if (!response?.success) throw new Error(response?.error || `${task.name}同步失败`);
          await setStorageValue(task.key, Date.now());
          completed.push(task.name);
          if (response.status === "incomplete") incomplete.push(task.name);
        } catch (error) {
          const detail = error instanceof Error ? error.message : "未知错误";
          failed.push(`${task.name}：${detail}`);
        }
      }

      await load({ background: true });
      if (failed.length === 0 && incomplete.length === 0) {
        toast.success("全部同步请求已完成");
      } else if (failed.length === 0) {
        toast(`四类同步请求已完成，但以下结果可能未完整抓取：${incomplete.join("、")}`);
      } else {
        const partial = incomplete.length ? `；结果可能未完整抓取：${incomplete.join("、")}` : "";
        const summary = `已完成 ${completed.length}/4 类同步请求；${failed.join("；")}${partial}`;
        setSyncError(summary);
        toast.error(summary);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知错误";
      setSyncError(`全部同步状态刷新失败：${message}`);
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  }, [load]);

  const handleSyncInteractions = useCallback(async () => {
    setInteractionSyncing(true);
    setSyncError(null);
    try {
      const response = await browser.runtime.sendMessage({ action: "syncInteractions" });
      if (!response?.success) throw new Error(response?.error || "互动记录同步失败");
      toast.success(response.message ?? "互动记录同步完成");
      await load({ background: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "互动记录同步失败";
      setSyncError(`互动记录同步失败：${message}`);
      toast.error(message);
    } finally {
      setInteractionSyncing(false);
    }
  }, [load]);

  const handleArchive = useCallback(async () => {
    setArchiving(true);
    try {
      // 只归档封面；头像现在只保存 URL，不再下载图片字节
      const [coverResponse, collectionResponse] = await Promise.all([
        browser.runtime.sendMessage({ action: "archiveFavCovers" }),
        browser.runtime.sendMessage({ action: "archiveCollectionCovers" }),
      ]);

      const messages: string[] = [];
      if (coverResponse?.success) messages.push(coverResponse.message ?? "封面归档完成");
      if (collectionResponse?.success) {
        messages.push(collectionResponse.message ?? "合集封面归档完成");
      }

      if (messages.length === 0) {
        throw new Error(coverResponse?.error ?? collectionResponse?.error ?? "图片归档失败");
      }
      toast.success(messages.join("；"));
      await load({ background: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "图片归档失败");
    } finally {
      setArchiving(false);
    }
  }, [load]);

  const kpis = useMemo(
    () => buildDashboardMetrics(metrics, following.length),
    [metrics, following.length],
  );

  const interactionStats = useMemo(() => buildInteractionStats(interactions), [interactions]);

  /** 只保留视频类的观看事件：直播接口不给时长与进度，文章不是视频，都不进统计 */
  const statsEvents = useMemo(() => toStatsEvents(viewEvents), [viewEvents]);

  const liveDailySeries = useMemo(
    () => buildDailyViewSeries(statsEvents, viewWindowDays, Date.now()),
    [statsEvents, viewWindowDays],
  );
  /** 首屏若命中快照，先用快照序列；viewLoading 结束后自动切回实时值 */
  const useSnapshotView = viewLoading ? snapshotView : null;
  const dailySeries = useSnapshotView?.dailySeries ?? liveDailySeries;

  /**
   * 图表只从“窗口内第一次真正有观看记录”的那天开始画。
   *
   * dailySeries 会把窗口内每一天都补成 0，这是为了日期轴连续；但插件刚开始记录之前
   * 的那些 0 并不是“那天没看”，而是“那天还没记录”。把这段空白画成 0 会让人误读，
   * 也会让柱状/折线/热力图大半幅面全是空的。这里只裁前导空白，不裁中间断档。
   */
  const chartSeries = useMemo(() => {
    const firstIndex = dailySeries.findIndex(
      (point) => point.uniqueContents > 0 || point.views > 0,
    );
    if (firstIndex === -1) return [];
    return firstIndex > 0 ? dailySeries.slice(firstIndex) : dailySeries;
  }, [dailySeries]);

  /**
   * 实时记录开始的时刻。
   *
   * 数据库升级时迁移生成的事件，其 `observed_at` 全都等于升级那一刻；实时同步写入的
   * 则接近同步时间。所以"最早的 observed_at"就是插件开始真实记录的时间点。
   * 早于它的日期只有**历史快照**（每个视频一条、且只反映最后一次观看状态），
   * 拿它当"记录自"会让人高估早期覆盖度。
   */
  const liveRealtimeSince = useMemo(() => {
    let earliest = Number.POSITIVE_INFINITY;
    for (const event of viewEvents) {
      const at = Number(event.observed_at);
      if (Number.isFinite(at) && at > 0 && at < earliest) earliest = at;
    }
    return Number.isFinite(earliest) ? Math.floor(earliest / 1000) : null;
  }, [viewEvents]);
  const realtimeSince = useSnapshotView?.realtimeSince ?? liveRealtimeSince;

  const liveViewSummary = useMemo(
    () => summarizeViewCounts(statsEvents, Date.now()),
    [statsEvents],
  );
  const viewSummary = useSnapshotView?.viewSummary ?? liveViewSummary;

  /**
   * 图表窗口内的子集。活跃天数 / 不同视频必须与图表同口径——
   * 用整年的数字配 7 天的图，用户会以为其中一个算错了。
   */
  const windowEvents = useMemo(() => {
    const fromSec = startOfLocalDaySec(Date.now()) - (viewWindowDays - 1) * (DAY_MS / 1000);
    return filterEventsInRange(statsEvents, fromSec, Math.floor(Date.now() / 1000));
  }, [statsEvents, viewWindowDays]);

  const liveWindowSummary = useMemo(
    () => summarizeViewCounts(windowEvents, Date.now()),
    [windowEvents],
  );
  const windowSummary = useSnapshotView?.windowSummary ?? liveWindowSummary;

  /**
   * 榜单按**近期**排序：只有全时段数字时，前几名都是 15–20 个视频，几乎没有区分度，
   * 也看不出"谁还在看、谁已经停了"。近期窗口一加，这些信息立刻出现。
   */
  /**
   * 名字兜底表：接口对部分内容类型不返回 author_name，实测会出现整行没有名字的条目。
   * 关注列表里已经有这些 UP 的当前昵称，直接拿来补，不额外发请求。
   */
  const authorNameByMid = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of following) {
      if (item.name) map.set(item.mid, item.name);
    }
    return map;
  }, [following]);

  const liveTopAuthors = useMemo(
    () =>
      buildTopAuthors(statsEvents, DASHBOARD_TOP_AUTHOR_LIMIT, {
        recentSinceSec: startOfLocalDaySec(Date.now()) - (authorRecentDays - 1) * (DAY_MS / 1000),
        nameByMid: authorNameByMid,
        sortBy: authorSortBy,
      }),
    [statsEvents, authorRecentDays, authorNameByMid, authorSortBy],
  );
  const topAuthors = useSnapshotView?.topAuthors ?? liveTopAuthors;

  /**
   * 时段分布与「最爱时段」都用**当前所选时间窗口内**的事件。
   *
   * 之前它们吃的是全量已加载事件（最多一年），于是切换「近 7 天 / 近 30 天」时段图纹丝不动——
   * 上面选了窗口、下面却是另一段时间的数据，属于口径不一致。
   */
  const windowStatsEvents = useMemo(() => {
    const toSec = Math.floor(Date.now() / 1000);
    return filterEventsInRange(statsEvents, toSec - viewWindowDays * (DAY_MS / 1000), toSec);
  }, [statsEvents, viewWindowDays]);

  /** 时段分布：24 小时，每小时一根柱子 */
  const liveHourSlots = useMemo(() => buildHourHistogram(windowStatsEvents), [windowStatsEvents]);
  const hourSlots = useSnapshotView?.hourSlots ?? liveHourSlots;
  const hourAxisLabels = useMemo(() => buildHourAxisLabels(), []);

  const peakDay = useMemo(() => findPeakDay(dailySeries), [dailySeries]);

  const livePeakHour = useMemo(
    () => findPeakHourWindow(buildHourHistogram(windowStatsEvents), 2),
    [windowStatsEvents],
  );
  const peakHour = useSnapshotView?.peakHour ?? livePeakHour;

  /** 实时链路算完（viewLoading=false）且确有数据时，把结果写回快照供下次首屏使用 */
  useEffect(() => {
    if (viewLoading || viewEvents.length === 0) return;
    if (!dashboardMountedRef.current) return;
    void writeDashboardStatsSnapshot({
      v: 1,
      at: Date.now(),
      localDay: localDayKey(Date.now()),
      viewWindowDays,
      authorRecentDays,
      authorSortBy,
      recordStartedAtSec: recordStartedAt,
      view: {
        dailySeries: liveDailySeries,
        realtimeSince: liveRealtimeSince,
        viewSummary: liveViewSummary,
        windowSummary: liveWindowSummary,
        hourSlots: liveHourSlots,
        peakHour: livePeakHour,
        topAuthors: liveTopAuthors,
      },
    });
  }, [
    viewLoading,
    viewEvents.length,
    viewWindowDays,
    authorRecentDays,
    authorSortBy,
    recordStartedAt,
    liveDailySeries,
    liveRealtimeSince,
    liveViewSummary,
    liveWindowSummary,
    liveHourSlots,
    livePeakHour,
    liveTopAuthors,
  ]);

  const reportAvailability = useMemo(
    () => buildReportAvailability(recordStartedAt, Date.now()),
    [recordStartedAt],
  );

  const activeReport = useMemo(
    () =>
      reportKind
        ? buildHistoryReport(statsEvents, reportKind, Date.now(), { nameByMid: authorNameByMid })
        : null,
    [reportKind, statsEvents, authorNameByMid],
  );

  /**
   * 报告周期内的关注变动（新增 / 取关 / 改名 / 注销）。
   *
   * 口径与报告一致：周报取最近 7 天、月报取最近 30 天、年报取自然年，
   * 都是"起点 → 现在"。数据来自 followingEvents，也就是插件观测到的事件；
   * 建立基线之前的变动无从回溯，这点在弹窗里写清楚。
   */
  const activeReportFollowing = useMemo((): EventTypeTotals | null => {
    if (!reportKind) return null;
    const fromMs = resolvePeriodStartMs(reportKind, Date.now());
    const toMs = Date.now();
    return summarizeEventTypes(
      events.filter((event) => event.occurred_at >= fromMs && event.occurred_at <= toMs),
    );
  }, [reportKind, events]);

  /** 覆盖天数不够的报告不出现按钮，避免生成一份看不出东西的报告；年报先始终展示，便于预览 */
  const availableReportKinds = useMemo(() => {
    const kinds = REPORT_KINDS.filter((kind) => reportAvailability.available[kind]);
    if (!kinds.includes("year")) kinds.push("year");
    return kinds;
  }, [reportAvailability]);

  const followingStats = useMemo(() => buildFollowingStats(following), [following]);

  const series = useMemo(
    () => buildDailyChangeSeries(events, rangeDays, Date.now()),
    [events, rangeDays],
  );

  const windowEventCount = useMemo(
    () => series.reduce((sum, point) => sum + point.total, 0),
    [series],
  );

  /**
   * 「最近变动」面板：只取最近 `CHANGE_PREVIEW_SIZE` 条做预览。
   *
   * 面板**不再**承担筛选与翻页——那两件事收在「查看更多」的弹窗里。
   * 面板的职责只是"扫一眼最近发生了什么"，把筛选 chip 和加载更多塞进来
   * 会让它变成一个小号的列表页，而它本来只有半栏宽。
   */
  const changePreviewEvents = useMemo(
    () => buildRecentEvents(events, CHANGE_PREVIEW_SIZE),
    [events],
  );
  /** 事件只带 mid，明细弹窗需要 `following` 快照里的完整档案 */
  const followingByMid = useMemo(
    () => new Map(following.map((entry) => [entry.mid, entry])),
    [following],
  );
  const recordStartDay = useMemo(() => earliestEventDay(events), [events]);

  /**
   * 正在归档的任务及其进度。
   *
   * `done` 取**库里的实际张数**而不是任务的累加计数——前者是事实，随落库实时变化；
   * 后者只在每 20 条写进度时才跳一次。
   */
  /** 收藏封面 + 合集封面的待归档总数。两者占用同一个 assets 的 cover 类型 */
  const coverArchivePending =
    (coverArchiveProgress?.remaining ?? 0) + (collectionCoverArchiveProgress?.remaining ?? 0);

  const runningArchiveTasks = (() => {
    const tasks: Array<{ label: string; done: number; total: number }> = [];
    if (coverArchivePending > 0) {
      tasks.push({
        label: "封面",
        done: coverAssetCount,
        total: coverAssetCount + coverArchivePending,
      });
    }
    return tasks;
  })();

  /** KPI 涨跌：只跟「上次打开总览」比；没有基准或没变化就不显示 */
  const handleKpiNavigate = async (metricKey: string) => {
    if (metricKey === "favoriteCount") {
      const folderId = await getLatestFavoriteFolderId().catch(() => null);
      navigate(folderId ? `/favorites?folder=${folderId}` : "/favorites");
      return;
    }
    if (metricKey === "collectionCount" || metricKey === "collectionResourceCount") {
      const collectionId = await getLatestUpdatedCollectionId().catch(() => null);
      navigate(collectionId ? `/collections?collection=${collectionId}` : "/collections");
      return;
    }
    const route = KPI_ROUTES[metricKey];
    if (route) navigate(route);
  };

  const kpiDelta = (key: string, value: number): number | null => {
    if (!kpiBaseline || key === "vanishedCount") return null;
    const previous = kpiBaseline[key];
    if (typeof previous !== "number" || !Number.isFinite(previous)) return null;
    const delta = value - previous;
    return delta === 0 ? null : delta;
  };

  const favoriteCoverPercent =
    favoriteCoverStats.total > 0
      ? Math.round((favoriteCoverStats.archived / favoriteCoverStats.total) * 1000) / 10
      : 0;
  const favoriteCoverCoverage =
    favoriteCoverStats.total > 0
      ? `${favoriteCoverStats.archived} / ${favoriteCoverStats.total} 条（${favoriteCoverPercent}%）`
      : "—";
  const interactionFetched =
    interactionProgress?.types.reduce((sum, item) => sum + item.fetchedCount, 0) ?? 0;
  const interactionProgressText = interactionSyncing
    ? interactionProgress
      ? `已抓取 ${interactionFetched} 条`
      : "已抓取 0 条，正在连接…"
    : "";

  return (
    <div className="ui-glass-scope dashboard-overview h-screen overflow-y-auto">
      <div className="mx-auto max-w-[1500px] px-6 py-5 lg:px-10">
        {biliLoggedIn === false && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span className="flex items-center gap-2">
              <LogIn className="h-4 w-4" />
              未登录 B 站，当前无法同步新数据。已有本地记录仍可查看。
            </span>
            <button
              type="button"
              onClick={() => void browser.tabs.create({ url: "https://www.bilibili.com" })}
              className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-transparent dark:text-amber-200 dark:hover:bg-amber-500/10"
            >
              去登录 B 站
            </button>
          </div>
        )}
        {syncError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
          >
            <span className="flex items-center gap-2">
              <X className="h-4 w-4" />
              {syncError}。已有本地数据不会被删除。
            </span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:border-red-500/40 dark:hover:bg-red-500/10"
            >
              知道了
            </button>
          </div>
        )}
        <div
          data-tour="dashboard-overview"
          className="ui-glass-card ui-glass-header mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
        >
          <div className="mr-auto flex flex-wrap items-center gap-3">
            <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-neutral-100">
              <LayoutDashboard className="h-5 w-5 text-pink-500" />
              总览
            </h1>
          </div>
          <div className="contents">
            <DashboardSyncOverview
              loggedIn={biliLoggedIn}
              folderCount={loading ? null : metrics.folderCount}
            />
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-full bg-pink-500 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "同步中…" : "全部同步"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-5" aria-busy="true" aria-label="正在加载总览">
            <div className="flex flex-wrap gap-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="h-[76px] min-w-[8.5rem] max-w-[15rem] flex-1 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/70"
                />
              ))}
            </div>
            <Panel
              title="观看记录统计"
              hint="正在读取观看记录…"
              loading
              loadingContent={<WatchStatsSkeleton />}
            >
              {null}
            </Panel>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-56 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/70" />
              <div className="h-56 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/70" />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-64 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/70" />
              <div className="h-64 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/70" />
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* A. 跨模块指标：沿用旧版的紧凑左对齐；口径说明只放在需要解释的
                ? 里，不占卡片正文，也不额外占一整行。 */}
            <div className="flex flex-wrap gap-3">
              {kpis.map((metric) => {
                const delta = kpiDelta(metric.key, metric.value);
                const route = KPI_ROUTES[metric.key];
                const tip =
                  metric.key === "favoriteCount"
                    ? metrics.folderCount > 0
                      ? `收藏内容分布在 ${metrics.folderCount} 个收藏夹。`
                      : "本地保存的收藏内容条数。"
                    : metric.key === "collectionResourceCount"
                      ? "只统计当前订阅合集在本地已同步的条目；已取消或已删除合集的旧内容不会计入。"
                      : metric.key === "vanishedCount"
                        ? "收藏夹来源的失效内容；点击卡片可进入消失档案。"
                        : null;
                return (
                  <div
                    key={metric.key}
                    className="ui-glass-card ui-glass-kpi relative min-w-[8.5rem] max-w-[15rem] flex-1 rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm transition-colors hover:border-pink-200 hover:bg-pink-50/30 focus-within:ring-2 focus-within:ring-pink-500 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/5"
                  >
                    {/* 覆盖整张卡的主点击区，? 按钮放在它上层，避免按钮嵌套 */}
                    <button
                      type="button"
                      onClick={() => void handleKpiNavigate(metric.key)}
                      aria-label={route ? `打开${metric.label}` : metric.label}
                      className="absolute inset-0 rounded-xl focus-visible:outline-none"
                    />
                    <div className="pointer-events-none flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500 dark:text-neutral-400">
                          {metric.label}
                        </p>
                        <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                          <p className="text-xl font-semibold tabular-nums text-gray-900 dark:text-neutral-100">
                            {count(metric.value)}
                          </p>
                          {delta !== null ? (
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                                delta > 0
                                  ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                                  : "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400"
                              }`}
                            >
                              {delta > 0 ? `+${count(delta)}` : count(delta)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {tip ? (
                        <div className="pointer-events-auto relative z-10 -mr-1 -mt-0.5">
                          <InfoTip label={`${metric.label}说明`} align="right">
                            {tip}
                          </InfoTip>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 观看记录统计：回答"我看了什么"，报告按记录覆盖天数门控 */}
            <Panel
              title="观看记录统计"
              loading={viewLoading && !snapshotView}
              loadingContent={<WatchStatsSkeleton />}
              hint={
                viewLoading && !snapshotView
                  ? "正在读取观看记录…"
                  : !recordStartedAt
                    ? "还没有观看记录"
                    : realtimeSince && recordStartedAt < realtimeSince - DAY_MS / 1000
                      ? `实时记录自 ${formatRecordStart(realtimeSince)}（更早为历史快照）`
                      : `记录自 ${formatRecordStart(recordStartedAt)}`
              }
            >
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {[
                  { label: "今天", value: viewSummary.todayVideos },
                  { label: "本周", value: viewSummary.weekVideos },
                  { label: "本月", value: viewSummary.monthVideos },
                  { label: "本年", value: viewSummary.yearVideos },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-xs text-gray-500 dark:text-neutral-400">{item.label}</p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-gray-900 dark:text-neutral-100">
                      {count(item.value)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-400 dark:text-neutral-500">
                <span>完整播放次数是下限。</span>
                <InfoTip label="观看统计口径">
                  「视频」是去重后的数量，同一视频当天看多次只算 1 个；「完整播放」是进度到达片尾
                  （≥95% 或接口标记已看完）的次数，同一视频循环播放会分别计数。 两者都只统计视频 /
                  番剧 / 课程，不含直播与文章。
                  计数来自插件的定时观测：扩展没在运行时的观看看不到，循环短于同步间隔时可能漏采，
                  所以完整播放次数是下限。
                </InfoTip>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {VIEW_WINDOW_OPTIONS.map((option) => (
                  <button
                    key={option.days}
                    type="button"
                    aria-pressed={viewWindowDays === option.days}
                    onClick={() => {
                      setViewWindowDays(option.days);
                      setTrendChart((current) => getTrendChartForRange(option.days, current));
                    }}
                    className={`rounded-full px-3 py-1 text-sm transition-colors ${
                      viewWindowDays === option.days
                        ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
                        : "text-gray-500 hover:bg-gray-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
                {/* 画法切换：柱状看单日高低、折线看走向、热力图看长期规律 */}
                <span className="ml-auto flex items-center gap-1">
                  {getTrendChartOptions(viewWindowDays).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTrendChart(option.value)}
                      aria-pressed={trendChart === option.value}
                      className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${
                        trendChart === option.value
                          ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
                          : "text-gray-400 hover:bg-gray-100 dark:text-neutral-500 dark:hover:bg-neutral-800"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </span>
              </div>

              <p
                className={`${TREND_SUMMARY_HEIGHT} mb-2 text-xs text-gray-400
                dark:text-neutral-500 formatted-counts`}
              >
                窗口内：活跃 <span>{count(windowSummary.activeDays)}</span> 天 · 视频{" "}
                <span>{count(windowSummary.uniqueContents)}</span> 个 · 完整播放{" "}
                <span>{count(windowSummary.completedPlays)}</span> 次 · 单日最高{" "}
                {peakDay ? (
                  <>
                    {formatDayLabel(peakDay.day)} · <span>{count(peakDay.uniqueContents)}</span>{" "}
                    个视频
                  </>
                ) : (
                  "—"
                )}
                {chartSeries.length > 0 && chartSeries.length < dailySeries.length
                  ? ` · 图表从 ${formatDayLabel(chartSeries[0].day)} 开始`
                  : ""}
              </p>

              <div className="mt-3">
                {chartSeries.length === 0 ? (
                  <div
                    className={`${TREND_CHART_HEIGHT} flex items-center justify-center rounded-xl
                      border border-dashed border-gray-200 text-sm text-gray-400
                      dark:border-neutral-800 dark:text-neutral-500`}
                  >
                    这个窗口里还没有观看记录
                  </div>
                ) : (
                  <>
                    {trendChart === "bar" ? <DailyViewChart points={chartSeries} /> : null}
                    {trendChart === "line" ? (
                      <DailyViewLineChart points={chartSeries} showPoints={viewWindowDays < 90} />
                    ) : null}
                    {trendChart === "heatmap" ? <DailyViewHeatmap points={chartSeries} /> : null}
                  </>
                )}
              </div>

              {/* 「最爱时段」不再单独占一张卡片：它就是这张分布图上的最高点，
                  并成一行显示（右对齐的小结），整块图才能占满整行、24 根柱子全部显示出来。 */}
              <div className="dashboard-hours">
                <div
                  className={`${HOUR_HEADER_HEIGHT} flex flex-wrap items-baseline
                    justify-between gap-2`}
                >
                  {/* 用不同视频数：按记录会被长视频带偏。
                      不再画"星期分布"——周几看得多对回顾没有指导意义，"几点看得多"才有。 */}
                  <p className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-neutral-200">
                    时段分布
                    <InfoTip label="时段分布口径">
                      按每个视频在所选窗口内第一次被看到的时间归入小时；同一视频多次观看只算一次，
                      直播与文章不计入。
                    </InfoTip>
                    <span className="ml-1 text-xs font-normal text-gray-400 dark:text-neutral-500">
                      近 {viewWindowDays} 天
                    </span>
                  </p>
                  <p className="hour-peak text-xs text-gray-500 dark:text-neutral-400">
                    最爱时段{" "}
                    <span className="font-semibold text-gray-900 dark:text-neutral-100">
                      {formatHourWindow(peakHour)}
                    </span>
                    {peakHour ? ` · ${count(peakHour.views)} 个视频` : " · 窗口内还没有记录"}
                  </p>
                </div>
                <HourSlotChart values={hourSlots} labels={hourAxisLabels} highlight={peakHour} />
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-gray-700 dark:text-neutral-200">
                      最近在看的 UP 主
                    </p>
                    <span className="ml-auto flex gap-1">
                      {AUTHOR_RECENT_OPTIONS.map((option) => (
                        <button
                          key={option.days}
                          type="button"
                          onClick={() => setAuthorRecentDays(option.days)}
                          className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${
                            authorRecentDays === option.days
                              ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
                              : "text-gray-400 hover:bg-gray-100 dark:text-neutral-500 dark:hover:bg-neutral-800"
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-1 text-[10px] text-gray-400 dark:border-neutral-800 dark:text-neutral-500">
                    <span className="min-w-0 flex-1">UP 主</span>
                    {AUTHOR_SORT_OPTIONS.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setAuthorSortBy(option.key)}
                        title={`点击按${option.label}排序`}
                        aria-pressed={authorSortBy === option.key}
                        className={`flex shrink-0 items-center justify-end gap-0.5 whitespace-nowrap text-right transition-colors ${
                          option.key === "watchSeconds" ? "w-[5.5rem]" : "w-11"
                        } ${
                          authorSortBy === option.key
                            ? "font-medium text-pink-600 dark:text-pink-400"
                            : "hover:text-gray-600 dark:hover:text-neutral-300"
                        }`}
                      >
                        {option.label}
                        <span
                          aria-hidden="true"
                          className={`w-2 text-[9px] leading-none ${
                            authorSortBy === option.key ? "opacity-100" : "opacity-0"
                          }`}
                        >
                          ↓
                        </span>
                      </button>
                    ))}
                  </div>
                  <ul className="mt-0.5">
                    {topAuthors.map((author) => (
                      <li
                        key={author.mid}
                        className="flex items-center gap-2 py-1 text-sm"
                        title={`UID ${author.mid} · 最近 ${authorRecentDays} 天观看约 ${formatReportDuration(author.recentWatchSeconds)} · ${author.recentVideos} 个视频 · 近一年共 ${author.uniqueContents} 个 · 完整播放 ${author.completedPlays} 次${
                          author.lastViewedAt
                            ? ` · 最近一次 ${formatDayLabel(toDayKey(author.lastViewedAt))}`
                            : ""
                        }`}
                      >
                        <a
                          href={`https://space.bilibili.com/${author.mid}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 truncate text-gray-700 hover:text-pink-600 dark:text-neutral-200 dark:hover:text-pink-400"
                          title={author.name}
                        >
                          {author.name}
                        </a>
                        <span className="w-[5.5rem] shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-gray-700 dark:text-neutral-200">
                          {formatReportDuration(author.recentWatchSeconds)}
                        </span>
                        <span className="w-11 shrink-0 text-right text-xs tabular-nums text-gray-400 dark:text-neutral-500">
                          {author.recentVideos}
                        </span>
                      </li>
                    ))}
                    {topAuthors.length === 0 ? (
                      <li className="py-1 text-sm text-gray-400 dark:text-neutral-500">
                        窗口内还没有记录
                      </li>
                    ) : null}
                  </ul>
                </div>

                <div className="flex flex-col">
                  <p className="text-sm font-medium text-gray-700 dark:text-neutral-200">
                    观看报告
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                    把这段时间的观看记录整理成一份可保存的回顾。
                  </p>

                  {availableReportKinds.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {availableReportKinds.map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => setReportKind(kind)}
                          aria-label={`生成${REPORT_KIND_LABEL[kind]}`}
                          className="group flex w-full items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2 text-left transition-colors hover:border-pink-300 hover:bg-pink-50/40 dark:border-neutral-700 dark:hover:border-pink-500/50 dark:hover:bg-pink-500/5"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-pink-500" />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-gray-700 dark:text-neutral-200">
                                {REPORT_KIND_LABEL[kind]}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-gray-400 dark:text-neutral-500">
                                {kind === "year" && !reportAvailability.available.year
                                  ? `自然年 · 目前只覆盖 ${reportAvailability.coverageDays} 天，可先预览`
                                  : REPORT_KIND_WINDOW_LABEL[kind]}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-pink-50 px-2.5 py-1 text-xs font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400">
                            生成
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-3 border-t border-gray-100 pt-3 dark:border-neutral-800">
                    {availableReportKinds.length === 0 ? (
                      <p className="mb-1.5 text-[11px] leading-relaxed text-gray-400 dark:text-neutral-500">
                        周报需满 {REQUIRED_COVERAGE_DAYS.week} 天、月报满{" "}
                        {REQUIRED_COVERAGE_DAYS.month} 天、年报满 {REQUIRED_COVERAGE_DAYS.year} 天。
                      </p>
                    ) : null}
                    <p className="text-[11px] leading-relaxed text-gray-400 dark:text-neutral-500">
                      报告包含：观看趋势、时段分布、UP 主 Top5、关注变动。
                    </p>
                    <p className="mt-1 text-[11px] text-gray-400 dark:text-neutral-500">
                      已记录 {reportAvailability.coverageDays} 天
                    </p>
                  </div>
                </div>
              </div>
            </Panel>

            {/* 两块"构成"面板并排等宽。
                「变动构成」已删除：它和下面的「每日变动趋势」是同一份数据的两种画法，
                而且窗口内往往只有一两种变动，剩下几段恒为 0，等于没信息。 */}
            <div className="grid gap-5 lg:grid-cols-2">
              {/* B. 关注构成 */}
              <Panel title="关注构成" hint={`共 ${followingStats.total} 位`}>
                {followingStats.total === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center dark:border-neutral-700">
                    <p className="text-sm text-gray-500 dark:text-neutral-400">
                      还没有关注列表数据。
                    </p>
                    <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                      同步一次后开始建立基线；这里会显示实时抓取的人数。
                    </p>
                    <button
                      type="button"
                      onClick={handleSync}
                      disabled={syncing}
                      className="mt-3 rounded-full bg-pink-500 px-3.5 py-1 text-xs font-medium text-white transition-colors hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {syncing ? "同步中…" : "立即同步关注列表"}
                    </button>
                    {syncing ? (
                      <p className="mt-2 text-xs tabular-nums text-gray-400 dark:text-neutral-500">
                        {progress
                          ? `已抓取 ${progress.fetchedCount}${progress.total ? ` / ${progress.total}` : ""} 位`
                          : "已抓取 0 位，正在连接…"}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <ProportionBar
                    segments={[
                      { label: "仍关注", value: followingStats.following, color: "#22c55e" },
                      { label: "已取关", value: followingStats.unfollowed, color: "#f59e0b" },
                      { label: "已注销", value: followingStats.gone, color: "#94a3b8" },
                    ]}
                  />
                )}
              </Panel>

              {/* B2. 互动记录构成（点赞 / 投币） */}
              <Panel
                title="互动记录构成"
                loading={archiveLoading}
                hint={`共 ${interactionStats.total} 条（${INTERACTION_TYPE_LABEL.like} ${interactionStats.like} / ${INTERACTION_TYPE_LABEL.coin} ${interactionStats.coin}）`}
              >
                {interactionStats.total === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-200 px-4 py-6 text-center dark:border-neutral-700">
                    <p className="text-sm text-gray-500 dark:text-neutral-400">
                      还没有点赞 / 投币记录。
                    </p>
                    <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                      同步一次后开始本地留存；这里会显示实时抓取条数。
                    </p>
                    <button
                      type="button"
                      onClick={handleSyncInteractions}
                      disabled={interactionSyncing}
                      className="mt-3 rounded-full bg-pink-500 px-3.5 py-1 text-xs font-medium text-white transition-colors hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {interactionSyncing ? "同步中…" : "立即同步互动记录"}
                    </button>
                    {interactionSyncing ? (
                      <p className="mt-2 text-xs tabular-nums text-gray-400 dark:text-neutral-500">
                        {interactionProgressText}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {/* 主体按**类型**拆：点赞与投币是两条独立记录，颜色分开才看得出各自的量。
                        状态不再单独画一条比例条——绝大多数时候它是"全绿"，一条 100% 的单色条
                        没信息量（这也是「变动构成」被删掉的原因），改成下面的圆点小结。 */}
                    <ProportionBar
                      segments={[
                        {
                          label: INTERACTION_TYPE_LABEL.like,
                          value: interactionStats.like,
                          color: "#ec4899",
                        },
                        {
                          label: INTERACTION_TYPE_LABEL.coin,
                          value: interactionStats.coin,
                          color: "#f59e0b",
                        },
                      ]}
                    />
                  </>
                )}
              </Panel>
            </div>

            {/* C. 每日变动趋势 */}
            <Panel
              title="每日变动趋势"
              loading={followingLoading}
              hint={windowEventCount > 0 ? `窗口内 ${windowEventCount} 条` : undefined}
            >
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {RANGES.map((range) => (
                  <button
                    key={range.days}
                    type="button"
                    onClick={() => setRangeDays(range.days)}
                    className={`rounded-full px-3 py-1 text-sm transition-colors ${
                      rangeDays === range.days
                        ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
                        : "text-gray-500 hover:bg-gray-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {range.label}
                  </button>
                ))}
                <span className="ml-auto flex flex-wrap gap-3">
                  {STACK_ORDER.map((key) => (
                    <span
                      key={key}
                      className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-neutral-400"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: CHANGE_TYPE_COLOR[STACK_TYPE[key]] }}
                      />
                      {CHANGE_TYPE_LABEL[STACK_TYPE[key]]}
                    </span>
                  ))}
                </span>
              </div>

              {events.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-200 py-10 text-center text-sm text-gray-400 dark:border-neutral-700 dark:text-neutral-500">
                  <p>还没有任何变动记录。</p>
                  <p className="mt-2">
                    {hasBaseline
                      ? `基线建立于 ${recordStartDay ?? "首次同步"}，趋势随每日同步累积。`
                      : "完成一次完整同步后开始建立基线，从第二次同步起产生变动记录。"}
                  </p>
                </div>
              ) : (
                <>
                  <DailyChangeChart points={series} />
                  {windowEventCount === 0 ? (
                    <p className="mt-2 text-center text-xs text-gray-400 dark:text-neutral-500">
                      所选时间窗口内没有变动
                    </p>
                  ) : null}
                  <p className="mt-2 text-xs text-gray-400 dark:text-neutral-500">
                    记录自 {recordStartDay ?? "首次同步"}。B 站不提供取关 / 改名的历史，
                    因此趋势只能从建立基线之后开始，无法回溯更早的变动。
                  </p>
                </>
              )}
            </Panel>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* 最近变动：面板只放最近几条预览，筛选与翻更多都在「查看更多」弹窗里 */}
              <Panel
                title="最近变动"
                loading={followingLoading}
                hint={events.length === 0 ? undefined : `共 ${events.length} 条`}
                action={
                  events.length === 0 ? undefined : (
                    <button
                      type="button"
                      onClick={() => setChangeListOpen(true)}
                      className="rounded-full border border-gray-200 px-2.5 py-0.5 text-xs text-gray-600 transition-colors hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
                    >
                      查看更多
                    </button>
                  )
                }
              >
                {events.length === 0 ? (
                  <p className="py-4 text-center text-sm text-gray-400 dark:text-neutral-500">
                    还没有变动记录
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {changePreviewEvents.map((event) => (
                      <li key={event.event_id}>
                        <button
                          type="button"
                          onClick={() => setActiveChangeEvent(event)}
                          title="查看这次变动的明细"
                          className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 dark:hover:bg-neutral-800/70"
                        >
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-xs text-white"
                            style={{ backgroundColor: CHANGE_TYPE_COLOR[event.type] }}
                          >
                            {CHANGE_TYPE_LABEL[event.type]}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-neutral-200">
                            {event.previous_name && event.type === "renamed"
                              ? `${event.previous_name} → ${event.name}`
                              : event.name || `UID ${event.mid}`}
                          </span>
                          <span className="shrink-0 text-xs text-gray-400 dark:text-neutral-500">
                            {formatRelativeDay(event.day)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              {/* F. 数据健康度 */}
              <Panel
                title="数据健康度"
                loading={followingLoading || archiveLoading || assetsLoading}
              >
                <dl className="space-y-2 text-sm">
                  {(
                    [
                      {
                        label: "关注列表基线",
                        value: hasBaseline ? "已建立" : "未建立",
                      },
                      {
                        label: "头像缓存（历史）",
                        value: `${avatarAssetCount} 张`,
                        tip: "旧版本保存的头像图片；现在头像只保存最后一次真实地址，不再下载图片字节。",
                      },
                      {
                        label: "封面归档",
                        value: favoriteCoverCoverage,
                        tip: `按收藏条目统计：${favoriteCoverStats.archived} / ${favoriteCoverStats.total} 条已有本地封面字节。assets 里另有 ${coverAssetCount} 张封面图片（含合集封面和历史旧图）。`,
                      },
                      ...(coverArchivePending > 0
                        ? [{ label: "待归档封面", value: `${coverArchivePending} 条` }]
                        : []),
                      { label: "图片合计", value: `${assetCount} 张` },
                    ] as Array<{ label: string; value: string; tip?: string }>
                  ).map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-3">
                      <dt className="flex items-center gap-1 text-gray-500 dark:text-neutral-400">
                        {row.label}
                        {row.tip ? (
                          <InfoTip label={`${row.label}说明`} align="right">
                            {row.tip}
                          </InfoTip>
                        ) : null}
                      </dt>
                      <dd className="whitespace-nowrap text-right tabular-nums text-gray-700 dark:text-neutral-200">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* 归档进度。任务每 20 条写一次进度、面板订阅存储变化，
                    所以这里的数字会实时跳动，不是静止的等待。 */}
                {runningArchiveTasks.length > 0 ? (
                  <div className="mt-3 space-y-2.5 border-t border-gray-100 pt-3 dark:border-neutral-800">
                    {runningArchiveTasks.map((task) => {
                      const percent =
                        task.total > 0
                          ? Math.min(100, Math.round((task.done / task.total) * 100))
                          : 0;
                      return (
                        <div key={task.label}>
                          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-neutral-400">
                            <span className="flex items-center gap-1.5">
                              <RefreshCw className="h-3 w-3 animate-spin" />
                              {task.label}归档中…
                            </span>
                            <span className="tabular-nums">
                              {task.done} / {task.total}（{percent}%）
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                            <div
                              className="h-full rounded-full bg-pink-500 transition-all duration-300"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-neutral-800">
                  <p className="text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                    图片字节只存本地，不参与备份。
                    <br />
                    内容被删或被替换封面后，归档的字节是唯一还能看到原图的办法。
                  </p>
                  <button
                    type="button"
                    onClick={handleArchive}
                    disabled={archiving}
                    className="shrink-0 rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600 transition-colors hover:border-pink-300 hover:text-pink-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-pink-400"
                  >
                    {archiving ? "归档中…" : "立即归档图片"}
                  </button>
                </div>
                {progress?.lastError ? (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
                    上次关注列表同步出错：{progress.lastError}
                  </p>
                ) : null}
              </Panel>
            </div>
          </div>
        )}
      </div>
      {activeReport ? (
        <HistoryReportModal
          report={activeReport}
          following={activeReportFollowing}
          onClose={() => setReportKind(null)}
        />
      ) : null}

      <FollowingChangeListModal
        open={changeListOpen}
        events={events}
        onClose={() => {
          setChangeListOpen(false);
          setActiveChangeEvent(null);
        }}
        onSelectEvent={(event) => setActiveChangeEvent(event)}
      />

      <FollowingChangeDetailModal
        open={activeChangeEvent !== null}
        event={activeChangeEvent}
        item={activeChangeEvent ? (followingByMid.get(activeChangeEvent.mid) ?? null) : null}
        onClose={() => setActiveChangeEvent(null)}
      />
    </div>
  );
};

export default Dashboard;
