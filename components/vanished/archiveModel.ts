import toast from "react-hot-toast";
import { formatInteractionDuration } from "../../utils/interactionQuery";
import { formatDateTimeMinutes } from "../../utils/format";
import type {
  CollectionArchive,
  VanishArchiveItem,
  VanishArchiveReason,
  VanishArchiveSource,
} from "../../utils/types";

export const SOURCES: VanishArchiveSource[] = [
  "favorites",
  "collections",
  "following",
  "interactions",
];

/** 原因筛选项顺序：先"内容真的没了"，再"只是不再属于你"，最后"人还在但改过名" */
export const REASONS: VanishArchiveReason[] = [
  "removed_by_uploader",
  "removed_by_other",
  "content_deleted",
  "content_hidden",
  "collection_removed",
  "unfavorited",
  "account_gone",
  "unfollowed",
  "renamed",
  "unknown",
];

/**
 * 原因角标配色。
 *
 * 每个原因一个语义色，而不是"内容类一个灰、其余一个蓝"——后者会让
 * 「UP 主删除」和「其他原因删除」在页面上完全分不出来，而这两件事性质不同。
 * 冷色＝内容消失，暖色＝归属变化或无从判定。
 */
export const REASON_BADGE_CLASS: Record<VanishArchiveReason, string> = {
  removed_by_uploader: "bg-rose-600/90 text-white",
  removed_by_other: "bg-orange-600/90 text-white",
  content_deleted: "bg-gray-800/90 text-white",
  content_hidden: "bg-slate-600/90 text-white",
  collection_removed: "bg-sky-600/90 text-white",
  unfavorited: "bg-teal-600/90 text-white",
  unfollowed: "bg-teal-600/90 text-white",
  unknown: "bg-amber-500/90 text-white",
  // 改过曾用名 ≠ 消失。用中性灰蓝，避免和"内容没了"的暖色混淆
  renamed: "bg-indigo-500/90 text-white",
  // 账号注销也是明确状态，用中性灰，与「原因不明」的琥珀色区分
  account_gone: "bg-gray-500/90 text-white",
};

/**
 * 内容**可能仍然可访问**的原因。
 *
 * 决定标题要不要给链接：档案里大部分条目已经查不到了，点开只会看到一个错误页，
 * 那种链接是纯噪音。只有这几类有理由仍然可访问——「已移出合集」探测证明稿件还在、
 * 「已取消收藏」是你自己取消的、以及标题占位但 B 站没给删除标记的。
 */
export const POSSIBLY_REACHABLE: ReadonlySet<VanishArchiveReason> = new Set([
  "collection_removed",
  "unfavorited",
]);

/**
 * 档案卡片上显示的“内容自身时间”。
 *
 * 卡片原来显示 `vanishedAt`（首次判定消失时间），但同一批归档的条目会全部相同，
 * 看起来就是“日期都一样、顺序乱了”。这里按来源取更贴近内容本身的时间：
 * - 收藏：优先 `fav_time`（收藏时间），缺失才退回 `pubtime`（发布时间）
 * - 互动：优先 `interactedAt`（互动时间），缺失才退回 `pubdate`（发布时间）
 * - 合集：只有 `pubdate`（发布时间）
 * 都没有才显示「时间未知」。
 * 归档时间仍保留在 tooltip / 详情里。
 */
export type ArchiveDisplayTimeLabel = "发布时间" | "收藏时间" | "互动时间";

export const getArchiveDisplayTime = (
  item: VanishArchiveItem,
): { at: number; label: ArchiveDisplayTimeLabel } | null => {
  const snapshot =
    item.item && typeof item.item === "object" && !Array.isArray(item.item)
      ? (item.item as Record<string, unknown>)
      : null;
  if (!snapshot) return null;

  const isFavorite = item.source === "favorites" || item.kind === "favorite";
  if (isFavorite) {
    const favTime = Number(snapshot.fav_time);
    if (Number.isFinite(favTime) && favTime > 0) {
      return { at: favTime * 1000, label: "收藏时间" };
    }
  }

  const isInteraction =
    item.source === "interactions" || item.kind === "like" || item.kind === "coin";
  if (isInteraction) {
    const interactedAt = Number(snapshot.interactedAt);
    if (Number.isFinite(interactedAt) && interactedAt > 0) {
      return { at: interactedAt, label: "互动时间" };
    }
  }

  const pubtime = Number(snapshot.pubtime ?? snapshot.pubdate);
  if (Number.isFinite(pubtime) && pubtime > 0) {
    return { at: pubtime * 1000, label: "发布时间" };
  }
  const favTime = Number(snapshot.fav_time);
  if (Number.isFinite(favTime) && favTime > 0) {
    return { at: favTime * 1000, label: "收藏时间" };
  }
  return null;
};

