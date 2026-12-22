import { useEffect, useState } from "react";
import { BadgeCheck, CheckSquare, Layers, Square, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { archiveAvatar, createAssetObjectUrl } from "../../utils/assetArchive";
import { NameHistoryPopover } from "../NameHistoryPopover";
import { formatDate, formatDateTimeMinutes } from "../../utils/format";
import { PLACEHOLDER_COVER_PATH, sourceUrlFromAssetId } from "../../utils/imageUrl";
import { FOLLOWING_STATUS_LABEL, resolveDisplayNameInfo } from "../../utils/followingQuery";
import {
  type CollectionArchive,
  type FollowingEventType,
  type FollowingItem,
  type VanishArchiveItem,
} from "../../utils/types";

/**
 * 从快照里取出时长（秒）。
 *
 * 时长是**基本不变**的元数据，比标题更可靠（标题会被换成"已失效视频"占位文案），
 * 所以它值得直接显示在封面上——收藏夹与订阅合集的数据里一直有这个字段。
 */
export const snapshotDuration = (item: VanishArchiveItem): number => {
  const snapshot = item.item;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return 0;
  const value = Number((snapshot as Record<string, unknown>).duration);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

/**
 * 从档案快照里取回关注记录，用于渲染改名链路。
 *
 * 为什么需要它：`nameHistory` 一直存在快照的 `item` 里，但页面原先只从**实时
 * `following` store** 里查改名记录。一旦源记录不在（比如清空浏览器数据后从备份
 * 恢复档案、或导入了别人的档案），改名链路就整段消失——而这恰恰是"最需要它"的场景：
 * 账号注销后，快照是唯一的追溯来源。所以实时查不到时必须回退到快照。
 */
export const snapshotAsFollowing = (item: VanishArchiveItem): FollowingItem | null => {
  const snapshot = item.item;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const record = snapshot as Record<string, unknown>;
  if (!Array.isArray(record.nameHistory)) return null;
  return snapshot as FollowingItem;
};

/**
 * 关注类档案的**行式**布局，与「关注列表」页保持一致的视觉语言。
 *
 * 为什么不用视频那种网格卡片：账号是"人"，不是"封面"。头像塞进 16:9 会被裁脸，
 * 而用户看一条关注记录时想知道的顺序是：这是谁 → 什么状态 → 简介 → 什么时候变的。
 * 横排一行正好承载这个顺序，也和关注列表页对得上。
 */
export const VanishedFollowingRow = ({
  item,
  following,
  managing,
  selected,
  selectedFormerNameIndex,
  historicalEventTypes,
  onSelectFormerName,
  onToggleSelect,
  onOpen,
}: {
  item: VanishArchiveItem;
  following?: FollowingItem;
  managing: boolean;
  selected: boolean;
  /** 卡片当前展示第几个曾用名（仅已注销账号可切换） */
  selectedFormerNameIndex?: number;
  /** 关注事件表里保留的历史状态变化 */
  historicalEventTypes?: ReadonlySet<FollowingEventType>;
  onSelectFormerName?: (index: number) => void;
  onToggleSelect: () => void;
  onOpen: () => void;
}) => {
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const assetId = item.coverAssetId;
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
          if (!sourceUrl) return;
          try {
            await archiveAvatar(sourceUrl);
            const repaired = await createAssetObjectUrl(assetId);
            if (!repaired) return;
            if (!active) {
              URL.revokeObjectURL(repaired);
              return;
            }
            created = repaired;
            setAssetUrl(repaired);
          } catch {
            // 原头像也失效时保持远程/占位图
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

  const source = following ?? snapshotAsFollowing(item) ?? undefined;
  const formerNames = Math.max(0, (source?.nameHistory?.length ?? 0) - 1);
  const status = source?.status ?? "gone";
  // 名字和关注列表页用同一套解析：当前名 → 第三方曾用名 → UID 兜底。
  // 之前直接用归档时的 `item.title`，注销账号常常是空的，才会显示「（从未记到昵称）」。
  const displayInfo = source ? resolveDisplayNameInfo(source) : null;
  const name = displayInfo?.name || item.title?.trim() || `UID ${item.sourceId}（名字未知）`;
  const sign = (source?.sign ?? "").trim();
  const renamed =
    (source?.nameHistory?.length ?? 0) > 1 ||
    historicalEventTypes?.has("renamed") === true ||
    item.reason === "renamed";
  const previouslyUnfollowed =
    status !== "unfollowed" && historicalEventTypes?.has("unfollowed") === true;
  const previouslyGone = status !== "gone" && historicalEventTypes?.has("account_gone") === true;
  const avatar =
    assetUrl ?? sourceUrl ?? (item.cover ? item.cover.replace(/^http:/, "https:") : "");
  // 曾用名**直接铺在卡片上**，不做浮层也不要点详情——
  // 用户点开一条关注记录就是想知道"它以前叫什么"，多一步点击就失去意义
  const formerNameList = Array.from(
    new Set(
      (source?.nameHistory ?? [])
        .map((record) => (record.name ?? "").trim())
        .filter((value) => value && value !== name),
    ),
  );
  // 账号注销后空间页是 404，所以名字只在账号还在时给链接
  const spaceUrl = status === "gone" ? "" : `https://space.bilibili.com/${item.sourceId}`;
  const reachable = Boolean(spaceUrl);

  const copyUid = async () => {
    try {
      await navigator.clipboard.writeText(item.sourceId);
      toast.success(`已复制 UID ${item.sourceId}`);
    } catch (error) {
      console.error("复制 UID 失败:", error);
      toast.error("复制失败，请检查剪贴板权限");
    }
  };

  return (
    <article
      className={`relative flex gap-3 rounded-xl border bg-white p-3 transition-shadow hover:shadow-md dark:bg-neutral-900 ${
        selected
          ? "border-pink-400 ring-2 ring-pink-400/40 dark:border-pink-500"
          : "border-gray-200 dark:border-neutral-800"
      }`}
    >
      {managing ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleSelect();
          }}
          aria-pressed={selected}
          aria-label={selected ? "取消选中" : "选中这条档案"}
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

      {/* 头像列：头像 + 「复制 UID」按钮。与关注列表页同一套排布理由——
          UID 位数不固定（8~16 位），放正文列不是挤走徽章就是换行 */}
      <div className="flex w-16 shrink-0 flex-col items-center gap-2">
        <img
          src={avatar || `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`}
          alt=""
          loading="lazy"
          className="h-16 w-16 rounded-full object-cover"
          onError={(event) => {
            const image = event.currentTarget;
            const fallback = `https://i0.hdslb.com${PLACEHOLDER_COVER_PATH}`;
            if (!image.src.startsWith(fallback)) image.src = fallback;
          }}
        />
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void copyUid();
          }}
          title={`复制 UID ${item.sourceId}`}
          className="inline-flex w-full items-center justify-center rounded-md border border-gray-200 px-1 py-0.5 text-[10px] leading-4 whitespace-nowrap text-gray-500 transition-colors hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
        >
          复制 UID
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* 名字就是入口：和「关注列表」页一致，点名字直接跳空间。
              注销账号的空间是 404，那种情况退回纯文本，不给死链。 */}
          {reachable ? (
            <a
              href={spaceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 truncate text-sm font-medium text-gray-900 no-underline transition-colors hover:text-pink-600 dark:text-neutral-100 dark:hover:text-pink-400"
              title={`打开 ${name} 的空间`}
            >
              {name}
            </a>
          ) : (
            <span
              className="min-w-0 truncate text-sm font-medium text-gray-900 dark:text-neutral-100"
              title={name}
            >
              {name}
            </span>
          )}
          <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-neutral-800 dark:text-neutral-300">
            {FOLLOWING_STATUS_LABEL[status]}
          </span>
          {previouslyUnfollowed ? (
            <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-600 dark:bg-teal-500/10 dark:text-teal-400">
              曾取关
            </span>
          ) : null}
          {previouslyGone ? (
            <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-neutral-800 dark:text-neutral-400">
              曾注销
            </span>
          ) : null}
          {renamed ? (
            <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              改过曾用名
            </span>
          ) : null}
          {/* 曾用名用**与关注列表页同一个组件**：只显示数量，点击展开浮层看名字。
              已注销账号可以直接在浮层里点选，把卡片名字切换成曾用名。 */}
          {source ? (
            <NameHistoryPopover
              item={source}
              selectedFormerNameIndex={
                selectedFormerNameIndex ??
                (displayInfo?.inferred ? displayInfo.candidateIndex : undefined)
              }
              onSelectFormerName={status === "gone" ? onSelectFormerName : undefined}
            />
          ) : null}
          {/* 认证图标：与关注列表页一致，用一个固定 14px 的图标表示，
              完整头衔放悬停提示（文字长度不可控，放徽章会把整行挤换行） */}
          {source?.officialVerifyDesc ? (
            <span className="shrink-0 leading-none" title={source.officialVerifyDesc}>
              <BadgeCheck className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
            </span>
          ) : null}
        </div>

        <p
          className={`mt-1.5 line-clamp-2 text-xs leading-5 ${
            sign ? "text-gray-500 dark:text-neutral-400" : "text-gray-300 dark:text-neutral-600"
          }`}
          title={sign || undefined}
        >
          {sign || "这个人很神秘，什么都没有写"}
        </p>

        {/* 时间行的位置、字号、句式都与「关注列表」页一致（`日期 + 说明`，左对齐）。
            之前放在右下角、还按类型换文案，同一列里会同时出现三种写法。 */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-xs text-gray-400 dark:text-neutral-500">
            {formatDateTimeMinutes(
              status === "gone"
                ? (source?.goneDetectedAt ?? item.vanishedAt)
                : status === "unfollowed"
                  ? (source?.unfollowedDetectedAt ?? item.vanishedAt)
                  : renamed
                    ? (source?.nameHistory?.at(-1)?.seenAt ?? item.vanishedAt)
                    : item.vanishedAt,
            )}{" "}
            {status === "gone"
              ? "检测到注销"
              : status === "unfollowed"
                ? "检测到取关"
                : renamed
                  ? "最近改名"
                  : item.reason === "account_gone"
                    ? "曾注销"
                    : item.reason === "unfollowed"
                      ? "曾取关"
                      : "记录时间"}
          </p>
          <button
            type="button"
            onClick={onOpen}
            className="shrink-0 rounded-md border border-gray-200 px-2 py-0.5 text-[11px] text-gray-500 transition-colors hover:border-pink-300 hover:text-pink-500 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-pink-500/50 dark:hover:text-pink-400"
          >
            查看详情
          </button>
        </div>
      </div>
    </article>
  );
};

export const CollectionArchiveCard = ({
  item,
  onOpen,
  onDelete,
}: {
  item: CollectionArchive;
  onOpen: () => void;
  onDelete: () => void;
}) => {
  const cover = item.cover?.trim();
  return (
    <article
      className="group cursor-pointer overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900"
      onClick={onOpen}
    >
      <div className="relative aspect-video overflow-hidden bg-gray-100 dark:bg-neutral-800">
        {cover ? (
          <img
            src={cover.replace(/^http:/, "https:")}
            alt={item.title || "合集封面"}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.src = PLACEHOLDER_COVER_PATH;
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-gray-300 dark:text-neutral-600">
            <Layers className="h-10 w-10" />
          </div>
        )}
        <span
          className={`absolute left-2.5 top-2.5 rounded-md px-2 py-1 text-xs font-medium text-white ${
            item.reason === "collection_gone" ? "bg-amber-600/90" : "bg-sky-600/90"
          }`}
        >
          {item.reason === "collection_gone" ? "已离开订阅" : "合集已失效"}
        </span>
        <button
          type="button"
          aria-label="删除合集本地备份"
          title="删除本地备份"
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
          className="absolute right-2.5 top-2.5 rounded-md bg-black/45 p-1.5 text-white opacity-100 backdrop-blur-sm transition-all hover:bg-red-600 sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="p-4">
        <h3 className="line-clamp-2 text-sm font-semibold leading-6 text-gray-900 dark:text-neutral-100">
          {item.title?.trim() || `合集 ${item.id}`}
        </h3>
        <p className="mt-1.5 truncate text-xs text-gray-500 dark:text-neutral-400">
          {item.upper?.name || "未知 UP 主"}
        </p>
        <p className="mt-2 text-xs text-gray-400 dark:text-neutral-500">
          本地保存 {item.resourceCount || 0} 条 · {formatDate(item.archivedAt)} 归档
        </p>
      </div>
    </article>
  );
};
