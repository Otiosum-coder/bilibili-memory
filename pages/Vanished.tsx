import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownUp,
  CheckSquare,
  ChevronDown,
  ExternalLink,
  Inbox,
  Layers,
  LayoutGrid,
  List,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  deleteCollectionArchiveResources,
  deleteCollectionArchives,
  deleteVanishArchiveItems,
  deleteVanishedFavResources,
  getAllCollectionArchives,
  getAllFavFolders,
  getAllFavResources,
  getAllFollowing,
  getAllInteractions,
  getAllVanishArchive,
  getAllVanishedFavResources,
  getSubscribedCollectionResources,
  patchFollowingItems,
  restoreCollectionArchives,
  restoreVanishArchiveItems,
} from "../utils/db";
import { isInvalidatedResource } from "../utils/favVanishedDiff";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";
import { formatDate, formatDateTimeMinutes } from "../utils/format";
import {
  SEARCH_INPUT_FIELD_CLASS,
  SEARCH_INPUT_PILL_CLASS,
  SearchInput,
} from "../components/SearchInput";
import { FilterListItem } from "../components/FilterListItem";
import { SortMenu } from "../components/SortMenu";
import { NameTimeline, VanishedCard } from "../components/vanished/archiveCards";
import {
  REASONS,
  SOURCES,
  buildSnapshotRows,
  copyBvid,
  getArchiveDisplayTime,
} from "../components/vanished/archiveModel";
import {
  CollectionArchiveCard,
  VanishedFollowingRow,
  snapshotAsFollowing,
} from "../components/vanished/followingArchiveCards";
import { PLACEHOLDER_COVER_PATH } from "../utils/imageUrl";
import {
  VANISH_ARCHIVE_REASON_LABEL,
  VANISH_KIND_LABEL,
  VANISH_SOURCE_LABEL,
  buildVanishArchiveStats,
  collectLiveVanishArchive,
  enrichArchiveFromLive,
  mergeArchiveWithLegacy,
  mergeVanishArchive,
  normalizeArchiveReasons,
  queryVanishArchive,
  type VanishArchiveFilter,
} from "../utils/vanishArchive";
import type {
  CollectionArchive,
  FavoriteFolder,
  FollowingItem,
  SubscribedCollectionResource,
  VanishArchiveItem,
  VanishArchiveReason,
  VanishArchiveSource,
} from "../utils/types";

const VANISH_PAGE_SIZE = 48;

/**
 * 删除确认的强制等待秒数。
 *
 * 档案是内容消失后的唯一副本，误点一次就是永久损失。让"确认删除"按钮先冷却几秒，
 * 是为了打断"看到弹窗就条件反射点右边那个按钮"的动作——这几秒足够看清上面写的是什么。
 */
const DELETE_CONFIRM_WAIT_SECONDS = 5;

type SortKey = "pubtime_desc" | "pubtime_asc" | "vanished_desc" | "vanished_asc" | "title_asc";

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "pubtime_desc", label: "发布时间 新→旧" },
  { key: "pubtime_asc", label: "发布时间 旧→新" },
  { key: "vanished_desc", label: "最近消失" },
  { key: "vanished_asc", label: "最早消失" },
  { key: "title_asc", label: "标题 A→Z" },
];

/**
 * 没有筛选条件时，按当前来源解释"为什么这里没有记录"。
 *
 * 之前所有空结果都复用「没有匹配的记录 / 清除筛选」，但来源本身为空时
 * 用户并没有筛掉任何东西，看到这句话只会困惑。尤其「订阅合集」来源：
 * 合集本地备份已经移到订阅合集页，这里空是正常的，需要说清楚。
 */
const SOURCE_EMPTY_STATE: Record<VanishArchiveSource, { title: string; description: string }> = {
  favorites: {
    title: "还没有消失的收藏内容",
    description: "收藏的视频在 B 站失效、或从收藏夹里消失时，会先留档到这里。",
  },
  collections: {
    title: "还没有消失的合集内容",
    description: "整个合集从订阅目录消失、或合集里的视频被移除/失效时，会先留档到这里。",
  },
  following: {
    title: "还没有关注账号的消失记录",
    description: "关注账号注销，或被检测到改名时，会记录在这里。",
  },
  interactions: {
    title: "还没有消失的互动记录",
    description: "点赞或投币过的视频被删除时，会记录在这里。",
  },
};

