import { useEffect, useMemo, useState } from "react";
import { CheckSquare, ExternalLink, Square } from "lucide-react";
import { archiveAvatar, archiveCover, createAssetObjectUrl } from "../../utils/assetArchive";
import { formatInteractionDuration } from "../../utils/interactionQuery";
import { formatDate, formatDateTimeMinutes } from "../../utils/format";
import { PLACEHOLDER_COVER_PATH, sourceUrlFromAssetId } from "../../utils/imageUrl";
import { FOLLOWING_STATUS_LABEL, buildLocalNameTimeline } from "../../utils/followingQuery";
import { VANISH_ARCHIVE_REASON_LABEL } from "../../utils/vanishArchive";
import { type FollowingItem, type VanishArchiveItem } from "../../utils/types";
import {
  REASON_BADGE_CLASS,
  POSSIBLY_REACHABLE,
  getArchiveDisplayTime,
  copyBvid,
} from "./archiveModel";
import { snapshotAsFollowing, snapshotDuration } from "./followingArchiveCards";

/**
 * 档案配图。
 *
 * 视频类用 16:9 封面；关注类用**居中的圆形头像**——账号头像本身是方的，
 * 硬塞进 16:9 里会被裁掉大半张脸（用户反馈"头像显示不完整、不好看"）。
 */
export const ArchiveCover = ({
  item,
  avatar = false,
}: {
  item: VanishArchiveItem;
  avatar?: boolean;
}) => {
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const assetId = item.coverAssetId;
  // `cover` 可能已被 B站占位图覆盖，但 asset id 里还保留原始 pathname。
  const sourceUrl = sourceUrlFromAssetId(assetId);

  useEffect(() => {
    let active = true;
    let created: string | null = null;

    if (assetId) {
      createAssetObjectUrl(assetId)
        .then(async (url) => {
          if (url) {
            if (!active) {
              URL.revokeObjectURL(url);
              return;
            }
            created = url;
            setAssetUrl(url);
            return;
          }
          // 本地字节被清过：先从 asset id 反推的原始地址补归档，再重新读取。
          if (!sourceUrl) return;
          try {
            const archive = assetId.startsWith("avatar:") ? archiveAvatar : archiveCover;
            await archive(sourceUrl);
            const repaired = await createAssetObjectUrl(assetId);
            if (!repaired) return;
            if (!active) {
              URL.revokeObjectURL(repaired);
              return;
            }
            created = repaired;
            setAssetUrl(repaired);
          } catch {
            // 原图也已失效时保持远程/占位图
          }
        })
        .catch(() => undefined);
    } else {
      setAssetUrl(null);
    }

    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [assetId, sourceUrl]);

  const remote = sourceUrl ?? (item.cover ? item.cover.replace(/^http:/, "https:") : "");
  const source = assetUrl ?? (remote || `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`);
  const onError = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    const fallback = `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`;
    if (!image.src.startsWith(fallback)) image.src = fallback;
  };

  if (avatar) {
    return (
      <div className="flex h-40 w-full shrink-0 items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 dark:from-neutral-800 dark:to-neutral-900">
        <img
          src={source}
          alt=""
          loading="lazy"
          className="h-24 w-24 rounded-full object-cover ring-2 ring-white dark:ring-neutral-700"
          onError={onError}
        />
      </div>
    );
  }

  return (
    <div className="aspect-video w-full shrink-0 overflow-hidden bg-gray-100 dark:bg-neutral-800">
      <img
        src={source}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover"
        onError={onError}
      />
    </div>
  );
};

