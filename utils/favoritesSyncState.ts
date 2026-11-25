/**
 * 收藏夹数量一致性相关的纯逻辑。
 *
 * 背景：收藏夹目录里的 `media_count` 是 B站 线上真实数量（每次进页面会刷新），
 * 而本地 `favResources` 只是上次同步落库的快照。两者对不上有两种完全不同的原因：
 *   1. 线上新增了收藏（本地确实落后）——值得自动补一次增量；
 *   2. 线上有条目对列表接口隐藏（`media_count` 永远大于接口能返回的条数）——
 *      增量/全量都补不齐，应该如实告知，而不是反复催促用户同步。
 *
 * 这里只做判断，不碰 storage / IndexedDB / 网络，方便单测覆盖。
 */

export interface FavoriteFolderCountLike {
  id: number;
  media_count: number;
}

/** 收藏夹角标状态：不对齐时不显示 / 琥珀色"还能补" / 灰色"含隐藏条目" */
export type FavoriteMismatchBadge = "none" | "pending" | "hidden";

/**
 * 找出"本地条数比线上 media_count 少、且这次数量还没补过"的收藏夹。
 *
 * - `media_count > 0`：空收藏夹没有同步价值；
 * - `localCount < media_count`：本地已经对齐就不必再拉；
 * - `media_count > syncedMediaCount`：这个数量还没同步过。没有历史记录时按 0 处理，
 *   因此升级后第一次发现数量对不上会补一次；补完仍不足（隐藏条目）时后台记下当前
 *   media_count，同数量不会再重复触发，线上增长时才会再次补。
 */
export function findFoldersNeedingAutoSync(
  folders: FavoriteFolderCountLike[],
  localCounts: Record<number, number>,
  syncedMediaCounts: Record<string, number>,
): number[] {
  const result: number[] = [];
  for (const folder of folders) {
    if (!Number.isSafeInteger(folder.id) || folder.id <= 0) continue;
    if (!Number.isFinite(folder.media_count) || folder.media_count <= 0) continue;
    const localCount = localCounts[folder.id] ?? 0;
    if (localCount >= folder.media_count) continue;
    const synced = syncedMediaCounts[String(folder.id)] ?? 0;
    if (folder.media_count <= synced) continue;
    result.push(folder.id);
  }
  return result;
}

/**
 * 增量同步结束后，判断哪些收藏夹还需要自动补一次全量。
 *
 * 条件：本地条数仍少于触发时的 media_count，且这个 media_count 还没有自动全量过。
 * 后者保证隐藏条目的收藏夹不会每次打开都重跑全量。
 */
export interface FavoriteFolderTargetLike {
  id: number;
  /** 触发自动同步时的线上 media_count */
  mediaCount: number;
}

export function findTargetsNeedingFullSync(
  targets: FavoriteFolderTargetLike[],
  localCounts: Record<number, number>,
  fullAttemptedCounts: Record<string, number>,
): number[] {
  const result: number[] = [];
  for (const target of targets) {
    const localCount = localCounts[target.id] ?? 0;
    if (localCount >= target.mediaCount) continue;
    if ((fullAttemptedCounts[String(target.id)] ?? 0) === target.mediaCount) continue;
    result.push(target.id);
  }
  return result;
}

/** 全局冷却：距离上次静默同步不足 `cooldownMs` 就不再触发 */
export function shouldAttemptAutoSync(options: {
  now: number;
  lastAttemptAt?: number | null;
  cooldownMs: number;
}): boolean {
  const { now, lastAttemptAt, cooldownMs } = options;
  if (!lastAttemptAt || !Number.isFinite(lastAttemptAt)) return true;
  if (lastAttemptAt > now) return true;
  return now - lastAttemptAt >= cooldownMs;
}

/**
 * 决定当前收藏夹的角标形态。
 *
 * - 本地条数已够：不显示；
 * - 记录过同 `media_count` 的"全量也补不齐"结论：灰色"含隐藏条目"；
 * - 其余：琥珀色，提示可以补。
 */
export function resolveMismatchBadge(options: {
  mediaCount: number;
  localCount: number;
  hiddenGap?: { mediaCount: number } | null;
}): FavoriteMismatchBadge {
  const { mediaCount, localCount, hiddenGap } = options;
  if (!Number.isFinite(mediaCount) || mediaCount <= 0) return "none";
  if (localCount >= mediaCount) return "none";
  if (hiddenGap && hiddenGap.mediaCount === mediaCount) return "hidden";
  return "pending";
}