export type VanishArchiveSort =
  "pubtime_desc" | "pubtime_asc" | "vanished_desc" | "vanished_asc" | "title_asc";

/** 排序用的显示标题。默认与卡片显示一致：空标题不再拿隐藏的 sourceId 插进 A-Z 中间 */
export type VanishArchiveTitleOf = (item: VanishArchiveItem) => string;

const defaultArchiveTitleOf: VanishArchiveTitleOf = (item) =>
  item.title?.trim() ||
  (item.kind === "following" ? `UID ${item.sourceId}（名字未知）` : "（标题未知）");

const compareByDisplayTime = (
  a: VanishArchiveItem,
  b: VanishArchiveItem,
  ascending: boolean,
): number => {
  const ta = getArchiveDisplayTime(a)?.at ?? 0;
  const tb = getArchiveDisplayTime(b)?.at ?? 0;
  // 两边都没有内容时间（例如关注类档案）时退回归档时间，方向仍跟随用户选择，
  // 否则「发布时间 旧→新」在关注类列表里会看起来完全不起作用。
  if (ta === 0 && tb === 0) {
    return ascending ? a.vanishedAt - b.vanishedAt : b.vanishedAt - a.vanishedAt;
  }
  // 时间未知的条目永远沉底，不参与"最新/最旧"的竞争
  if (ta === 0) return 1;
  if (tb === 0) return -1;
  return ascending ? ta - tb : tb - ta;
};

/** 消失档案（视频/关注/互动条目）排序，不改动入参。标题排序可传入与卡片一致的显示名解析器 */
export const sortVanishArchiveItems = (
  items: VanishArchiveItem[],
  sort: VanishArchiveSort,
  titleOf: VanishArchiveTitleOf = defaultArchiveTitleOf,
): VanishArchiveItem[] => {
  const list = items.slice();
  switch (sort) {
    case "pubtime_desc":
      return list.sort((a, b) => compareByDisplayTime(a, b, false));
    case "pubtime_asc":
      return list.sort((a, b) => compareByDisplayTime(a, b, true));
    case "vanished_asc":
      return list.sort((a, b) => a.vanishedAt - b.vanishedAt || compareByDisplayTime(a, b, true));
    case "title_asc":
      return list.sort((a, b) => {
        const primary = titleOf(a).localeCompare(titleOf(b), "zh-CN");
        return primary !== 0 ? primary : a.sourceId.localeCompare(b.sourceId);
      });
    case "vanished_desc":
    default:
      return list.sort((a, b) => b.vanishedAt - a.vanishedAt || compareByDisplayTime(a, b, false));
  }
};

/**
 * 合集档案壳（整个合集消失）排序。
 *
 * 卡片上显示的是归档时间（`archivedAt`），所以所有时间排序都按它排；
 * 以前这块列表始终按归档时间倒序，切换排序菜单只影响下面的视频条目，看起来像排序失效。
 */
export const sortCollectionArchives = (
  items: CollectionArchive[],
  sort: VanishArchiveSort,
): CollectionArchive[] => {
  const list = items.slice();
  if (sort === "title_asc") {
    return list.sort((a, b) =>
      (a.title?.trim() || `合集 ${a.id}`).localeCompare(b.title?.trim() || `合集 ${b.id}`, "zh-CN"),
    );
  }
  const ascending = sort === "pubtime_asc" || sort === "vanished_asc";
  return list.sort((a, b) =>
    ascending ? a.archivedAt - b.archivedAt : b.archivedAt - a.archivedAt,
  );
};

/**
 * 快照字段的中文名。
 *
 * 详情默认只展示这张表里认识的字段——直接把整个对象 `JSON.stringify` 摊给用户，
 * 结果是一屏 `"ogv": null`、`"ugc": {...}`、`media_list_link: "bilibili://..."`，
 * 用户看完也不知道这条档案到底存了什么。原始 JSON 仍然保留，但收进可展开区。
 */