const Vanished = () => {
  const [archive, setArchive] = useState<VanishArchiveItem[]>([]);
  const [collectionArchives, setCollectionArchives] = useState<CollectionArchive[]>([]);
  const [collectionDetail, setCollectionDetail] = useState<CollectionArchive | null>(null);
  const [collectionDetailResources, setCollectionDetailResources] = useState<
    SubscribedCollectionResource[]
  >([]);
  const [collectionDetailLoading, setCollectionDetailLoading] = useState(false);
  const [collectionDetailView, setCollectionDetailView] = useState<"grid" | "list">("grid");
  const [collectionDeleteTarget, setCollectionDeleteTarget] = useState<CollectionArchive | null>(
    null,
  );
  const [collectionDeleting, setCollectionDeleting] = useState(false);
  const [collectionUndo, setCollectionUndo] = useState<{
    item: CollectionArchive;
    remaining: number;
  } | null>(null);
  const pendingCollectionDeleteRef = useRef<CollectionArchive | null>(null);
  const collectionUndoTimerRef = useRef<number | null>(null);
  const collectionUndoIntervalRef = useRef<number | null>(null);
  const [following, setFollowing] = useState<FollowingItem[]>([]);
  const [folders, setFolders] = useState<FavoriteFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  // 「全部」视图会同时渲染关注卡片与视频卡片（两套排版），已移除；默认只看收藏夹。
  const [source, setSource] = useState<VanishArchiveSource>("favorites");
  const [reason, setReason] = useState<VanishArchiveReason | "all">("all");
  const [sort, setSort] = useState<SortKey>("pubtime_desc");
  /** 自定义排序下拉：原生 select 的菜单样式在不同浏览器里差异太大 */
  const initialSourcePickedRef = useRef(false);
  /** 档案快照里没有对应关注记录时，名字切换只在本地生效（key = 档案 id） */
  const [archiveNameOverrides, setArchiveNameOverrides] = useState<Record<string, number>>({});
  const [visibleCount, setVisibleCount] = useState(VANISH_PAGE_SIZE);
  const [managing, setManaging] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [detailItem, setDetailItem] = useState<VanishArchiveItem | null>(null);
  /** 删除二次确认。档案是内容消失后的唯一副本，误删不可恢复，必须挡一道 */
  const [deleteConfirm, setDeleteConfirm] = useState<VanishArchiveItem[] | null>(null);
  /** 确认按钮的冷却倒计时（秒）。归零前不允许点击 */
  const [deleteWait, setDeleteWait] = useState(0);

  // 打开确认框即开始冷却；每秒减 1，靠 deleteWait 自身驱动，避免计时器泄漏
  useEffect(() => {
    if (!deleteConfirm) {
      setDeleteWait(0);
      return;
    }
    setDeleteWait(DELETE_CONFIRM_WAIT_SECONDS);
  }, [deleteConfirm]);

  useEffect(() => {
    if (deleteWait <= 0) return;
    const timer = window.setTimeout(() => setDeleteWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [deleteWait]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [
        stored,
        legacy,
        followingList,
        favorites,
        interactions,
        folderList,
        collectionArchiveList,
      ] = await Promise.all([
        getAllVanishArchive(),
        getAllVanishedFavResources(),
        getAllFollowing(),
        getAllFavResources(),
        getAllInteractions(),
        getAllFavFolders(),
        getAllCollectionArchives(),
      ]);

      // 两层来源合并。第二层是"读时派生"：源记录里已经查不到、但还没写进档案的内容。
      // 没有它，用户本地明明有已失效收藏 / 已注销关注 / 稿件已删的互动，页面却是空的。
      const persisted = mergeArchiveWithLegacy(stored, legacy);
      const merged = normalizeArchiveReasons(
        enrichArchiveFromLive(
          mergeVanishArchive(
            persisted,
            collectLiveVanishArchive({
              favorites,
              collections: [],
              following: followingList,
              interactions,
              isInvalidated: isInvalidatedResource,
            }),
          ),
          favorites,
        ),
      );
      setArchive(merged);
      setCollectionArchives(
        collectionArchiveList.slice().sort((a, b) => b.archivedAt - a.archivedAt),
      );

      // 默认只看收藏夹；若收藏夹档案为空，自动切到第一个有内容的来源
      if (!initialSourcePickedRef.current) {
        initialSourcePickedRef.current = true;
        if (!merged.some((item) => item.source === "favorites")) {
          const first = SOURCES.find((value) =>
            value === "collections"
              ? collectionArchiveList.length > 0 ||
                merged.some((item) => item.source === "collections")
              : merged.some((item) => item.source === value),
          );
          if (first) setSource(first);
        }
      }
      setFollowing(followingList);
      setFolders(folderList);
    } catch (error) {
      console.error("读取消失档案失败:", error);
      toast.error("读取消失档案失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 「已移出合集」只是换了个合集，内容仍在，不该计入消失统计
  const stats = useMemo(
    () => buildVanishArchiveStats(archive.filter((item) => item.reason !== "collection_removed")),
    [archive],
  );
  const followingByMid = useMemo(
    () => new Map(following.map((item) => [item.mid, item])),
    [following],
  );

  /** 收藏夹 id → 名称：档案按「收藏夹 + 视频」存条目，同一条 BV 在多个夹子里会出现多条 */
  const folderIdFor = (item: VanishArchiveItem): number | null => {
    if (item.kind !== "favorite") return null;
    const snapshot = item.item as { folder_id?: unknown } | null | undefined;
    const rawFolderId = snapshot?.folder_id ?? item.sourceId.split(":")[0];
    const folderId = Number(rawFolderId);
    return Number.isFinite(folderId) && folderId > 0 ? folderId : null;
  };
  const folderLabelFor = (item: VanishArchiveItem): string | null => {
    const folderId = folderIdFor(item);
    if (!folderId) return null;
    const title = folders.find((folder) => folder.id === folderId)?.title;
    return title ? `收藏夹：${title}` : `收藏夹 ID ${folderId}`;
  };

  /**
   * 在曾用名浮层里点选名字，切换卡片显示名。
   * - 还有当前关注记录：写回 `formerNameDisplayIndex`（和关注列表页一致）；
   * - 只剩档案快照：只更新本页状态，不伪造关注记录。
   */
  const handleSelectArchiveFormerName = async (item: VanishArchiveItem, index: number) => {
    const mid = Number(item.sourceId);
    const live = followingByMid.get(mid);
    if (!live) {
      setArchiveNameOverrides((current) => ({ ...current, [item.id]: index }));
      return;
    }
    try {
      await patchFollowingItems([mid], { formerNameDisplayIndex: index });
      setFollowing((current) =>
        current.map((entry) =>
          entry.mid === mid ? { ...entry, formerNameDisplayIndex: index } : entry,
        ),
      );
    } catch (error) {
      console.error("切换显示名失败:", error);
      toast.error("切换显示名失败");
    }
  };

  const openCollectionArchive = async (item: CollectionArchive) => {
    setCollectionDetail(item);
    setCollectionDetailResources([]);
    setCollectionDetailLoading(true);
    try {
      const resources = await getSubscribedCollectionResources(item.id);
      setCollectionDetailResources(resources.slice().sort((a, b) => a.index - b.index));
    } catch (error) {
      console.error("读取合集档案内容失败:", error);
      toast.error("读取合集内容失败");
    } finally {
      setCollectionDetailLoading(false);
    }
  };

  const clearCollectionUndoTimers = () => {
    if (collectionUndoTimerRef.current !== null) {
      window.clearTimeout(collectionUndoTimerRef.current);
      collectionUndoTimerRef.current = null;
    }
    if (collectionUndoIntervalRef.current !== null) {
      window.clearInterval(collectionUndoIntervalRef.current);
      collectionUndoIntervalRef.current = null;
    }
  };

  const finalizeCollectionDeletion = async (item: CollectionArchive) => {
    try {
      await deleteCollectionArchiveResources(item.id);
    } catch (error) {
      console.error("清理合集档案内容失败:", error);
    }
  };

  const beginCollectionUndo = (item: CollectionArchive) => {
    clearCollectionUndoTimers();
    pendingCollectionDeleteRef.current = item;
    let remaining = 5;
    setCollectionUndo({ item, remaining });
    collectionUndoIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCollectionUndo((current) => (current ? { ...current, remaining } : current));
      }
    }, 1000);
    collectionUndoTimerRef.current = window.setTimeout(() => {
      clearCollectionUndoTimers();
      pendingCollectionDeleteRef.current = null;
      setCollectionUndo(null);
      void finalizeCollectionDeletion(item);
    }, 5000);
  };

  const handleDeleteCollectionArchive = async () => {
    const target = collectionDeleteTarget;
    if (!target || collectionDeleting) return;
    setCollectionDeleting(true);
    try {
      const previous = pendingCollectionDeleteRef.current;
      if (previous) {
        clearCollectionUndoTimers();
        pendingCollectionDeleteRef.current = null;
        await finalizeCollectionDeletion(previous);
      }
      await deleteCollectionArchives([target.id]);
      setCollectionArchives((current) => current.filter((item) => item.id !== target.id));
      setCollectionDeleteTarget(null);
      beginCollectionUndo(target);
    } catch (error) {
      console.error("删除合集档案失败:", error);
      toast.error("删除合集档案失败");
    } finally {
      setCollectionDeleting(false);
    }
  };

  const handleUndoCollectionDelete = async () => {
    const target = collectionUndo?.item;
    if (!target) return;
    clearCollectionUndoTimers();
    pendingCollectionDeleteRef.current = null;
    try {
      await restoreCollectionArchives([target.id]);
      setCollectionArchives((current) =>
        current.some((item) => item.id === target.id) ? current : [target, ...current],
      );
      setCollectionUndo(null);
      toast.success("已恢复合集档案");
    } catch (error) {
      console.error("撤销删除合集档案失败:", error);
      toast.error("撤销失败，请刷新后重试");
    }
  };

  useEffect(
    () => () => {
      if (collectionUndoTimerRef.current !== null) {
        window.clearTimeout(collectionUndoTimerRef.current);
      }
      if (collectionUndoIntervalRef.current !== null) {
        window.clearInterval(collectionUndoIntervalRef.current);
      }
      const pending = pendingCollectionDeleteRef.current;
      if (pending) {
        void deleteCollectionArchiveResources(pending.id);
      }
    },
    [],
  );

  const filtered = useMemo(() => {
    const filter: VanishArchiveFilter = { keyword, source, reason };
    const result = queryVanishArchive(archive, filter);
    // 卡片显示的是"内容自身时间"（发布时间 → 收藏时间），排序就必须用它；
    // 之前默认按 vanishedAt 排，而批量归档的 vanishedAt 几乎相同，看起来就是乱序。
    const displayTimeOf = (item: VanishArchiveItem) => getArchiveDisplayTime(item)?.at ?? 0;
    const byDisplayTime = (a: VanishArchiveItem, b: VanishArchiveItem, asc: boolean) => {
      const ta = displayTimeOf(a);
      const tb = displayTimeOf(b);
      if (ta === 0 && tb === 0) return b.vanishedAt - a.vanishedAt;
      if (ta === 0) return 1;
      if (tb === 0) return -1;
      return asc ? ta - tb : tb - ta;
    };

    if (sort === "pubtime_desc") {
      return result.slice().sort((a, b) => byDisplayTime(a, b, false));
    }
    if (sort === "pubtime_asc") {
      return result.slice().sort((a, b) => byDisplayTime(a, b, true));
    }
    if (sort === "vanished_asc") {
      return result
        .slice()
        .sort((a, b) => a.vanishedAt - b.vanishedAt || byDisplayTime(a, b, false));
    }
    if (sort === "title_asc") {
      return result
        .slice()
        .sort((a, b) => (a.title || a.sourceId).localeCompare(b.title || b.sourceId, "zh-CN"));
    }
    return result.slice().sort((a, b) => b.vanishedAt - a.vanishedAt || byDisplayTime(a, b, false));
  }, [archive, keyword, reason, sort, source]);

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  /**
   * 合集级档案和视频档案是两个 store：
   * - 消失档案的「订阅合集」原先只有合集内被移除的视频；
   * - 合集壳（整个合集消失）在 `collectionArchives`，需要单独读、单独渲染。
   */
  const collectionArchiveVisible = useMemo(() => {
    // 合集级档案没有「UP 删除/其他原因」这类视频原因，原因筛选时不混进来。
    if (source !== "collections" || reason !== "all") return [];
    const needle = keyword.trim().toLowerCase();
    if (!needle) return collectionArchives;
    return collectionArchives.filter((item) => {
      const haystack = [item.title, item.upper?.name, String(item.id), item.intro]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [collectionArchives, keyword, reason, source]);

  const hasCollectionArchives = collectionArchives.length > 0;
  const visibleArchiveCount = collectionArchiveVisible.length;
  const sourceTotal =
    source === "collections" ? filtered.length + visibleArchiveCount : filtered.length;

  const hasActiveFilters = keyword.trim().length > 0 || reason !== "all";
  const sourceEmptyState = SOURCE_EMPTY_STATE[source];

  const resetPaging = () => setVisibleCount(VANISH_PAGE_SIZE);

  const toggleSelect = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  const handleExport = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        total: filtered.length,
        items: filtered,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `vanish-archive-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`已导出 ${filtered.length} 条`);
    } catch (error) {
      console.error("导出消失档案失败:", error);
      toast.error("导出失败");
    }
  };

  /**
   * 恢复到原来的 store（收藏夹 / 订阅合集 / 关注列表 / 互动记录）。
   *
   * 这是这个功能存在的根本目的：清空浏览器数据后，光有档案看不了，
   * 得能把它写回功能页面才算真的"备份住了"。档案条目本身不删除。
   */
  const restoreItems = useCallback(
    async (targets: VanishArchiveItem[]) => {
      if (targets.length === 0) return;
      const result = await restoreVanishArchiveItems(targets);
      if (result.restored === 0) {
        toast.error("这些档案没有可用的快照，无法恢复");
        return;
      }
      toast.success(
        `已恢复 ${result.restored} 条到原页面${
          result.skipped > 0 ? `；${result.skipped} 条没有快照，已跳过` : ""
        }`,
      );
      await load();
    },
    [load],
  );

  const handleRestoreSelected = async () => {
    if (selected.length === 0) return;
    setIsRestoring(true);
    try {
      await restoreItems(archive.filter((item) => selected.includes(item.id)));
      setSelected([]);
      setManaging(false);
    } catch (error) {
      console.error("恢复档案失败:", error);
      toast.error("恢复失败");
    } finally {
      setIsRestoring(false);
    }
  };

  /**
   * 删除选中的档案。只删**持久化**的那部分；
   * 读时派生的条目删不掉——源记录一旦恢复（比如稿件重新可见）它们会自己消失。
   *
   * 调用前必须先经过 `deleteConfirm` 二次确认。
   */
  const handleDeleteSelected = async (targets: VanishArchiveItem[]) => {
    if (targets.length === 0) return;
    setIsDeleting(true);
    try {
      const ids = targets.map((item) => item.id);
      await deleteVanishArchiveItems(ids);
      // 旧收藏档案用复合主键，单独按 `${folder_id}:${id}` 反解删除
      const legacyKeys = ids
        .filter((id) => id.startsWith("favorite:"))
        .map((id) => {
          const parts = id.slice("favorite:".length).split(":");
          return [Number(parts[0]), Number(parts[1])] as [number, number];
        })
        .filter(
          ([folderId, resourceId]) => Number.isFinite(folderId) && Number.isFinite(resourceId),
        );
      if (legacyKeys.length > 0) await deleteVanishedFavResources(legacyKeys);

      toast.success(`已删除 ${ids.length} 条档案`);
      setSelected([]);
      setManaging(false);
      setDeleteConfirm(null);
      await load();
    } catch (error) {
      console.error("删除档案失败:", error);
      toast.error("删除失败");
    } finally {
      setIsDeleting(false);
    }
  };

  const hasFilter = reason !== "all" || keyword.trim() !== "";
  const clearFilters = () => {
    setKeyword("");
    setReason("all");
    resetPaging();
  };

  const allVisibleSelected =
    visible.length > 0 && visible.every((item) => selected.includes(item.id));
  // 关注类**始终**走行式布局（与关注列表页一致），不管当前筛选是什么。
  // 之前只在"来源=关注列表"时走行式，混合视图下同一类记录会突然换成网格卡片，
  // 那是两套逻辑——用户明确反对这种做法。
  const followingVisible = visible.filter((item) => item.kind === "following");
  const mediaVisible = visible.filter((item) => item.kind !== "following");
  const detailFollowing =
    detailItem && detailItem.kind === "following"
      ? (followingByMid.get(Number(detailItem.sourceId)) ??
        snapshotAsFollowing(detailItem) ??
        undefined)
      : undefined;
  const detailRows = detailItem ? buildSnapshotRows(detailItem.item) : [];
  const detailFolderId = detailItem ? folderIdFor(detailItem) : null;
  const detailFolderLabel = detailItem ? folderLabelFor(detailItem) : null;

  return (
    <div className="ui-glass-scope flex h-screen">
      {/* 左侧筛选栏：本仓库的惯例位置，与其他页面一致 */}
      <aside className="ui-glass-rail flex w-64 shrink-0 flex-col border-r border-gray-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-neutral-800">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-gray-900 dark:text-neutral-100">
            <Trash2 className="h-5 w-5 shrink-0 text-pink-500" />
            <span className="truncate">消失档案</span>
          </h2>
          <button
            type="button"
            title="重新读取档案"
            aria-label="重新读取档案"
            onClick={() => void load()}
            className="shrink-0 rounded-md p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-pink-500 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-pink-400"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2">
          <p className="px-3 pb-1 pt-2 text-xs font-medium text-gray-400 dark:text-neutral-500">
            来源
          </p>
          {SOURCES.map((value) => (
            <FilterListItem
              key={value}
              active={source === value}
              onClick={() => {
                setSource(value);
                resetPaging();
              }}
              label={VANISH_SOURCE_LABEL[value]}
              count={
                stats.bySource[value] + (value === "collections" ? collectionArchives.length : 0)
              }
            />
          ))}

          {/* 原因只列出真实存在的，避免一屏的 0 */}
          {REASONS.some((value) => stats.byReason[value] > 0) ? (
            <>
              <p className="px-3 pb-1 pt-3 text-xs font-medium text-gray-400 dark:text-neutral-500">
                原因
              </p>
              <FilterListItem
                active={reason === "all"}
                onClick={() => {
                  setReason("all");
                  resetPaging();
                }}
                label="全部原因"
                count={stats.total}
              />
              {REASONS.map((value) => {
                const count = stats.byReason[value];
                if (count === 0) return null;
                return (
                  <FilterListItem
                    key={value}
                    active={reason === value}
                    onClick={() => {
                      setReason(value);
                      resetPaging();
                    }}
                    label={VANISH_ARCHIVE_REASON_LABEL[value]}
                    count={count}
                  />
                );
              })}
            </>
          ) : null}
        </nav>

        <div className="border-t border-gray-200 p-3 text-xs leading-relaxed text-gray-400 dark:border-neutral-800 dark:text-neutral-500">
          <p>找到内容消失时先存一份当时的完整快照，可随时恢复到原来的页面。</p>
          <p className="mt-1">条目只增不删，已默认纳入「数据备份」。</p>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1500px] px-6 py-5 lg:px-10">
          {/* 这个页面存在的理由必须写清楚：不写用户不知道它是干什么用的 */}
          <details className="group mb-5 rounded-xl border border-pink-100 bg-pink-50/60 text-xs leading-relaxed text-pink-700 dark:border-pink-500/20 dark:bg-pink-500/5 dark:text-pink-200">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <Inbox className="h-4 w-4 shrink-0" />
              <span className="font-medium">关于消失档案</span>
              <ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-1 border-t border-pink-200/60 px-4 py-3 dark:border-pink-500/20">
              <p className="font-medium">
                档案是内容消失后的唯一副本，图片字节只有「本地目录备份」才会一起保存。
              </p>
              <p className="text-pink-600/90 dark:text-pink-200/80">
                收藏、订阅合集、关注与互动四处的内容一旦在 B 站查不到，快照就会留在这里；
                点「恢复」可以把快照写回收藏夹 / 关注列表等原来的页面，档案条目本身保留。
              </p>
              <p className="text-pink-600/90 dark:text-pink-200/80">
                标「未证实」的条目只凭标题里的占位文案判定，B
                站没有给出明确的删除标记，稿件可能仍然可访问。
                标「改过曾用名」的关注**并没有消失**——它进档案是因为曾用名在 B
                站查不到，只有本地留了这一份。
              </p>
            </div>
          </details>

          <div className="ui-filter-bar mb-6 flex flex-col justify-between gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm md:flex-row md:items-center dark:border-neutral-800 dark:bg-neutral-900">
            <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-neutral-100">
              {VANISH_SOURCE_LABEL[source]}
              <span className="whitespace-nowrap rounded-full border border-gray-100 bg-gray-50 px-2 py-1 text-sm font-normal text-gray-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400">
                {sourceTotal} 条
              </span>
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <SearchInput
                className={`${SEARCH_INPUT_PILL_CLASS} w-72`}
                inputClassName={SEARCH_INPUT_FIELD_CLASS}
                value={keyword}
                onChange={(value) => {
                  setKeyword(value);
                  resetPaging();
                }}
                onClear={() => {
                  setKeyword("");
                  resetPaging();
                }}
                placeholder="搜索标题、UP 主、BV 号…"
                ariaLabel="搜索消失档案"
              />

              <SortMenu
                value={sort}
                options={SORTS.map((option) => ({ value: option.key, label: option.label }))}
                onChange={(value) => {
                  setSort(value);
                  resetPaging();
                }}
                ariaLabel="排序消失档案"
                leadingIcon={
                  <ArrowDownUp
                    className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500"
                    aria-hidden="true"
                  />
                }
                showCheck
              />

              {stats.total > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setManaging((value) => !value);
                    setSelected([]);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    managing
                      ? "border-pink-300 bg-pink-50 text-pink-600 dark:border-pink-500/40 dark:bg-pink-500/10 dark:text-pink-400"
                      : "border-gray-200 text-gray-600 hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-300"
                  }`}
                >
                  {managing ? "退出管理" : "管理档案"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleExport}
                disabled={filtered.length === 0}
                className="rounded-full border border-gray-200 px-3 py-1.5 text-xs text-gray-600 transition-colors hover:border-pink-300 hover:text-pink-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
              >
                导出当前结果
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
              {Array.from({ length: 8 }).map((_, index) => (
                <div
                  key={index}
                  className="h-64 animate-pulse rounded-xl bg-gray-100 dark:bg-neutral-800/60"
                />
              ))}
            </div>
          ) : stats.total === 0 && !hasCollectionArchives ? (
            <div className="mx-auto max-w-xl py-20 text-center">
              <Inbox className="mx-auto h-10 w-10 text-gray-300 dark:text-neutral-600" />
              <p className="mt-4 text-sm font-medium text-gray-600 dark:text-neutral-300">
                还没有任何消失档案
              </p>
              <p className="mt-2 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                当收藏、订阅合集里的内容在 B 站查不到时，插件会在移除本地记录之前先留档到这里；
                关注账号注销、点赞过的稿件被删也一并收入。开启对应的自动同步后，它会自己攒起来。
              </p>
            </div>
          ) : sourceTotal === 0 ? (
            <div className="mx-auto max-w-xl py-20 text-center">
              <Inbox className="mx-auto h-10 w-10 text-gray-300 dark:text-neutral-600" />
              <p className="mt-4 text-sm font-medium text-gray-600 dark:text-neutral-300">
                {hasActiveFilters ? "没有匹配的记录" : sourceEmptyState.title}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                {hasActiveFilters
                  ? "当前关键词或筛选条件没有命中任何档案。"
                  : sourceEmptyState.description}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 rounded-full border border-gray-200 px-4 py-1.5 text-xs text-gray-600 transition-colors hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
                >
                  清除筛选
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {source === "collections" && collectionArchiveVisible.length > 0 ? (
                <div className="mb-5">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-neutral-200">
                    <Layers className="h-4 w-4 text-sky-500" />
                    合集档案（{collectionArchiveVisible.length}）
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
                    {collectionArchiveVisible.map((item) => (
                      <CollectionArchiveCard
                        key={item.id}
                        item={item}
                        onOpen={() => void openCollectionArchive(item)}
                        onDelete={() => setCollectionDeleteTarget(item)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 关注类用行式布局（与「关注列表」页一致），视频类用网格卡片 */}
              {followingVisible.length > 0 ? (
                // 与「关注列表」页同一个网格：多列、每列最小 320px。
                // 之前写成整宽单列，一条记录只占左边一小块、右边全空，很难看。
                <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] items-start gap-4">
                  {followingVisible.map((item) => (
                    <VanishedFollowingRow
                      key={item.id}
                      item={item}
                      managing={managing}
                      selected={selected.includes(item.id)}
                      selectedFormerNameIndex={archiveNameOverrides[item.id]}
                      onSelectFormerName={(index) =>
                        void handleSelectArchiveFormerName(item, index)
                      }
                      onToggleSelect={() => toggleSelect(item.id)}
                      onOpen={() => setDetailItem(item)}
                      following={followingByMid.get(Number(item.sourceId))}
                    />
                  ))}
                </div>
              ) : null}

              {mediaVisible.length > 0 ? (
                <div
                  className={`grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5 ${
                    followingVisible.length > 0 ? "mt-5" : ""
                  }`}
                >
                  {mediaVisible.map((item) => (
                    <VanishedCard
                      key={item.id}
                      item={item}
                      folderLabel={folderLabelFor(item)}
                      selected={selected.includes(item.id)}
                      managing={managing}
                      onToggleSelect={() => toggleSelect(item.id)}
                      onOpen={() => setDetailItem(item)}
                      onRestore={() => {
                        void restoreItems([item]).catch((error) => {
                          console.error("恢复失败:", error);
                          toast.error("恢复失败");
                        });
                      }}
                    />
                  ))}
                </div>
              ) : null}

              {filtered.length > 0 ? (
                filtered.length > visible.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((count) => count + VANISH_PAGE_SIZE)}
                    className="mx-auto mt-6 block rounded-full border border-gray-200 px-5 py-2 text-sm text-gray-600 transition-colors hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
                  >
                    加载更多（还有 {filtered.length - visible.length} 条）
                  </button>
                ) : (
                  <p className="mt-6 text-center text-xs text-gray-400 dark:text-neutral-500">
                    已显示全部 {filtered.length} 条
                  </p>
                )
              ) : null}
            </>
          )}
        </div>
      </main>

      {/* 管理模式的操作条吸附在底部，长列表里不用上下找按钮 */}
      {managing ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setSelected(allVisibleSelected ? [] : visible.map((item) => item.id))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              {allVisibleSelected ? (
                <CheckSquare className="h-4 w-4" />
              ) : (
                <Square className="h-4 w-4" />
              )}
              {allVisibleSelected ? "取消全选" : `全选本页（${visible.length}）`}
            </button>
            <p className="text-sm text-gray-600 dark:text-neutral-300">
              已选 <span className="font-semibold tabular-nums">{selected.length}</span> 条
            </p>
            <button
              type="button"
              onClick={() => void handleRestoreSelected()}
              disabled={selected.length === 0 || isRestoring || isDeleting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-pink-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              {isRestoring ? "恢复中…" : "恢复到原页面"}
            </button>
            <button
              type="button"
              onClick={() => setDeleteConfirm(archive.filter((item) => selected.includes(item.id)))}
              disabled={selected.length === 0 || isDeleting || isRestoring}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              {isDeleting ? "删除中…" : "删除所选"}
            </button>
          </div>
        </div>
      ) : null}

      {/* 删除二次确认。档案是内容消失后的唯一副本，一次误点就是永久损失，
          所以这里必须挡一道，并明确告知"不可撤销"。 */}
      <ConfirmDialog
        open={deleteConfirm !== null}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => {
          if (deleteConfirm) void handleDeleteSelected(deleteConfirm);
        }}
        title={`确认删除这 ${deleteConfirm?.length ?? 0} 条档案？`}
        description="档案是内容消失后的唯一副本，删除后无法撤销、也无法从 B 站重新同步回来。如果只是想让它从列表里消失，可以先用「导出当前结果」留一份。"
        confirmLabel={
          deleteWait > 0 ? `请稍候 ${deleteWait} 秒…` : `确认删除 ${deleteConfirm?.length ?? 0} 条`
        }
        pendingLabel="删除中…"
        isPending={isDeleting}
        confirmDisabled={deleteWait > 0}
        labelledBy="vanished-delete-selected-title"
        describedBy="vanished-delete-selected-desc"
        zIndex={60}
      >
        <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-lg bg-gray-50 p-2 text-xs dark:bg-neutral-800/60">
          {deleteConfirm?.slice(0, 8).map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400">
                {VANISH_SOURCE_LABEL[item.source]}
              </span>
              <span className="min-w-0 truncate text-gray-700 dark:text-neutral-200">
                {item.title?.trim() || item.bvid || item.sourceId}
              </span>
            </li>
          ))}
          {(deleteConfirm?.length ?? 0) > 8 ? (
            <li className="pt-1 text-gray-400 dark:text-neutral-500">
              还有 {(deleteConfirm?.length ?? 0) - 8} 条…
            </li>
          ) : null}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
          提示：从收藏 / 关注 / 互动当前状态实时派生的条目删掉后会再次出现——
          只要源记录仍是"已失效"状态。这是预期行为。
        </p>
        {deleteWait > 0 ? (
          <p className="mt-2 text-xs text-gray-400 dark:text-neutral-500">
            「确认删除」按钮将在 {deleteWait} 秒后可点击。
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={collectionDeleteTarget !== null}
        onClose={() => setCollectionDeleteTarget(null)}
        onConfirm={() => void handleDeleteCollectionArchive()}
        title="删除合集本地备份？"
        description={
          <>
            「{collectionDeleteTarget?.title?.trim() || `合集 ${collectionDeleteTarget?.id ?? ""}`}
            」的本地备份会被删除，不会取消你在 B 站的订阅，也不会影响合集本身。
          </>
        }
        confirmLabel="确认删除"
        pendingLabel="删除中…"
        isPending={collectionDeleting}
        labelledBy="vanished-delete-collection-title"
        describedBy="vanished-delete-collection-desc"
        zIndex={70}
      >
        <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-neutral-400">
          删除后会保留 5 秒撤销机会；超时后本地保存的视频条目也会一起清理。
        </p>
      </ConfirmDialog>

      {collectionUndo ? (
        <div className="fixed bottom-6 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-gray-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-neutral-800">
          <span className="max-w-[16rem] truncate">
            已删除「{collectionUndo.item.title?.trim() || `合集 ${collectionUndo.item.id}`}
            」的本地备份
          </span>
          <span className="text-xs text-gray-300">{collectionUndo.remaining} 秒</span>
          <button
            type="button"
            onClick={() => void handleUndoCollectionDelete()}
            className="font-medium text-pink-300 underline underline-offset-2 transition-colors hover:text-pink-200"
          >
            撤销
          </button>
        </div>
      ) : null}

      <Modal
        open={collectionDetail !== null}
        onClose={() => setCollectionDetail(null)}
        labelledBy="vanished-collection-detail-title"
        hideCloseButton
        zIndex={55}
        size="5xl"
        panelClassName="relative flex max-h-[85vh] w-full flex-col rounded-2xl bg-white shadow-xl dark:bg-neutral-900"
      >
        {collectionDetail ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5 dark:border-neutral-800">
              <div className="flex min-w-0 items-start gap-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-neutral-800">
                  {collectionDetail.cover ? (
                    <img
                      src={collectionDetail.cover.replace(/^http:/, "https:")}
                      alt={collectionDetail.title || "合集封面"}
                      className="h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.src = PLACEHOLDER_COVER_PATH;
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-gray-300 dark:text-neutral-600">
                      <Layers className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h2
                    id="vanished-collection-detail-title"
                    className="line-clamp-2 text-lg font-bold text-gray-900 dark:text-neutral-100"
                  >
                    {collectionDetail.title?.trim() || `合集 ${collectionDetail.id}`}
                  </h2>
                  <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                    {collectionDetail.upper?.name || "未知 UP 主"} · 合集 ID {collectionDetail.id}
                  </p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                    {collectionDetail.reason === "collection_gone" ? "已离开订阅" : "合集已失效"} ·
                    归档于 {formatDate(collectionDetail.archivedAt)} · 本地保存{" "}
                    {collectionDetail.resourceCount || 0} 条
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="flex rounded-lg border border-gray-200 p-0.5 dark:border-neutral-700">
                  <button
                    type="button"
                    onClick={() => setCollectionDetailView("grid")}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                      collectionDetailView === "grid"
                        ? "bg-gray-100 text-gray-800 dark:bg-neutral-800 dark:text-neutral-100"
                        : "text-gray-400 hover:text-gray-600 dark:text-neutral-500 dark:hover:text-neutral-300"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    网格
                  </button>
                  <button
                    type="button"
                    onClick={() => setCollectionDetailView("list")}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                      collectionDetailView === "list"
                        ? "bg-gray-100 text-gray-800 dark:bg-neutral-800 dark:text-neutral-100"
                        : "text-gray-400 hover:text-gray-600 dark:text-neutral-500 dark:hover:text-neutral-300"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    列表
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCollectionDetail(null)}
                  className="shrink-0 rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 dark:hover:bg-neutral-800"
                  aria-label="关闭合集档案"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <h3 className="text-sm font-semibold text-gray-800 dark:text-neutral-200">
                本地保存的内容
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                这些是合集消失前保存下来的视频条目；只在本机展示，不会写回 B 站。
              </p>

              {collectionDetailLoading ? (
                <div className="py-10 text-center text-sm text-gray-400 dark:text-neutral-500">
                  正在读取…
                </div>
              ) : collectionDetailResources.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-400 dark:text-neutral-500">
                  本地没有保存到这个合集的内容。
                </div>
              ) : collectionDetailView === "grid" ? (
                <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
                  {collectionDetailResources.map((resource) => {
                    const card = (
                      <>
                        <div className="relative aspect-video overflow-hidden bg-gray-100 dark:bg-neutral-800">
                          <img
                            src={resource.cover || `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            onError={(e) => {
                              const img = e.currentTarget;
                              img.onerror = null;
                              img.src = `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`;
                            }}
                          />
                          {resource.invalidatedKind ? (
                            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                              已失效
                            </span>
                          ) : null}
                        </div>
                        <div className="p-2.5">
                          <p className="line-clamp-2 min-h-[2.5em] text-xs leading-5 text-gray-800 dark:text-neutral-200">
                            {resource.title?.trim() || "（无标题）"}
                          </p>
                          <p className="mt-1 line-clamp-1 text-[11px] text-gray-400 dark:text-neutral-500">
                            {resource.author_name || "未知 UP 主"} ·{" "}
                            {resource.pubdate ? formatDate(resource.pubdate * 1000) : "时间未知"}
                          </p>
                        </div>
                      </>
                    );
                    return resource.bvid ? (
                      <a
                        key={resource.id}
                        href={`https://www.bilibili.com/video/${resource.bvid}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group overflow-hidden rounded-lg border border-gray-100 bg-white transition-colors hover:border-pink-200 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-pink-900"
                      >
                        {card}
                      </a>
                    ) : (
                      <div
                        key={resource.id}
                        className="group overflow-hidden rounded-lg border border-gray-100 bg-white dark:border-neutral-800 dark:bg-neutral-900"
                      >
                        {card}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-3 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-100 dark:divide-neutral-800 dark:border-neutral-800">
                  {collectionDetailResources.map((resource) => (
                    <div key={resource.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-gray-800 dark:text-neutral-200">
                          {resource.title?.trim() || "（无标题）"}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-400 dark:text-neutral-500">
                          {resource.author_name || "未知 UP 主"} ·{" "}
                          {resource.pubdate ? formatDate(resource.pubdate * 1000) : "时间未知"}
                        </p>
                      </div>
                      {resource.bvid ? (
                        <a
                          href={`https://www.bilibili.com/video/${resource.bvid}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 font-mono text-xs text-pink-500 hover:underline"
                        >
                          {resource.bvid}
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  if (!collectionDetail) return;
                  setCollectionDeleteTarget(collectionDetail);
                  setCollectionDetail(null);
                }}
                className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                删除本地备份
              </button>
              <button
                type="button"
                onClick={() => setCollectionDetail(null)}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                关闭
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal
        open={detailItem !== null}
        onClose={() => setDetailItem(null)}
        labelledBy="vanished-detail-title"
        closeLabel="关闭详情"
        size="2xl"
        panelClassName="relative flex max-h-[85vh] w-full flex-col rounded-2xl bg-white shadow-xl dark:bg-neutral-900"
      >
        {detailItem ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5 pr-12 dark:border-neutral-800">
              <div className="min-w-0">
                <h2
                  id="vanished-detail-title"
                  className="line-clamp-2 text-lg font-bold text-gray-900 dark:text-neutral-100"
                >
                  {detailItem.title?.trim() || "（无标题）"}
                </h2>
                <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                  {VANISH_SOURCE_LABEL[detailItem.source]} · {VANISH_KIND_LABEL[detailItem.kind]} ·{" "}
                  {VANISH_ARCHIVE_REASON_LABEL[detailItem.reason]}
                  {detailItem.bvid ? ` · ${detailItem.bvid}` : ""}
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-neutral-400">判定消失时间</dt>
                  <dd className="tabular-nums text-gray-700 dark:text-neutral-200">
                    {formatDateTimeMinutes(detailItem.vanishedAt)}
                  </dd>
                </div>
                {detailFolderLabel ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-500 dark:text-neutral-400">所属收藏夹</dt>
                    <dd className="min-w-0 break-all text-right text-gray-700 dark:text-neutral-200">
                      {detailFolderId ? (
                        <Link
                          to={`/favorites?folder=${detailFolderId}`}
                          className="text-pink-600 underline-offset-2 hover:underline dark:text-pink-400"
                        >
                          {detailFolderLabel.replace(/^收藏夹：/, "")}
                        </Link>
                      ) : (
                        detailFolderLabel.replace(/^收藏夹：/, "")
                      )}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <dt className="text-gray-500 dark:text-neutral-400">最近一次核查</dt>
                  <dd className="text-right tabular-nums text-gray-700 dark:text-neutral-200">
                    {detailItem.probeAttemptedAt
                      ? formatDateTimeMinutes(detailItem.probeAttemptedAt)
                      : "从未记到"}
                    {detailItem.probeError ? (
                      <span className="ml-2 text-red-500">失败：{detailItem.probeError}</span>
                    ) : null}
                  </dd>
                </div>
                {detailItem.invalidationUnproven ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-500 dark:text-neutral-400">失效判定</dt>
                    <dd className="text-amber-600 dark:text-amber-400">
                      未经证实（仅凭标题占位文案）
                    </dd>
                  </div>
                ) : null}
              </dl>

              {detailFollowing ? <NameTimeline following={detailFollowing} /> : null}

              <section>
                <h3 className="text-sm font-semibold text-gray-800 dark:text-neutral-200">
                  存档内容
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                  消失那一刻记录下来的字段。这些就是「恢复」要写回原页面的内容。
                </p>

                {detailRows.length > 0 ? (
                  <dl className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-100 dark:divide-neutral-800 dark:border-neutral-800">
                    {detailRows.map((row, index) => (
                      <div
                        key={`${row.label}-${index}`}
                        className="flex items-start justify-between gap-4 px-3 py-2 text-xs"
                      >
                        <dt className="shrink-0 text-gray-500 dark:text-neutral-400">
                          {row.label}
                        </dt>
                        <dd
                          className="min-w-0 break-all text-right text-gray-700 dark:text-neutral-200"
                          title={row.value}
                        >
                          {row.href ? (
                            <Link
                              to={row.href}
                              className="text-pink-600 underline-offset-2 hover:underline dark:text-pink-400"
                            >
                              {row.value}
                            </Link>
                          ) : (
                            row.value
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                {/* 原始 JSON 保留但折叠起来：默认摊开会让用户淹没在 ogv/ugc 这类字段里 */}
                <details className="group mt-3">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-gray-400 transition-colors hover:text-pink-500 dark:text-neutral-500 dark:hover:text-pink-400">
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                    {detailRows.length > 0 ? "查看完整原始快照" : "查看原始快照"}
                  </summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600 dark:bg-neutral-800/60 dark:text-neutral-300">
                    {JSON.stringify(detailItem.item ?? null, null, 2)}
                  </pre>
                </details>
              </section>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4 dark:border-neutral-800">
              {/* 左下角按类型给最有用的动作：关注类是「访问空间」，视频类是「复制 BV 号」。
                  注销账号的空间是 404，那种情况退回复制 UID。 */}
              {detailItem.kind === "following" ? (
                (detailFollowing?.status ?? "gone") === "gone" ? (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(detailItem.sourceId);
                        toast.success(`已复制 UID ${detailItem.sourceId}`);
                      } catch (error) {
                        console.error("复制 UID 失败:", error);
                        toast.error("复制失败");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    复制 UID
                  </button>
                ) : (
                  <a
                    href={`https://space.bilibili.com/${detailItem.sourceId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 no-underline transition-colors hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    访问空间
                  </a>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => void copyBvid(detailItem)}
                  disabled={!detailItem.bvid}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  复制 BV 号
                </button>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  关闭
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const target = detailItem;
                    setIsRestoring(true);
                    try {
                      await restoreItems([target]);
                      setDetailItem(null);
                    } catch (error) {
                      console.error("恢复失败:", error);
                      toast.error("恢复失败");
                    } finally {
                      setIsRestoring(false);
                    }
                  }}
                  disabled={isRestoring || !detailItem.item}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-pink-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-pink-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  {isRestoring ? "恢复中…" : "恢复到原页面"}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
};

export default Vanished;
