import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { HistoryItem } from "../components/HistoryItem";
import {
  formatPreviewCount,
  StylePreviewSwitch,
  type StylePreviewProps,
} from "../components/StylePreviewSwitch";
import { HistorySyncModal } from "../components/HistorySyncModal";
import { HistoryViewSettingsModal } from "../components/HistoryViewSettingsModal";
import type { HistoryViewSettings } from "../components/HistoryViewSettingsModal";
import { getHistory, getHistoryPage, getTotalHistoryCount } from "../utils/db";
import { HistoryDisplayMode, HistoryEvent, HistoryListItem } from "../utils/types";
import { useDebounce } from "use-debounce";
import {
  RefreshCwIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  Search,
  X,
  Filter,
  CloudDownload,
  Settings2,
  AlertCircle,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { HistoryCleanupModal } from "../components/HistoryCleanupModal";
import { Pagination } from "../components/Pagination";
import {
  GRID_COLUMNS,
  HISTORY_DISPLAY_MODE,
  HISTORY_LOAD_MODE,
  HISTORY_PAGE_SIZE,
  HISTORY_TOOLBAR_EXPANDED,
} from "../utils/constants";
import { DateRangePicker } from "../components/DateRangePicker";
import { getStorageValue, setStorageValue } from "../utils/storage";
import { toDayKey } from "../utils/historyStats";

const DEFAULT_PAGE_SIZE = 100;

const getHistoryItemKey = (item: HistoryListItem) =>
  "event_id" in item ? item.event_id : `${item.business}:${item.id}`;

const HistoryDay = ({ day }: { day: string }) => {
  const date = new Date(`${day}T00:00:00`);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const valid = !Number.isNaN(date.getTime());
  const label = valid
    ? date.toLocaleDateString("zh-CN", {
        year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
        month: "long",
        day: "numeric",
      })
    : "日期未知";
  const relative =
    day === toDayKey(today.getTime() / 1000)
      ? "今天"
      : day === toDayKey(yesterday.getTime() / 1000)
        ? "昨天"
        : valid && date.toLocaleDateString("zh-CN", { weekday: "short" });

  return (
    <h3 className="col-span-full flex items-center gap-2.5 text-base font-semibold">
      <time dateTime={valid ? day : undefined}>{label}</time>
      <span className="text-xs font-medium text-slate-600 dark:text-neutral-300">{relative}</span>
      <span className="h-px flex-1 bg-slate-900/10 dark:bg-white/15" />
    </h3>
  );
};

const HistoryCardSkeleton = () => (
  <div
    className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-neutral-800 dark:bg-neutral-900"
    aria-hidden="true"
  >
    <div className="aspect-video animate-pulse bg-gray-200 motion-reduce:animate-none dark:bg-neutral-800" />
    <div className="space-y-3 p-3.5">
      <div className="h-4 w-11/12 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-neutral-800" />
      <div className="h-4 w-7/12 animate-pulse rounded bg-gray-200 motion-reduce:animate-none dark:bg-neutral-800" />
      <div className="flex justify-between pt-1">
        <div className="h-3 w-20 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-neutral-800" />
        <div className="h-3 w-28 animate-pulse rounded bg-gray-100 motion-reduce:animate-none dark:bg-neutral-800" />
      </div>
    </div>
  </div>
);

export const History = (styleProps: StylePreviewProps) => {
  const { preview, formatNumbers } = styleProps;
  const [history, setHistory] = useState<HistoryListItem[]>([]);
  const [groupByDay, setGroupByDay] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword] = useDebounce(keyword, 500);

  // Date Range State
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [searchType, setSearchType] = useState<"all" | "title" | "up" | "bvid" | "avid">("all");
  const [isSearchKindDropdownOpen, setIsSearchKindDropdownOpen] = useState(false);
  const [selectedType, setSelectedType] = useState("all");
  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [totalHistoryCount, setTotalHistoryCount] = useState(0);
  const [gridColumns, setGridColumns] = useState<number | "auto">(4);
  const [displayMode, setDisplayMode] = useState<HistoryDisplayMode>("content");
  // null means the stored value is not loaded yet
  const [loadMode, setLoadMode] = useState<"pagination" | "scroll" | null>(null);
  const grouped = preview && groupByDay && loadMode === "scroll";
  const days = useMemo(
    () => (grouped ? history.map((item) => toDayKey(item.view_at)) : []),
    [grouped, history],
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isViewSettingsModalOpen, setIsViewSettingsModalOpen] = useState(false);
  const [isCleanupModalOpen, setIsCleanupModalOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [isToolbarExpanded, setIsToolbarExpanded] = useState(true);

  const loadMoreRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const isLoadingRef = useRef<boolean>(false);
  const historyRef = useRef<HistoryListItem[]>([]);
  const hasMoreRef = useRef(true);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    // 4 个键用一次批量读取拿回来。分成 5 个独立的 get 各自 await 的话，
    // 它们可能落在不同的提交里，就会出现"用中间态的默认值先查了一次"。
    void Promise.all([
      getStorageValue<number | "auto">(GRID_COLUMNS, 4),
      getStorageValue<number>(HISTORY_PAGE_SIZE, DEFAULT_PAGE_SIZE),
      getStorageValue<"pagination" | "scroll">(HISTORY_LOAD_MODE, "pagination"),
      getStorageValue<HistoryDisplayMode>(HISTORY_DISPLAY_MODE, "content"),
      getStorageValue<boolean>(HISTORY_TOOLBAR_EXPANDED, true),
    ]).then(([cols, size, mode, storedDisplayMode, toolbarExpanded]) => {
      setGridColumns(cols);
      setPageSize(size);
      setLoadMode(mode === "scroll" ? "scroll" : "pagination");
      setDisplayMode(storedDisplayMode === "visit" ? "visit" : "content");
      setIsToolbarExpanded(toolbarExpanded);
    });
  }, []);

  useEffect(() => {
    if (!isSearchKindDropdownOpen && !isTypeDropdownOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsSearchKindDropdownOpen(false);
      setIsTypeDropdownOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSearchKindDropdownOpen, isTypeDropdownOpen]);

  const typeOptions = [
    { value: "all", label: "全部分类" },
    { value: "archive", label: "视频" },
    { value: "live", label: "直播" },
    { value: "pgc", label: "番剧" },
    { value: "article", label: "专栏" },
    { value: "cheese", label: "课堂" },
  ];

  const loadHistory = async (isAppend: boolean = false) => {
    // 追加加载在上一笔请求返回前直接跳过（观察者会被内容变化再次触发）；
    // 重置型加载不能被丢弃，用 requestId 让"后来者优先"，过期的响应自己退出。
    if (isAppend && isLoadingRef.current) {
      return false;
    }
    const requestId = (requestIdRef.current += 1);

    try {
      setIsLoading(true);
      isLoadingRef.current = true;
      setLoadError("");

      let cursor = null;
      if (isAppend && historyRef.current.length > 0) {
        const lastItem = historyRef.current[historyRef.current.length - 1];
        cursor = {
          view_at: lastItem.view_at,
          event_id: "event_id" in lastItem ? lastItem.event_id : undefined,
          id: lastItem.id,
        };
      }

      const { items, hasMore } = await getHistory(
        cursor,
        100,
        debouncedKeyword,
        { start: startDate, end: endDate },
        selectedType,
        searchType,
        displayMode,
      );

      if (requestId !== requestIdRef.current) {
        return false;
      }

      if (isAppend) {
        setHistory((prev) => [...prev, ...items]);
      } else {
        setHistory(items);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      setHasMore(hasMore);
      hasMoreRef.current = hasMore;
      return true;
    } catch (error) {
      console.error("Failed to load history:", error);
      if (requestId === requestIdRef.current) {
        setLoadError("历史记录加载失败，请检查本地数据后重试。");
      }
      return false;
    } finally {
      // 只有最新一笔结束时才解除 loading：被取代的旧请求提前收尾会把转圈关掉
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
        isLoadingRef.current = false;
      }
    }
  };

  // 保持最新的 loadHistory 引用，避免 Observer 闭包陈旧
  const loadHistoryRef = useRef(loadHistory);
  loadHistoryRef.current = loadHistory;

  // offset-based page load for pagination mode
  const loadPage = async (page: number) => {
    // loadMode 读到之前不要加载：那时 pageSize 也还没读回来，
    // 否则会先用默认条数查一次、再用真实条数查一次。
    if (loadMode === null) {
      return false;
    }
    const requestId = (requestIdRef.current += 1);

    try {
      setIsLoading(true);
      isLoadingRef.current = true;
      setLoadError("");

      const { items, total } = await getHistoryPage(
        page,
        pageSize,
        debouncedKeyword,
        { start: startDate, end: endDate },
        selectedType,
        searchType,
        displayMode,
      );

      if (requestId !== requestIdRef.current) {
        return false;
      }

      setHistory(items);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setTotalFiltered(total);
      // 直接翻页、刷新也会更新页码；登记结果，避免随后 effect 再查同一页。
      previousLoadKeyRef.current = {
        page,
        filter: filterKey,
        loader: `${loadMode}|${pageSize}`,
      };
      setCurrentPage(page);
      return true;
    } catch (error) {
      console.error("Failed to load history:", error);
      if (requestId === requestIdRef.current) {
        setLoadError("历史记录加载失败，请检查本地数据后重试。");
      }
      return false;
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
        isLoadingRef.current = false;
      }
    }
  };

  /**
   * 重新加载。`page` 省略时用当前页码（翻页），显式传 1 表示"筛选变了要回到第一页"。
   *
   * **重置型加载永不丢弃**：用户的筛选/关键词一变，新请求就必须发出去，
   * 由 `requestIdRef` 让旧请求的响应自己作废。以前这里是 `if (isLoadingRef.current) return`，
   * 结果是"上一次查询很慢时，新筛选被静默吞掉"，列表停在中间那次结果上且不会自愈。
   */
  const requestLoad = (page?: number) => {
    if (loadMode === "pagination") {
      return loadPage(page ?? currentPage);
    }
    if (loadMode === "scroll") {
      // 下拉加载没有页码概念，重置列表时从头取
      return loadHistory(false);
    }
    return Promise.resolve(false);
  };

  const reload = () => requestLoad(1);

  /** 请求序号：每次发起加载都自增，只有最新一笔的响应允许落地（后来者优先） */
  const requestIdRef = useRef(0);

  /** 上一次"页码 + 筛选 + 加载方式"的快照，用来判断这次变化属于翻页还是筛选变更 */
  const previousLoadKeyRef = useRef<{ page: number; filter: string; loader: string } | null>(null);

  // 失效键：页码、筛选、加载方式与每页条数
  const filterKey = [
    debouncedKeyword,
    startDate,
    endDate,
    selectedType,
    searchType,
    displayMode,
  ].join("\u0000");

  /**
   * 页码与筛选变化的加载入口；已由翻页或刷新落地的相同键不重复查询。
   *
   * 键（页码 / 筛选 / 加载方式 / 每页条数）任一变化就加载一次：
   * - **只有页码单独变化**才是翻页，用新页码；
   * - 其余变化一律回到第 1 页——包括筛选项，以前它们不重置页码，
   *   于是"页 3 上搜一个词"会去查第 3 页，而分页器还高亮着第 3 页；
   * - 加载方式与每页条数变化时先把 `currentPage` 归 1，下一次提交再加载，
   *   确保用的是新的每页条数与加载方式；只改"每行列数"（不在这个键里）不会触发任何加载，
   *   页码也不会被无意义地归零。
   *
   * 挂载后第一次用 storage 里的最终值加载（`previous === null` 那一支），
   * 避免先用默认值查一次、再用真实设置查一次。
   */
  useEffect(() => {
    if (loadMode === null) return;

    const previous = previousLoadKeyRef.current;
    const current = { page: currentPage, filter: filterKey, loader: `${loadMode}|${pageSize}` };
    previousLoadKeyRef.current = current;

    // 首次：storage 刚读回来，直接用最终值加载一次
    if (previous === null) {
      void requestLoad(1);
      return;
    }

    if (
      previous.page === current.page &&
      previous.filter === current.filter &&
      previous.loader === current.loader
    ) {
      return;
    }

    const loaderChanged = previous.loader !== current.loader;
    if (loaderChanged && currentPage !== 1) {
      setCurrentPage(1);
      return;
    }

    const pageOnly = previous.page !== currentPage && previous.filter === current.filter;
    void requestLoad(pageOnly ? currentPage : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, filterKey, loadMode, pageSize]);

  useEffect(() => {
    void getTotalCount().catch((error) => {
      console.error("Failed to load history count:", error);
      setLoadError("历史记录数量读取失败，请刷新后重试。");
    });
  }, [displayMode]);

  const getTotalCount = async () => {
    const count = await getTotalHistoryCount(displayMode);
    setTotalHistoryCount(count);
    return count;
  };

  const handleRefresh = async () => {
    try {
      await Promise.all([getTotalCount(), reload()]);
    } catch (error) {
      console.error("Failed to refresh history:", error);
      setLoadError("历史记录刷新失败，请稍后重试。");
    }
  };

  const handleSyncSuccess = async () => {
    const [count, refreshed] = await Promise.all([getTotalCount(), reload()]);
    if (!refreshed) {
      throw new Error("历史记录列表刷新失败");
    }
    return count;
  };

  const handleViewSettingsSave = async (settings: HistoryViewSettings) => {
    await Promise.all([
      setStorageValue(HISTORY_LOAD_MODE, settings.loadMode),
      setStorageValue(GRID_COLUMNS, settings.gridColumns),
    ]);
    setLoadMode(settings.loadMode);
    setGridColumns(settings.gridColumns);
    // 换了加载方式就从头开始：下拉加载没有页码概念，分页模式也不该沿用切换前的页码。
    // **只在真的换了加载方式时才归 1**：只改"每行列数"时列表内容没变，
    // 把页码归 1 会让分页器显示第 1 页、网格却还是第 N 页的内容。
    if (settings.loadMode !== loadMode) setCurrentPage(1);
  };

  const handleDisplayModeChange = async (mode: HistoryDisplayMode) => {
    if (mode === displayMode) return;
    await setStorageValue(HISTORY_DISPLAY_MODE, mode);
    // displayMode 是加载键的一部分，加载 effect 会自己回到第 1 页重新取数，
    // 这里不预设页码（预设会与 effect 的加载撞成两次请求）。
    setHistory([]);
    historyRef.current = [];
    setDisplayMode(mode);
  };

  const handleHistoryDelete = (deletedItem: HistoryListItem) => {
    const deletedKey = getHistoryItemKey(deletedItem);

    // The database is already updated by HistoryItem. Remove only the deleted card here instead
    // of reloading the list, which would reset the current page and scroll position.
    setHistory((items) => items.filter((item) => getHistoryItemKey(item) !== deletedKey));
    setTotalHistoryCount((count) => Math.max(0, count - 1));
    setTotalFiltered((count) => Math.max(0, count - 1));
  };

  const handleToolbarToggle = () => {
    const nextExpanded = !isToolbarExpanded;
    setIsToolbarExpanded(nextExpanded);
    setIsSearchKindDropdownOpen(false);
    setIsTypeDropdownOpen(false);
    void setStorageValue(HISTORY_TOOLBAR_EXPANDED, nextExpanded).catch((error) => {
      console.error("Failed to save history toolbar state:", error);
    });
  };

  // Observer 只创建一次，通过 ref 访问最新状态
  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting && hasMoreRef.current && !isLoadingRef.current) {
          loadHistoryRef.current(true);
        }
      },
      {
        threshold: 0.1,
        rootMargin: "200px",
      },
    );

    // callback ref 在 useEffect 之前执行，此时 loadMoreRef.current 可能已有值
    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, []);

  // callback ref：loadMore div 挂载/卸载时自动 observe/unobserve
  const loadMoreCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (loadMoreRef.current && observerRef.current) {
      observerRef.current.unobserve(loadMoreRef.current);
    }
    loadMoreRef.current = node;
    if (node && observerRef.current) {
      observerRef.current.observe(node);
    }
  }, []);

  const getLoadMoreText = () => {
    if (history.length === 0) {
      return keyword.trim() ? "没有找到匹配的历史记录" : "暂无历史记录";
    }
    return isLoading ? "加载中..." : hasMore ? "向下滚动加载更多" : "没有更多了";
  };

  const hasActiveFilters =
    Boolean(keyword || startDate || endDate) || selectedType !== "all" || searchType !== "all";
  const isInitialLoading = loadMode === null || (isLoading && history.length === 0);

  return (
    <main className="ui-glass-scope min-h-screen bg-gray-50/70 pb-10 text-gray-900 dark:bg-[#0a0a0a] dark:text-neutral-100">
      <header
        data-tour="history-toolbar"
        className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/95 backdrop-blur-md dark:border-neutral-800 dark:bg-[#0a0a0a]/95"
      >
        <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-gray-950 dark:text-white sm:text-2xl">
                  历史记录
                </h1>
                <span className={`whitespace-nowrap text-sm tabular-nums text-gray-500 dark:text-neutral-400 ${formatNumbers ? "preview-counts" : ""}`}>
                  <span>{formatPreviewCount(totalHistoryCount, formatNumbers)}</span>{" "}
                  {displayMode === "visit" ? "次观看" : "个内容"}
                </span>
                <StylePreviewSwitch {...styleProps} />
                {preview && loadMode === "scroll" && (
                  <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-slate-600 dark:text-neutral-300">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-pink-600"
                      checked={groupByDay}
                      onChange={(event) => setGroupByDay(event.target.checked)}
                    />
                    按日期分组
                  </label>
                )}
              </div>
              <p className="mt-1 hidden text-sm text-gray-500 dark:text-neutral-400 sm:block">
                搜索、筛选并管理你的本地观看记录
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(true)}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-pink-500 px-3.5 text-sm font-medium text-white transition-colors hover:bg-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:bg-pink-500 dark:hover:bg-pink-400 dark:hover:text-neutral-950 dark:focus-visible:ring-offset-[#0a0a0a]"
              >
                <CloudDownload className="h-4 w-4" />
                <span className="hidden sm:inline">同步记录</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCleanupModalOpen(true)}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 dark:focus-visible:ring-offset-[#0a0a0a]"
                title="清理历史记录"
                aria-label="清理历史记录"
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">清理历史</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:border-pink-200 hover:bg-pink-50 hover:text-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/10 dark:hover:text-pink-400 dark:focus-visible:ring-offset-[#0a0a0a]"
                disabled={isLoading}
                title="刷新历史记录"
                aria-label="刷新历史记录"
              >
                <RefreshCwIcon
                  className={`h-4 w-4 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setIsViewSettingsModalOpen(true)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:border-pink-200 hover:bg-pink-50 hover:text-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/10 dark:hover:text-pink-400 dark:focus-visible:ring-offset-[#0a0a0a]"
                title="历史视图设置"
                aria-label="历史视图设置"
              >
                <Settings2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToolbarToggle}
                className={`relative inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0a0a0a] ${
                  isToolbarExpanded
                    ? "border-gray-200 bg-white text-gray-600 hover:border-pink-200 hover:bg-pink-50 hover:text-pink-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/10 dark:hover:text-pink-400"
                    : "border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-100 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-300 dark:hover:bg-pink-500/20"
                }`}
                title={isToolbarExpanded ? "收起搜索与筛选" : "展开搜索与筛选"}
                aria-label={isToolbarExpanded ? "收起搜索与筛选" : "展开搜索与筛选"}
                aria-expanded={isToolbarExpanded}
                aria-controls="history-toolbar-filters"
              >
                {isToolbarExpanded ? (
                  <ChevronUpIcon className="h-4 w-4" />
                ) : (
                  <ChevronDownIcon className="h-4 w-4" />
                )}
                {!isToolbarExpanded && hasActiveFilters && (
                  <span
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-pink-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>

          <div
            id="history-toolbar-filters"
            className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none ${
              isToolbarExpanded
                ? "mt-4 grid-rows-[1fr] opacity-100"
                : "mt-0 grid-rows-[0fr] opacity-0"
            }`}
            aria-hidden={!isToolbarExpanded}
            inert={!isToolbarExpanded}
          >
            <div
              className={`min-h-0 ${isToolbarExpanded ? "overflow-visible" : "overflow-hidden"}`}
            >
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                <div
                  className="group relative flex h-10 min-w-0 flex-1 items-center rounded-lg border border-gray-200 bg-gray-50 transition-colors focus-within:border-pink-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-pink-100 dark:border-neutral-700 dark:bg-neutral-900 dark:focus-within:border-pink-500 dark:focus-within:ring-pink-500/20"
                  role="search"
                >
                  <div className="relative h-full shrink-0">
                    <button
                      type="button"
                      className="flex h-full items-center gap-1.5 whitespace-nowrap border-r border-gray-200 px-3 text-sm font-medium text-gray-700 transition-colors hover:text-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-pink-400"
                      onClick={() => {
                        setIsSearchKindDropdownOpen(!isSearchKindDropdownOpen);
                        setIsTypeDropdownOpen(false);
                      }}
                      aria-expanded={isSearchKindDropdownOpen}
                      aria-haspopup="menu"
                    >
                      <span>
                        {searchType === "all" && "综合"}
                        {searchType === "title" && "标题"}
                        {searchType === "up" && "UP主"}
                        {searchType === "bvid" && "BV号"}
                        {searchType === "avid" && "AV号"}
                      </span>
                      <ChevronDownIcon className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500" />
                    </button>

                    {isSearchKindDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-10 cursor-default"
                          onClick={() => setIsSearchKindDropdownOpen(false)}
                        />
                        <div
                          className="absolute left-0 top-full z-20 mt-2 w-32 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.12)] dark:border-neutral-700 dark:bg-neutral-900"
                          role="menu"
                        >
                          {[
                            { value: "all", label: "综合搜索" },
                            { value: "title", label: "视频标题" },
                            { value: "up", label: "UP主" },
                            { value: "bvid", label: "视频BV号" },
                            { value: "avid", label: "视频AV号" },
                          ].map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              role="menuitemradio"
                              aria-checked={searchType === option.value}
                              className={`w-full px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500 ${
                                searchType === option.value
                                  ? "bg-pink-50 font-medium text-pink-700 dark:bg-pink-500/10 dark:text-pink-300"
                                  : "text-gray-700 hover:bg-gray-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                              }`}
                              onClick={() => {
                                setSearchType(
                                  option.value as "all" | "title" | "up" | "bvid" | "avid",
                                );
                                setIsSearchKindDropdownOpen(false);
                              }}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <Search className="ml-3 h-4 w-4 shrink-0 text-gray-400 dark:text-neutral-500" />
                  <input
                    type="search"
                    className="history-search-input h-full min-w-0 flex-1 border-none bg-transparent px-2.5 pr-10 text-sm text-gray-800 placeholder:text-gray-500 focus:outline-none focus:ring-0 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                    aria-label="搜索历史记录"
                    placeholder={
                      searchType === "bvid"
                        ? "输入 BV 号"
                        : searchType === "avid"
                          ? "输入 AV 号"
                          : searchType === "up"
                            ? "输入 UP 主名称或 UID"
                            : "搜索标题、UP 主或视频编号"
                    }
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                  />

                  {keyword && (
                    <button
                      type="button"
                      onClick={() => setKeyword("")}
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-500 transition-colors hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500 dark:text-neutral-400 dark:hover:text-neutral-100"
                      aria-label="清除搜索内容"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex h-10 shrink-0 items-center rounded-lg border border-gray-200 bg-gray-100 p-1 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                    role="group"
                    aria-label="历史记录显示方式"
                  >
                    {(
                      [
                        { value: "content", label: "按视频" },
                        { value: "visit", label: "按观看" },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => void handleDisplayModeChange(option.value)}
                        aria-pressed={displayMode === option.value}
                        className={`h-8 rounded-md px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 ${
                          displayMode === option.value
                            ? "bg-white font-medium text-pink-700 shadow-sm dark:bg-neutral-800 dark:text-pink-300"
                            : "text-gray-600 hover:text-gray-950 dark:text-neutral-400 dark:hover:text-white"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <button
                      type="button"
                      className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700 transition-colors hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/10 dark:hover:text-pink-300 dark:focus-visible:ring-offset-[#0a0a0a]"
                      onClick={() => {
                        setIsTypeDropdownOpen(!isTypeDropdownOpen);
                        setIsSearchKindDropdownOpen(false);
                      }}
                      aria-expanded={isTypeDropdownOpen}
                      aria-haspopup="menu"
                    >
                      <Filter className="h-4 w-4" />
                      <span>
                        {typeOptions.find((option) => option.value === selectedType)?.label}
                      </span>
                      <ChevronDownIcon className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500" />
                    </button>

                    {isTypeDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-10 cursor-default"
                          onClick={() => setIsTypeDropdownOpen(false)}
                        />
                        <div
                          className="absolute left-0 top-full z-20 mt-2 w-32 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.12)] dark:border-neutral-700 dark:bg-neutral-900"
                          role="menu"
                        >
                          {typeOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              role="menuitemradio"
                              aria-checked={selectedType === option.value}
                              className={`w-full px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-500 ${
                                selectedType === option.value
                                  ? "bg-pink-50 font-medium text-pink-700 dark:bg-pink-500/10 dark:text-pink-300"
                                  : "text-gray-700 hover:bg-gray-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                              }`}
                              onClick={() => {
                                setSelectedType(option.value);
                                setIsTypeDropdownOpen(false);
                              }}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <DateRangePicker
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(start, end) => {
                      setStartDate(start);
                      setEndDate(end);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {loadError && (
        <div className="mx-auto mt-5 flex max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
          <div
            className="flex w-full items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
            role="alert"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </span>
            <button
              type="button"
              onClick={() => void reload()}
              className="shrink-0 font-medium underline decoration-red-300 underline-offset-4 hover:text-red-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:hover:text-white"
            >
              重新加载
            </button>
          </div>
        </div>
      )}

      <section
        className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6"
        aria-labelledby="history-list-title"
      >
        <h2 id="history-list-title" className="sr-only">
          历史记录列表
        </h2>
        <div
          className="history-grid grid w-full gap-4 sm:gap-5"
          data-grid-columns={gridColumns}
          style={{
            gridTemplateColumns:
              gridColumns === "auto"
                ? "repeat(auto-fill, minmax(260px, 1fr))"
                : `repeat(${gridColumns}, minmax(0, 1fr))`,
          }}
          aria-busy={isInitialLoading}
        >
          {isInitialLoading && (
            <span className="sr-only" role="status">
              正在加载历史记录
            </span>
          )}
          {isInitialLoading
            ? Array.from({ length: 8 }, (_, index) => <HistoryCardSkeleton key={index} />)
            : history.map((item, index) => (
                <React.Fragment key={getHistoryItemKey(item)}>
                  {days[index] && days[index] !== days[index - 1] && (
                    <HistoryDay day={days[index]} />
                  )}
                  <HistoryItem
                    item={item}
                    displayMode={displayMode}
                    grouped={grouped}
                    preview={preview}
                    onDelete={() => handleHistoryDelete(item)}
                  />
                </React.Fragment>
              ))}

          {loadMode === "scroll" && history.length > 0 && (
            <div
              ref={loadMoreCallbackRef}
              className="col-span-full flex min-h-20 items-center justify-center gap-2 py-6 text-sm text-gray-500 dark:text-neutral-400"
              role="status"
            >
              {isLoading && (
                <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              )}
              {getLoadMoreText()}
            </div>
          )}
        </div>
      </section>

      {loadMode === "pagination" && history.length > 0 && (
        <Pagination
          currentPage={currentPage}
          totalItems={totalFiltered}
          pageSize={pageSize}
          onPageChange={loadPage}
          onPageSizeChange={(size) => {
            // 只改条数，页码归 1 交给加载 effect 统一处理（它会把这次变化
            // 判定为"加载方式变了"，先归 1 再用新条数加载）。
            setPageSize(size);
            void setStorageValue(HISTORY_PAGE_SIZE, size);
          }}
        />
      )}

      {history.length === 0 && !isInitialLoading && !loadError && (
        <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-400 dark:bg-neutral-900 dark:text-neutral-500">
            <Search className="h-5 w-5" />
          </div>
          <h2 className="mt-5 text-lg font-semibold text-gray-900 dark:text-neutral-100">
            {hasActiveFilters ? "没有找到匹配的记录" : "还没有历史记录"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-neutral-400">
            {hasActiveFilters
              ? "试试更换关键词、分类或日期范围。"
              : "可能是还没同步过，也可能 B 站端确实没有记录。点右上角同步一次；如果同步失败，页面会给出提示。"}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setKeyword("");
                setStartDate("");
                setEndDate("");
                setSelectedType("all");
                setSearchType("all");
              }}
              className="mt-5 inline-flex h-10 items-center rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-pink-500/40 dark:hover:bg-pink-500/10 dark:hover:text-pink-300 dark:focus-visible:ring-offset-[#0a0a0a]"
            >
              清除所有筛选
            </button>
          )}
          {!hasActiveFilters && (
            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-pink-500 px-4 text-sm font-medium text-white transition-colors hover:bg-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0a0a0a]"
            >
              <CloudDownload className="h-4 w-4" />
              同步历史记录
            </button>
          )}
        </div>
      )}

      <HistoryCleanupModal
        open={isCleanupModalOpen}
        onClose={() => setIsCleanupModalOpen(false)}
        onDeleted={() => {
          void handleRefresh();
        }}
      />

      <HistorySyncModal
        open={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onSyncSuccess={handleSyncSuccess}
        displayMode={displayMode}
      />

      <HistoryViewSettingsModal
        open={isViewSettingsModalOpen}
        loadMode={loadMode ?? "pagination"}
        gridColumns={gridColumns}
        onClose={() => setIsViewSettingsModalOpen(false)}
        onSave={handleViewSettingsSave}
      />
    </main>
  );
};
