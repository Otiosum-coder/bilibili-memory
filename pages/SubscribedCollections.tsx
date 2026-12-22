import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  deleteCollectionArchiveResources,
  deleteCollectionArchives,
  getAllCollectionArchives,
  getAllSubscribedCollectionResources,
  getAllVanishArchive,
  getSubscribedCollectionResources,
  getSubscribedCollections,
  restoreCollectionArchives,
} from "../utils/db";
import {
  CollectionArchive,
  SubscribedCollection,
  SubscribedCollectionResource,
} from "../utils/types";
import {
  Archive as ArchiveIcon,
  ChevronDownIcon,
  LibraryBig,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Pagination } from "../components/Pagination";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ScopedSearchBar, type SearchScope } from "../components/ScopedSearchBar";
import {
  SEARCH_INPUT_FIELD_CLASS,
  SEARCH_INPUT_PILL_CLASS,
  SearchInput,
} from "../components/SearchInput";
import { formatInteractionDuration } from "../utils/interactionQuery";
import { formatCount } from "../utils/format";

const CollectionGroup = ({
  title,
  count,
  children,
}: {
  title: string;
  count: string | number;
  children: React.ReactNode;
}) => (
  <details
    open
    className="group border-b border-gray-200/70 pb-1 last:border-0 dark:border-white/10"
  >
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-2 py-3 text-sm font-semibold text-gray-700 hover:bg-pink-50 dark:text-neutral-200 dark:hover:bg-white/5 [&::-webkit-details-marker]:hidden">
      <ChevronDownIcon
        className="h-4 w-4 -rotate-90 text-pink-500 group-open:rotate-0"
        aria-hidden="true"
      />
      {title}
      <span className="ml-auto text-xs font-medium tabular-nums text-gray-500 dark:text-neutral-400">
        {count}
      </span>
    </summary>
    {children}
  </details>
);