export const VanishedCard = ({
  item,
  following,
  folderLabel,
  selected,
  managing,
  onToggleSelect,
  onOpen,
  onRestore,
}: {
  item: VanishArchiveItem;
  following?: FollowingItem;
  /** 「收藏夹：xxx」，仅收藏类条目有值；同一 BV 在多个夹子时用来区分重复条目 */
  folderLabel?: string | null;
  selected: boolean;
  managing: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onRestore: () => void;
}) => {
  // 关注类通常不给"原因"角标（注销本身就是状态，硬套一个「原因不明」是噪音）。
  // 但 `renamed` 例外：那个账号**还在**，不给角标用户会以为它注销了。
  const showReason = item.kind !== "following" || item.reason === "renamed";
  const isFollowing = item.kind === "following";
  const displayTitle =
    item.title?.trim() || (isFollowing ? `UID ${item.sourceId}` : "（标题未知）");
  // 卡片上的"改过 N 次名"同样要能从快照回退——源记录不在时它仍然是有效信息
  const nameSource = following ?? snapshotAsFollowing(item) ?? undefined;
  const formerNames = Math.max(0, (nameSource?.nameHistory?.length ?? 0) - 1);
  // 时长优先读顶层字段（v11 起提为一等字段），读不到才回退快照——
  // 历史档案的快照里 duration 可能已被 B 站返回的 0 覆盖
  const duration = isFollowing
    ? ""
    : formatInteractionDuration(item.duration ?? snapshotDuration(item));
  // 卡片右下角展示内容自身时间（收藏/互动时间优先，缺省回退发布时间），归档时间放进 tooltip
  const displayTime = isFollowing ? null : getArchiveDisplayTime(item);

  // 只有"可能仍然可访问"的条目才给链接：其余点开只会看到错误页
  const reachable =
    POSSIBLY_REACHABLE.has(item.reason) ||
    item.reason === "renamed" ||
    item.invalidationUnproven === true;
  const link = isFollowing
    ? reachable
      ? `https://space.bilibili.com/${item.sourceId}`
      : ""
    : reachable && item.bvid
      ? `https://www.bilibili.com/video/${item.bvid}`
      : "";

  const titleNode = (
    <h3
      className={`m-0 line-clamp-2 min-h-10 text-sm leading-[1.4] ${
        item.title?.trim() || !isFollowing
          ? "text-gray-900 dark:text-neutral-100"
          : "text-gray-400 dark:text-neutral-500"
      }`}
      title={displayTitle}
    >
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="text-inherit no-underline hover:text-pink-600 dark:hover:text-pink-400"
          title="B 站上仍可访问，点击打开"
        >
          {displayTitle}
        </a>
      ) : (
        displayTitle
      )}
    </h3>
  );

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-md dark:bg-neutral-900 ${
        selected
          ? "border-pink-400 ring-2 ring-pink-400/40 dark:border-pink-500"
          : "border-gray-200 dark:border-neutral-800"
      }`}
    >
      <div className="relative">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left"
          title="查看存了什么 · 可恢复"
        >
          <ArchiveCover item={item} avatar={isFollowing} />
        </button>

        {showReason ? (
          <span
            className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-xs font-medium ${
              REASON_BADGE_CLASS[item.reason] ?? REASON_BADGE_CLASS.unknown
            }`}
            title={`判定时间：${formatDateTimeMinutes(item.probeAttemptedAt ?? item.vanishedAt)}${
              item.probeError ? `\n探测失败：${item.probeError}` : ""
            }`}
          >
            {VANISH_ARCHIVE_REASON_LABEL[item.reason]}
          </span>
        ) : null}

        {/* 失效未经证实的标记：只用标题占位文案判断出来的条目。
            它们仍然保留（宁可多留），但必须让用户知道"这条没证据"。 */}
        {item.invalidationUnproven ? (
          <span
            className={`absolute left-2 rounded bg-amber-400/95 px-1.5 py-0.5 text-xs font-medium text-amber-950 ${
              showReason ? "top-8" : "top-2"
            }`}
            title="只凭标题里的「已失效/已被删除」等占位文案判定，B 站没有给出明确的删除标记。稿件可能仍然可访问。"
          >
            未证实
          </span>
        ) : null}

        {managing ? (
          <button
            type="button"
            onClick={onToggleSelect}
            aria-pressed={selected}
            className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-1 text-xs font-medium text-gray-700 shadow-sm backdrop-blur-sm dark:bg-neutral-900/95 dark:text-neutral-200"
          >
            {selected ? (
              <CheckSquare className="h-4 w-4 text-pink-600 dark:text-pink-400" />
            ) : (
              <Square className="h-4 w-4" />
            )}
            选中
          </button>
        ) : null}

        {/* 时长压在封面右下角，与「互动记录」的卡片位置一致。
            时长基本不会变，比标题更能说明"这是哪条内容"——标题会被占位文案覆盖。 */}
        {duration ? (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-xs tabular-nums text-white">
            {duration}
          </span>
        ) : null}

        {/* 悬浮只留「详情」一个动作。
            「恢复」不在每张卡片上摆按钮——那是低频动作，它在详情弹窗和
            管理模式里都有入口，铺满整屏只会让列表变吵。 */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-end bg-gradient-to-t from-black/75 via-black/40 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-xs font-medium text-gray-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-pink-600 dark:bg-neutral-900/95 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-pink-400"
          >
            详情
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3">
        {isFollowing ? (
          <>
            {titleNode}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-600 dark:bg-neutral-800 dark:text-neutral-300">
                {following ? FOLLOWING_STATUS_LABEL[following.status] : "已注销"}
              </span>
              <a
                href={`https://space.bilibili.com/${item.sourceId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="tabular-nums text-gray-400 no-underline hover:text-pink-600 dark:text-neutral-500 dark:hover:text-pink-400"
              >
                UID {item.sourceId}
              </a>
              {formerNames > 0 ? (
                <span className="text-gray-400 dark:text-neutral-500">改过 {formerNames} 次名</span>
              ) : null}
            </div>
          </>
        ) : (
          <>
            {titleNode}
            {item.authorName ? (
              item.authorMid ? (
                <a
                  href={`https://space.bilibili.com/${item.authorMid}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 line-clamp-1 text-xs text-gray-500 no-underline transition-colors hover:text-pink-600 dark:text-neutral-400 dark:hover:text-pink-400"
                  title={`打开 ${item.authorName} 的 B 站空间`}
                >
                  {item.authorName}
                </a>
              ) : (
                <p className="mt-1.5 line-clamp-1 text-xs text-gray-500 dark:text-neutral-400">
                  {item.authorName}
                </p>
              )
            ) : null}
            {folderLabel ? (
              <p
                className="mt-1 line-clamp-1 text-[11px] text-gray-400 dark:text-neutral-500"
                title={folderLabel}
              >
                {folderLabel}
              </p>
            ) : null}
          </>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-xs text-gray-500 dark:border-neutral-800 dark:text-neutral-400">
          {isFollowing ? (
            <>
              {/* 关注类的左下角是「访问空间」而不是归档时间——
                  用户看到一张头像时想做的事就是去他的空间，而不是读时间 */}
              <a
                href={`https://space.bilibili.com/${item.sourceId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-pink-600 no-underline transition-colors hover:bg-pink-50 dark:text-pink-400 dark:hover:bg-pink-500/10"
                title={`打开 UID ${item.sourceId} 的空间`}
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">访问空间</span>
              </a>
              <span
                className="shrink-0 tabular-nums text-gray-400 dark:text-neutral-500"
                title={
                  item.reason === "renamed"
                    ? `最近一次改名：${formatDateTimeMinutes(item.vanishedAt)}`
                    : `归档时间：${formatDateTimeMinutes(item.vanishedAt)}`
                }
              >
                {item.reason === "renamed" ? "改名 " : ""}
                {formatDate(item.vanishedAt)}
              </span>
            </>
          ) : (
            <>
              {item.bvid ? (
                <button
                  type="button"
                  onClick={() => void copyBvid(item)}
                  className="min-w-0 truncate rounded px-1 py-0.5 text-left tabular-nums transition-colors hover:bg-gray-100 hover:text-pink-600 dark:hover:bg-neutral-800 dark:hover:text-pink-400"
                  title={`复制 BV 号 ${item.bvid}`}
                  aria-label={`复制 BV 号 ${item.bvid}`}
                >
                  {item.bvid}
                </button>
              ) : (
                <span className="truncate text-gray-400 dark:text-neutral-500">无 BV 号</span>
              )}
              <span
                className="shrink-0 tabular-nums text-gray-400 dark:text-neutral-500"
                title={
                  displayTime
                    ? `${displayTime.label}：${formatDateTimeMinutes(displayTime.at)} ｜ 归档时间：${formatDateTimeMinutes(item.vanishedAt)}`
                    : `内容时间未知 ｜ 归档时间：${formatDateTimeMinutes(item.vanishedAt)}`
                }
              >
                {displayTime ? formatDate(displayTime.at) : "时间未知"}
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

/** 关注类档案的改名链路。账号注销后这是唯一的追溯途径 */
export const NameTimeline = ({ following }: { following: FollowingItem }) => {
  const timeline = useMemo(() => buildLocalNameTimeline(following), [following]);
  if (timeline.length === 0) return null;

  return (
    <section>
      <h3 className="text-sm font-semibold text-gray-800 dark:text-neutral-200">改名链路</h3>
      <p className="mt-1 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
        本地观测到的名字变化。账号注销后这是唯一的追溯途径。
      </p>
      <ol className="mt-2 space-y-1">
        {timeline.map((segment, index) => (
          <li
            key={`${segment.name}-${segment.from}-${index}`}
            className="flex items-baseline justify-between gap-3 rounded-md bg-gray-50 px-2.5 py-1.5 text-xs dark:bg-neutral-800/60"
          >
            <span
              className={
                segment.isCurrent
                  ? "min-w-0 truncate font-medium text-gray-800 dark:text-neutral-100"
                  : "min-w-0 truncate text-gray-600 dark:text-neutral-300"
              }
              title={segment.name}
            >
              {segment.name}
              {segment.isCurrent ? (
                <span className="ml-1.5 text-pink-600 dark:text-pink-400">当前</span>
              ) : null}
            </span>
            <span className="shrink-0 tabular-nums text-gray-400 dark:text-neutral-500">
              {formatDate(segment.from)}
              {segment.to ? ` – ${formatDate(segment.to)}` : " 起"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};