export const SNAPSHOT_FIELD_LABELS: Record<string, string> = {
  title: "标题",
  firstTitle: "首次记录的标题",
  bvid: "BV 号",
  bv_id: "BV 号",
  aid: "AV 号",
  id: "内容 ID",
  mid: "UID",
  uname: "昵称",
  name: "昵称",
  sign: "签名",
  author_name: "UP 主",
  authorName: "UP 主",
  author_mid: "UP 主 UID",
  authorMid: "UP 主 UID",
  duration: "时长",
  pubdate: "投稿时间",
  pubtime: "发布时间",
  fav_time: "收藏时间",
  interactedAt: "互动时间",
  firstSeenAt: "首次记录时间",
  lastSeenAt: "最近观测时间",
  lastSeenOnlineAt: "最后一次出现在列表",
  unlistedDetectedAt: "发现掉出列表",
  endedDetectedAt: "判定互动结束",
  collection_id: "合集 ID",
  folder_id: "收藏夹 ID",
  index: "在列表中的位置",
  collectionName: "合集名称",
  folderName: "收藏夹名称",
  attr: "失效标记",
  invalidatedKind: "失效类型",
  invalidatedAt: "首次观测到失效",
  recoverdAt: "恢复时间",
  recoveredAt: "恢复时间",
  recoverySource: "恢复来源",
  status: "关注状态",
  coins: "投币数",
  state: "互动状态",
  type: "互动类型",
  cover: "封面地址",
  coverAssetId: "封面归档 ID",
  face: "头像地址",
  avatarAssetId: "头像归档 ID",
  media_count: "收藏夹内数量",
};

/** 这些字段是内部实现细节，对用户没有意义，即使有值也不展示 */
export const SNAPSHOT_FIELD_HIDDEN = new Set([
  "ogv",
  "ugc",
  "season",
  "media_list_link",
  "cnt_info",
  "upper",
  "is_invalid",
  "goto",
  "ctime",
  "mtime",
  "pubtime_show",
  "fav_state",
  "media_id",
  "link",
  "jump_link",
]);

/** 看起来像时间戳的字段：值是秒或毫秒级整数时按日期渲染 */
export const TIME_FIELD_RE = /(_time|At|pubdate|pubtime)$/;

export const isTimestampField = (key: string): boolean =>
  TIME_FIELD_RE.test(key) || key === "pubdate";

export const formatSnapshotValue = (key: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "number") {
    // 时长单独格式化：原始秒数对用户没有意义
    if (key === "duration") return formatInteractionDuration(value);
    if (isTimestampField(key) && value > 1_000_000_000) {
      // 秒级时间戳需要先乘 1000；毫秒级已经够大，直接格式化
      const ms = value < 1_000_000_000_000 ? value * 1000 : value;
      return formatDateTimeMinutes(ms);
    }
    return String(value);
  }
  if (typeof value === "string") {
    if (isTimestampField(key) && /^\d{10,13}$/.test(value)) {
      const num = Number(value);
      const ms = num < 1_000_000_000_000 ? num * 1000 : num;
      return formatDateTimeMinutes(ms);
    }
    return value;
  }
  if (Array.isArray(value)) return `${value.length} 项`;
  return "";
};

/**
 * 把快照整理成"认识且非空"的字段列表。
 *
 * 返回空数组说明快照为空或全是未知字段——调用方据此退回原始 JSON 展示。
 */
export const buildSnapshotRows = (
  snapshot: unknown,
): Array<{ label: string; value: string; href?: string }> => {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return [];
  const record = snapshot as Record<string, unknown>;
  const rows: Array<{ label: string; value: string; href?: string }> = [];
  const folderId = Number(record.folder_id);
  const collectionId = Number(record.collection_id);
  for (const [key, raw] of Object.entries(record)) {
    // B站同一稿件会同时返回 bvid 和 bv_id，两个字段值相同；只展示一次。
    if (key === "bv_id" && record.bvid) continue;
    const label = SNAPSHOT_FIELD_LABELS[key];
    if (!label || SNAPSHOT_FIELD_HIDDEN.has(key)) continue;
    const value = formatSnapshotValue(key, raw);
    if (!value) continue;
    let href: string | undefined;
    if (
      (key === "folder_id" || key === "folderName") &&
      Number.isSafeInteger(folderId) &&
      folderId > 0
    ) {
      href = `/favorites?folder=${folderId}`;
    } else if (
      (key === "collection_id" || key === "collectionName") &&
      Number.isSafeInteger(collectionId) &&
      collectionId > 0
    ) {
      href = `/collections?collection=${collectionId}`;
    }
    rows.push({ label, value, href });
  }
  return rows;
};

export const copyBvid = async (item: VanishArchiveItem): Promise<void> => {
  if (!item.bvid) {
    toast.error("这条档案没有 BV 号");
    return;
  }
  try {
    await navigator.clipboard.writeText(item.bvid);
    toast.success(`已复制 ${item.bvid}`);
  } catch (error) {
    console.error("复制 BV 号失败:", error);
    toast.error("复制失败，请检查剪贴板权限");
  }
};