export const SubscribedCollections = () => {
  const count = formatCount;
  const [searchParams] = useSearchParams();
  const [collections, setCollections] = useState<SubscribedCollection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null);
  /** 从档案详情等位置跳转过来的合集只应用一次 */
  const requestedCollectionRef = useRef<number | null>(null);
  if (requestedCollectionRef.current === null) {
    const raw = Number(searchParams.get("collection"));
    if (Number.isSafeInteger(raw) && raw > 0) requestedCollectionRef.current = raw;
  }
  const [resources, setResources] = useState<SubscribedCollectionResource[]>([]);
  /** 合集本地总条数（在线 + 已消失但本地留档的），用于列表显示真实数量 */
  const [localCounts, setLocalCounts] = useState<Record<number, number>>({});
  const [isSyncingCollections, setIsSyncingCollections] = useState(false);
  const [isSyncingResources, setIsSyncingResources] = useState(false);
  const selectedCollectionIdRef = useRef(selectedCollectionId);
  selectedCollectionIdRef.current = selectedCollectionId;
  const resourceRequestIdRef = useRef(0);
  const resourceRefreshesRef = useRef(new Map<number, Promise<void>>());
  const [currentPage, setCurrentPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [scope, setScope] = useState<SearchScope>("current");
  const [allCollectionResources, setAllCollectionResources] = useState<
    SubscribedCollectionResource[]
  >([]);
  const [allCollectionResourcesLoading, setAllCollectionResourcesLoading] = useState(false);
  const [collectionArchives, setCollectionArchives] = useState<CollectionArchive[]>([]);
  const [archiveDetail, setArchiveDetail] = useState<CollectionArchive | null>(null);
  const [archiveResources, setArchiveResources] = useState<SubscribedCollectionResource[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveDeleteConfirm, setArchiveDeleteConfirm] = useState(false);
  const [archiveDeleting, setArchiveDeleting] = useState(false);
  const [archiveUndo, setArchiveUndo] = useState<{
    item: CollectionArchive;
    remaining: number;
  } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const hasRefreshedCollectionDirectoryRef = useRef(false);
  const pendingArchiveRef = useRef<CollectionArchive | null>(null);
  const archiveUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const archiveUndoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pageSize = 50;

  const clearArchiveUndoTimers = () => {
    if (archiveUndoTimerRef.current) {
      clearTimeout(archiveUndoTimerRef.current);
      archiveUndoTimerRef.current = null;
    }
    if (archiveUndoIntervalRef.current) {
      clearInterval(archiveUndoIntervalRef.current);
      archiveUndoIntervalRef.current = null;
    }
  };

  const loadArchives = async () => {
    const list = await getAllCollectionArchives();
    setCollectionArchives(list.sort((a, b) => b.archivedAt - a.archivedAt));
  };

  const openArchiveDetail = async (archive: CollectionArchive) => {
    setSelectedCollectionId(null);
    setScope("current");
    setArchiveDetail(archive);
    setArchiveResources([]);
    setArchiveDeleteConfirm(false);
    setCurrentPage(1);
    setKeyword("");
    contentRef.current?.scrollTo({ top: 0 });
    setArchiveLoading(true);
    try {
      const list = await getSubscribedCollectionResources(archive.id);
      setArchiveResources(list.sort((a, b) => a.index - b.index));
    } catch {
      setArchiveResources([]);
      toast.error("加载合集备份内容失败");
    } finally {
      setArchiveLoading(false);
    }
  };

  const finalizeArchiveDeletion = async () => {
    const pending = pendingArchiveRef.current;
    clearArchiveUndoTimers();
    pendingArchiveRef.current = null;
    setArchiveUndo(null);
    if (!pending) return;
    try {
      await deleteCollectionArchiveResources(pending.id);
    } catch (error) {
      console.warn("清理合集备份内容失败", error);
    }
  };

  const handleArchiveDelete = async () => {
    if (!archiveDetail || archiveDeleting) return;
    setArchiveDeleting(true);
    try {
      await deleteCollectionArchives([archiveDetail.id]);
      pendingArchiveRef.current = archiveDetail;
      setCollectionArchives((current) => current.filter((item) => item.id !== archiveDetail.id));
      setArchiveDeleteConfirm(false);
      setArchiveDetail(null);
      setArchiveResources([]);
      setArchiveUndo({ item: archiveDetail, remaining: 5 });
      clearArchiveUndoTimers();
      archiveUndoTimerRef.current = setTimeout(() => {
        void finalizeArchiveDeletion();
      }, 5000);
      archiveUndoIntervalRef.current = setInterval(() => {
        setArchiveUndo((current) => {
          if (!current) return null;
          if (current.remaining <= 1) return { ...current, remaining: 0 };
          return { ...current, remaining: current.remaining - 1 };
        });
      }, 1000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除合集备份失败");
    } finally {
      setArchiveDeleting(false);
    }
  };

  const handleArchiveUndo = async () => {
    if (!archiveUndo) return;
    const item = archiveUndo.item;
    clearArchiveUndoTimers();
    pendingArchiveRef.current = null;
    try {
      await restoreCollectionArchives([item.id]);
      setCollectionArchives((current) =>
        [item, ...current].sort((a, b) => b.archivedAt - a.archivedAt),
      );
      setArchiveUndo(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "撤销删除失败");
    }
  };

  useEffect(() => {
    return () => {
      const pending = pendingArchiveRef.current;
      clearArchiveUndoTimers();
      if (pending) void deleteCollectionArchiveResources(pending.id);
    };
  }, []);

  const formatArchiveDate = (value: number) =>
    new Date(value).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

  const selectedCollection = collections.find(
    (collection) => collection.id === selectedCollectionId,
  );

  const loadCollections = async () => {
    const list = await getSubscribedCollections();
    const sortedList = list.sort((a, b) => a.index - b.index);
    setCollections(sortedList);
    setSelectedCollectionId((currentId) => {
      const requestedId = requestedCollectionRef.current;
      if (requestedId) {
        // 活跃合集里没有时先保留请求，等合集档案加载后尝试打开本地备份。
        if (sortedList.some((collection) => collection.id === requestedId)) {
          requestedCollectionRef.current = null;
          return requestedId;
        }
      }
      if (currentId && sortedList.some((collection) => collection.id === currentId))
        return currentId;
      return sortedList[0]?.id ?? null;
    });
    await loadLocalCounts();
  };

  /** 统计每个合集的本地总条数：在线 + 已消失但本地留档的。 */
  const loadLocalCounts = async () => {
    try {
      const allResources = await getAllSubscribedCollectionResources();
      const liveIdsByColl = new Map<number, Set<string>>();
      const counts = new Map<number, number>();
      for (const resource of allResources) {
        const cid = Number(resource.collection_id);
        if (!Number.isFinite(cid)) continue;
        counts.set(cid, (counts.get(cid) ?? 0) + 1);
        if (!liveIdsByColl.has(cid)) liveIdsByColl.set(cid, new Set());
        liveIdsByColl.get(cid)!.add(String(resource.id));
      }
      const archive = await getAllVanishArchive();
      for (const entry of archive) {
        if (entry.kind !== "collection") continue;
        const cid = Number((entry.item as { collection_id?: unknown } | undefined)?.collection_id);
        if (!Number.isFinite(cid)) continue;
        if (liveIdsByColl.get(cid)?.has(String(entry.sourceId))) continue;
        counts.set(cid, (counts.get(cid) ?? 0) + 1);
      }
      setLocalCounts(Object.fromEntries(counts));
    } catch (error) {
      console.warn("统计合集本地条数失败:", error);
    }
  };

  const loadResources = async (collectionId: number) => {
    const requestId = (resourceRequestIdRef.current += 1);
    const isCurrent = () =>
      selectedCollectionIdRef.current === collectionId &&
      requestId === resourceRequestIdRef.current;
    const list = await getSubscribedCollectionResources(collectionId);
    if (!isCurrent()) return;
    // 把该合集里「已消失」的视频从消失档案合并回来一起显示，并打本地保留标记。
    // 消失档案是独立存储，合集页默认只读 subscribedCollectionResources；
    // 不合并的话已删稿件在合集页会「凭空少几条」。
    let vanishedItems: SubscribedCollectionResource[] = [];
    try {
      const archive = await getAllVanishArchive();
      const liveIds = new Set(list.map((item) => String(item.id)));
      vanishedItems = archive
        .filter((entry) => {
          if (entry.kind !== "collection") return false;
          const snapshot = entry.item as { collection_id?: unknown } | undefined;
          return (
            String(snapshot?.collection_id) === String(collectionId) &&
            !liveIds.has(String(entry.sourceId))
          );
        })
        .map((entry) => {
          const snapshot = (entry.item ?? {}) as Partial<SubscribedCollectionResource>;
          return {
            id: entry.sourceId,
            collection_id: collectionId,
            aid: entry.aid ?? snapshot.aid ?? 0,
            bvid: entry.bvid ?? snapshot.bvid ?? "",
            title: entry.title || snapshot.title || "已失效视频",
            cover: entry.cover || snapshot.cover || "",
            coverAssetId: entry.coverAssetId ?? snapshot.coverAssetId,
            duration: entry.duration ?? snapshot.duration ?? 0,
            author_name: entry.authorName ?? snapshot.author_name ?? "",
            author_mid: entry.authorMid ?? snapshot.author_mid ?? 0,
            pubdate: snapshot.pubdate ?? 0,
            // 用快照里原来的合集顺序，让它回到原位；缺失时才退到底部
            index:
              typeof snapshot.index === "number" && Number.isFinite(snapshot.index)
                ? snapshot.index
                : Number.MAX_SAFE_INTEGER,
            attr: snapshot.attr,
            invalidatedKind: snapshot.invalidatedKind,
            vanishedInArchive: true,
            // 区分「被移出合集（内容仍在）」与「稿件已删/不可见」
            vanishedReason: entry.reason,
          } as SubscribedCollectionResource & {
            vanishedInArchive: boolean;
            vanishedReason?: string;
          };
        });
    } catch (error) {
      console.warn("合并合集消失档案失败:", error);
    }
    if (!isCurrent()) return;
    setResources(
      ([...list, ...vanishedItems] as SubscribedCollectionResource[]).sort(
        (a, b) => a.index - b.index,
      ),
    );
  };

  const refreshCollections = async () => {
    setIsSyncingCollections(true);
    try {
      const response = await browser.runtime.sendMessage({ action: "syncSubscribedCollections" });
      if (!response?.success) throw new Error(response?.error || "同步订阅合集失败");
      await loadCollections();
      await loadArchives();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "同步订阅合集失败");
    } finally {
      setIsSyncingCollections(false);
    }
  };

  const refreshResources = (collection: SubscribedCollection): Promise<void> => {
    const isCurrent = () => selectedCollectionIdRef.current === collection.id;
    if (isCurrent()) setIsSyncingResources(true);

    // 快速切走再切回来时，复用同一合集仍在进行的同步。
    const pending = resourceRefreshesRef.current.get(collection.id);
    if (pending) return pending;

    const refresh = (async () => {
      try {
        // B 站已删除的合集只存在本地，刷新时不能再向 B 站请求内容。
        if (!collection.localRestore) {
          const response = await browser.runtime.sendMessage({
            action: "syncSubscribedCollectionResources",
            collectionId: collection.id,
            mid: collection.mid,
          });
          if (!response?.success) throw new Error(response?.error || "同步合集内容失败");
        }
        if (isCurrent()) await loadResources(collection.id);
      } catch (error) {
        if (isCurrent()) {
          toast.error(error instanceof Error ? error.message : "同步合集内容失败");
        }
      } finally {
        resourceRefreshesRef.current.delete(collection.id);
        if (isCurrent()) setIsSyncingResources(false);
      }
    })();
    resourceRefreshesRef.current.set(collection.id, refresh);
    return refresh;
  };

  useEffect(() => {
    if (hasRefreshedCollectionDirectoryRef.current) return;
    hasRefreshedCollectionDirectoryRef.current = true;

    const initializeCollections = async () => {
      // 与收藏夹保持一致：先展示本地缓存，再从网络刷新目录。
      await loadCollections().catch(() => toast.error("加载订阅合集缓存失败"));
      await loadArchives().catch(() => toast.error("加载合集备份失败"));
      await refreshCollections();
    };

    void initializeCollections();
  }, []);

  useEffect(() => {
    const requestedId = requestedCollectionRef.current;
    if (!requestedId) return;
    if (collections.some((collection) => collection.id === requestedId)) return;
    if (collectionArchives.length === 0) return;

    requestedCollectionRef.current = null;
    const archive = collectionArchives.find((item) => item.id === requestedId);
    if (archive) void openArchiveDetail(archive);
  }, [collections, collectionArchives]);

  useEffect(() => {
    selectedCollectionIdRef.current = selectedCollectionId;
    setResources([]);
    setIsSyncingResources(false);
    if (!selectedCollection) return;

    // 只有切换合集才清空搜索、归页；同步回读保留用户当前的检索位置。
    setCurrentPage(1);
    setKeyword("");
    setScope("current");
    void loadResources(selectedCollection.id).catch(() => {
      if (selectedCollectionIdRef.current === selectedCollection.id) {
        toast.error("加载合集内容缓存失败");
      }
    });
    if (!selectedCollection.localRestore) void refreshResources(selectedCollection);

    return () => {
      selectedCollectionIdRef.current = null;
      resourceRequestIdRef.current += 1;
    };
  }, [selectedCollectionId]);

  const displayResources = archiveDetail ? archiveResources : resources;
  const allScopeActive = !archiveDetail && scope === "all" && keyword.trim().length > 0;

  useEffect(() => {
    if (scope !== "all") return;
    let active = true;
    setAllCollectionResourcesLoading(true);
    getAllSubscribedCollectionResources()
      .then((list) => {
        if (!active) return;
        setAllCollectionResources(list.slice().sort((a, b) => a.index - b.index));
      })
      .catch((error) => {
        console.error("读取全部合集内容失败:", error);
        if (active) toast.error("读取全部合集内容失败");
      })
      .finally(() => {
        if (active) setAllCollectionResourcesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope]);

  const collectionTitleOf = (item: SubscribedCollectionResource): string =>
    collections.find((collection) => collection.id === item.collection_id)?.title ??
    collectionArchives.find((archive) => archive.id === item.collection_id)?.title ??
    `合集 ${item.collection_id}`;

  const filteredResources = useMemo(() => {
    const baseResources = allScopeActive ? allCollectionResources : displayResources;
    if (!keyword) return baseResources;
    const lowerKeyword = keyword.toLowerCase();

    return baseResources.filter(
      (item) =>
        item.title.toLowerCase().includes(lowerKeyword) ||
        item.author_name.toLowerCase().includes(lowerKeyword) ||
        item.bvid.toLowerCase().includes(lowerKeyword) ||
        String(item.aid).includes(lowerKeyword),
    );
  }, [allCollectionResources, allScopeActive, displayResources, keyword]);

  const resourcePageCount = Math.max(1, Math.ceil(filteredResources.length / pageSize));
  const visiblePage = Math.min(currentPage, resourcePageCount);
  useEffect(() => {
    // 同步可能减少匹配项；保留搜索和有效页，越界时落到最后一页。
    setCurrentPage((page) => Math.min(page, resourcePageCount));
  }, [resourcePageCount]);

  const startIndex = (visiblePage - 1) * pageSize;
  const currentResources = filteredResources.slice(startIndex, startIndex + pageSize);
  const active = collections.filter((collection) => !collection.localRestore);
  const restored = collections.filter((collection) => collection.localRestore);
  const selectedStyle = "bg-pink-50 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300";
  const collectionRow = (collection: SubscribedCollection) => (
    <button
      key={`collection-${collection.id}`}
      type="button"
      aria-current={selectedCollectionId === collection.id || undefined}
      onClick={() => {
        setArchiveDetail(null);
        setArchiveResources([]);
        setSelectedCollectionId(collection.id);
      }}
      className={`mb-1 w-full rounded-lg p-3 text-left transition-colors ${
        selectedCollectionId === collection.id
          ? selectedStyle
          : "hover:bg-gray-100 dark:hover:bg-neutral-800"
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-medium" title={collection.title}>
          {collection.title}
        </span>
        {collection.localRestore && (
          <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
            本地恢复
          </span>
        )}
      </div>
      <div className="mt-1 truncate text-xs text-gray-400 dark:text-neutral-500">
        {collection.upper?.name || "未知 UP 主"} ·{" "}
        {count(localCounts[collection.id] ?? collection.media_count)} 个视频
      </div>
    </button>
  );
  const archiveRows = collectionArchives.map((archive) => {
    const reason = archive.reason === "collection_gone" ? "已离开订阅" : "合集已失效";
    const title = archive.title || `合集 ${archive.id}`;
    return (
      <button
        key={`archive-${archive.id}`}
        type="button"
        aria-current={archiveDetail?.id === archive.id || undefined}
        onClick={() => void openArchiveDetail(archive)}
        className={`mb-1 w-full rounded-lg p-3 text-left transition-colors ${
          archiveDetail?.id === archive.id
            ? selectedStyle
            : "hover:bg-amber-50 dark:hover:bg-amber-500/10"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-gray-700 dark:text-neutral-300" title={title}>
            {title}
          </span>
          <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
            {reason}
          </span>
        </div>
        <div className="mt-1 truncate text-xs text-gray-400 dark:text-neutral-500">
          {archive.upper?.name || "未知 UP 主"} · {count(archive.resourceCount)} 条
        </div>
      </button>
    );
  });

  return (
    <div className="ui-glass-scope flex h-screen bg-gray-50 dark:bg-[#0a0a0a]">
      <aside className="ui-glass-rail w-64 bg-white dark:bg-neutral-900 border-r border-gray-200 dark:border-neutral-800 overflow-y-auto flex-shrink-0">
        <div className="p-4 border-b border-gray-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold flex items-center gap-2 min-w-0">
            <LibraryBig className="w-5 h-5 shrink-0" />
            <span className="truncate">订阅合集</span>
          </h2>
          <button
            type="button"
            title="同步订阅合集目录并补全内容"
            aria-label="同步订阅合集目录并补全内容"
            onClick={refreshCollections}
            disabled={isSyncingCollections}
            className="p-2 rounded-md text-gray-500 hover:bg-gray-100 hover:text-pink-500 disabled:opacity-50 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-pink-400 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncingCollections ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="p-2">
          {active.length > 0 && (
            <CollectionGroup title="正在订阅" count={count(active.length)}>
              {active.map(collectionRow)}
            </CollectionGroup>
          )}
          {restored.length + archiveRows.length > 0 && (
            <CollectionGroup title="本地备份" count={count(restored.length + archiveRows.length)}>
              {restored.map(collectionRow)}
              {archiveRows}
            </CollectionGroup>
          )}

          {!isSyncingCollections && collections.length === 0 && collectionArchives.length === 0 && (
            <div className="p-5 text-center text-sm text-gray-400 dark:text-neutral-500">
              暂无订阅合集
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto" ref={contentRef}>
        <div className="p-6">
          {selectedCollection ? (
            <section className="ui-filter-bar mb-6 flex flex-col md:flex-row justify-between md:items-center gap-4 bg-white dark:bg-neutral-900 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-neutral-800">
              <div className="min-w-0">
                <h1 className="text-xl font-bold flex items-center gap-2 min-w-0">
                  <span className="truncate">
                    {allScopeActive ? "全部合集" : selectedCollection.title}
                  </span>
                  {!allScopeActive && selectedCollection.localRestore && (
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
                      B站已删除 · 本地保留
                    </span>
                  )}
                  <span className="shrink-0 text-sm font-normal text-gray-500 dark:text-neutral-400 bg-gray-50 dark:bg-neutral-800 px-2 py-1 rounded-full border border-gray-100 dark:border-neutral-700">
                    {count(filteredResources.length)} 个视频
                  </span>
                </h1>
                {!allScopeActive && selectedCollection.localRestore && (
                  <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                    这个合集已从 B 站删除，下面显示的是本地保存的内容。
                  </p>
                )}
                {!allScopeActive && selectedCollection.intro && (
                  <p className="mt-2 text-sm text-gray-500 dark:text-neutral-400 line-clamp-1">
                    {selectedCollection.intro}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 w-full md:w-auto">
                <ScopedSearchBar
                  className="w-full min-w-0 md:w-[32rem]"
                  scope={scope}
                  onScopeChange={(value) => {
                    setScope(value);
                    setCurrentPage(1);
                  }}
                  keyword={keyword}
                  onKeywordChange={(value) => {
                    setKeyword(value);
                    setCurrentPage(1);
                  }}
                  onClear={() => {
                    setKeyword("");
                    setCurrentPage(1);
                  }}
                  placeholder="搜索标题、UP 主、BV 号…"
                  ariaLabel="搜索合集视频"
                />

                {isSyncingResources && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-gray-400 dark:text-neutral-500">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    同步中
                  </span>
                )}
              </div>
            </section>
          ) : archiveDetail ? (
            <section className="mb-6 flex flex-col md:flex-row justify-between md:items-center gap-4 bg-white dark:bg-neutral-900 p-4 rounded-xl shadow-sm border border-amber-100 dark:border-amber-500/20">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 dark:bg-neutral-800">
                  {archiveDetail.cover ? (
                    <img
                      src={archiveDetail.cover.replace("http:", "https:")}
                      alt={archiveDetail.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ArchiveIcon className="h-7 w-7 text-gray-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate text-xl font-bold">
                      {archiveDetail.title || `合集 ${archiveDetail.id}`}
                    </h1>
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
                      本地备份
                    </span>
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-neutral-800 dark:text-neutral-400">
                      {archiveDetail.reason === "collection_gone" ? "已离开订阅" : "合集已失效"}
                    </span>
                    <span className="shrink-0 rounded-full border border-gray-100 bg-gray-50 px-2 py-1 text-sm font-normal text-gray-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400">
                      {count(filteredResources.length)} 个视频
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
                    {archiveDetail.upper?.name || "未知 UP 主"} · 合集 ID {archiveDetail.id}
                  </p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                    归档于 {formatArchiveDate(archiveDetail.archivedAt)} · 本地保存{" "}
                    {archiveDetail.resourceCount || archiveResources.length} 条
                  </p>
                </div>
              </div>

              <div className="flex w-full items-center gap-3 md:w-auto">
                <SearchInput
                  className={`${SEARCH_INPUT_PILL_CLASS} min-w-0 w-full md:w-[24rem]`}
                  inputClassName={SEARCH_INPUT_FIELD_CLASS}
                  value={keyword}
                  onChange={(value) => {
                    setKeyword(value);
                    setCurrentPage(1);
                  }}
                  onClear={() => {
                    setKeyword("");
                    setCurrentPage(1);
                  }}
                  placeholder="搜索本地备份..."
                  ariaLabel="搜索本地备份"
                />
                <button
                  type="button"
                  onClick={() => setArchiveDeleteConfirm(true)}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-500 transition-colors hover:bg-red-50 dark:border-red-500/30 dark:hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                  删除备份
                </button>
              </div>
            </section>
          ) : (
            <div className="h-full min-h-[24rem] flex flex-col items-center justify-center text-gray-400 dark:text-neutral-500">
              <LibraryBig className="w-12 h-12 mb-4" />
              <p>
                {isSyncingCollections
                  ? "正在同步订阅合集..."
                  : collectionArchives.length > 0
                    ? "当前没有活跃的订阅合集，左侧「本地备份」仍保留。"
                    : "还没有订阅任何合集"}
              </p>
            </div>
          )}

          {archiveDetail && archiveLoading ? (
            <div className="py-10 text-center text-gray-500 dark:text-neutral-400">
              正在加载备份内容...
            </div>
          ) : allScopeActive && allCollectionResourcesLoading ? (
            <div className="py-10 text-center text-gray-500 dark:text-neutral-400">加载中...</div>
          ) : selectedCollection && isSyncingResources && resources.length === 0 ? (
            <div className="py-10 text-center text-gray-500 dark:text-neutral-400">
              正在同步合集内容...
            </div>
          ) : selectedCollection || archiveDetail ? (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6">
                {currentResources.map((item) => (
                  <a
                    key={item.id}
                    href={`https://www.bilibili.com/video/${item.bvid}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border border-gray-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col bg-white dark:bg-neutral-900 hover:shadow-md transition-shadow no-underline text-inherit"
                  >
                    <div className="relative w-full aspect-video bg-gray-100 dark:bg-neutral-800">
                      {item.cover ? (
                        <img
                          src={`${item.cover.replace("http:", "https:")}@760w_428h_1c.avif`}
                          alt={item.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400 dark:text-neutral-500">
                          <LibraryBig className="w-8 h-8" />
                        </div>
                      )}
                      {(() => {
                        const archiveMeta = item as typeof item & {
                          vanishedInArchive?: boolean;
                          vanishedReason?: string;
                        };
                        if (!archiveMeta.vanishedInArchive) return null;
                        // 被移到其他合集时内容仍然在，不能当成"已失效"吓人
                        const movedOut = archiveMeta.vanishedReason === "collection_removed";
                        return (
                          <span
                            className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-white ${
                              movedOut ? "bg-sky-600/90" : "bg-amber-600/90"
                            }`}
                          >
                            {movedOut ? "已移出合集 · 内容仍在" : "已失效 · 本地保留"}
                          </span>
                        );
                      })()}
                      {/* 时长压在封面右下角。它是"基本不变"的元数据，
                          比标题更能说明这是哪条内容——标题会被占位文案顶掉 */}
                      {formatInteractionDuration(item.duration) ? (
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-xs tabular-nums text-white">
                          {formatInteractionDuration(item.duration)}
                        </span>
                      ) : null}
                    </div>
                    <div className="p-3 flex-1 flex flex-col">
                      <h3
                        className="m-0 text-sm leading-[1.4] h-10 overflow-hidden line-clamp-2"
                        title={item.title}
                      >
                        {item.title}
                      </h3>
                      {allScopeActive ? (
                        <p
                          className="mt-1 truncate text-[11px] text-gray-400 dark:text-neutral-500"
                          title={collectionTitleOf(item)}
                        >
                          合集：{collectionTitleOf(item)}
                        </p>
                      ) : null}
                      <div className="flex justify-between items-center text-gray-500 dark:text-neutral-400 text-xs mt-2 gap-2">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            window.open(`https://space.bilibili.com/${item.author_mid}`, "_blank");
                          }}
                          className="hover:text-[#fb7299] transition-colors cursor-pointer truncate text-left"
                        >
                          {item.author_name}
                        </button>
                        <span className="shrink-0">
                          {item.pubdate ? new Date(item.pubdate * 1000).toLocaleDateString() : ""}
                        </span>
                      </div>
                    </div>
                  </a>
                ))}
              </div>

              {currentResources.length === 0 && (
                <div className="text-center py-16 text-gray-400 dark:text-neutral-500">
                  {archiveDetail
                    ? archiveResources.length === 0
                      ? "本地没有保存到这个合集的内容"
                      : "没有匹配的备份内容"
                    : keyword
                      ? "没有匹配的视频"
                      : "这个合集暂时没有可显示的视频"}
                </div>
              )}

              <div className="mt-8">
                <Pagination
                  currentPage={visiblePage}
                  totalItems={filteredResources.length}
                  pageSize={pageSize}
                  onPageChange={(page) => {
                    setCurrentPage(page);
                    contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </div>
            </>
          ) : null}
        </div>
      </main>

      <ConfirmDialog
        open={archiveDeleteConfirm && archiveDetail !== null}
        onClose={() => setArchiveDeleteConfirm(false)}
        onConfirm={() => void handleArchiveDelete()}
        title="删除这个合集备份？"
        description={
          archiveDetail ? (
            <>
              「{archiveDetail.title || `合集 ${archiveDetail.id}`}」的本地备份和已保存的{" "}
              {archiveDetail.resourceCount || archiveResources.length} 条内容会被清理。 不会取消 B
              站订阅，5 秒内可以撤销。
            </>
          ) : null
        }
        confirmLabel="确认删除"
        pendingLabel="删除中..."
        isPending={archiveDeleting}
        labelledBy="collections-archive-delete-title"
        describedBy="collections-archive-delete-desc"
        zIndex={80}
        overlayClassName="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      />

      {archiveUndo ? (
        <div className="fixed bottom-6 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-4 rounded-xl bg-neutral-900 px-5 py-3 text-sm text-white shadow-2xl dark:bg-white dark:text-neutral-900">
          <span>已删除「{archiveUndo.item.title || `合集 ${archiveUndo.item.id}`}」的本地备份</span>
          <button
            type="button"
            onClick={() => void handleArchiveUndo()}
            className="flex items-center gap-1 font-medium text-amber-400 hover:text-amber-300 dark:text-amber-600 dark:hover:text-amber-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            撤销 {archiveUndo.remaining}s
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default SubscribedCollections;
