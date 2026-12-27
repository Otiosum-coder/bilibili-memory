export const HAS_FULL_SYNC = "hasFullSync";
export const HAS_FULL_FAV_SYNC = "hasFullFavSync";

export const HISTORY_LAST_SYNC = "lastSync";

export const SYNC_INTERVAL = "syncInterval";

export const SYNC_TIME_REMAIN = "syncTimeRemain";

export const FAV_AUTO_SYNC_ENABLED = "favAutoSyncEnabled"; // auto favorites sync switch, default false
export const FAV_SYNC_INTERVAL = "favSyncInterval"; // 单位：分钟，默认 60*24 (1天)
export const FAV_SYNC_TIME_REMAIN = "favSyncTimeRemain"; // 单位：分钟
export const FAVORITE_FOLDER_SYNC_PROGRESS = "favoriteFolderSyncProgress";
export const ALL_FAVORITE_FOLDERS_SYNC_PROGRESS = "allFavoriteFoldersSyncProgress";
/**
 * 每个收藏夹"上次同步时的 media_count"（folderId -> count）。
 * 页面据此判断线上数量是否增长，从而触发一次静默增量补全。
 */
export const FAV_SYNCED_MEDIA_COUNTS = "favSyncedMediaCounts";
/**
 * 全量同步后仍补不齐的收藏夹（folderId -> { mediaCount, at }）。
 * 用于把"在线 N 条"角标转灰，说明缺失的是 B站 侧隐藏条目而不是本地漏抓。
 */
export const FAV_HIDDEN_GAP = "favHiddenGap";
/** 最近一次静默增量同步的发起时间，用于全局冷却，避免每次进页面都触发 */
export const FAV_AUTO_SYNC_ATTEMPT_AT = "favAutoSyncAttemptAt";
/** 静默增量同步的全局冷却时间（30 分钟） */
export const FAV_AUTO_SYNC_COOLDOWN_MS = 30 * 60 * 1000;
/** 单次静默增量最多补几个收藏夹，避免首次打开时同时拉起过多后台同步 */
export const FAV_AUTO_SYNC_MAX_FOLDERS = 3;
/**
 * 已经为哪个 media_count 自动跑过全量（folderId -> count）。
 * 增量补不齐时自动全量一次，同一数量不再重复跑，线上再增长才重新尝试。
 */
export const FAV_FULL_ATTEMPTED_COUNTS = "favFullAttemptedCounts";

export const HIDE_USER_INFO = "hideUserInfo";
export const HIDDEN_MENUS = "hiddenMenus"; // Array of hidden titles
export const SIDEBAR_MENU_ORDER = "sidebarMenuOrder"; // Array of titles, 侧边栏显示顺序
export const GRID_COLUMNS = "gridColumns";
// history page load mode: "pagination" | "scroll", default "pagination"
export const HISTORY_LOAD_MODE = "history_load_mode";
// page size for the history page pagination mode, default 100
export const HISTORY_PAGE_SIZE = "history_page_size";
// history list semantics: "content" keeps one latest row per item; "visit" shows observed views
export const HISTORY_DISPLAY_MODE = "history_display_mode";
// whether the history page search and filter row is expanded, default true
export const HISTORY_TOOLBAR_EXPANDED = "history_toolbar_expanded";
// newest API view_at from the last complete history sync
export const HISTORY_SYNC_WATERMARK_VIEW_AT = "history_sync_watermark_view_at";
export const HISTORY_EVENT_MIGRATION_REPORT = "history_event_migration_report";
export const HISTORY_LEGACY_TOMBSTONES_MIGRATED = "history_legacy_tombstones_migrated";
export const LAST_SEEN_UPDATE_VERSION = "lastSeenUpdateVersion";
export const STORAGE_LAST_WARNING = "storageLastWarning";
export const BACKUP_REMINDER_LAST_DISMISSED_AT = "backupReminderLastDismissedAt";
export const BACKUP_LAST_EXPORT_AT = "backupLastExportAt";
export const MANUAL_BACKUP_ITEMS = "manualBackupItems";
export const FIRST_RUN_GUIDE_COMPLETED = "firstRunGuideCompleted";

// 历史记录本地目录自动备份
export const LOCAL_HISTORY_BACKUP_ALARM = "localHistoryBackup";
export const LOCAL_HISTORY_BACKUP_ENABLED = "localHistoryBackupEnabled";
export const LOCAL_HISTORY_BACKUP_ITEMS = "localHistoryBackupItems";
export const LOCAL_HISTORY_BACKUP_INTERVAL_HOURS = "localHistoryBackupIntervalHours";
export const LOCAL_HISTORY_BACKUP_RETENTION_COUNT = "localHistoryBackupRetentionCount";
export const LOCAL_HISTORY_BACKUP_DIRECTORY_NAME = "localHistoryBackupDirectoryName";
export const LOCAL_HISTORY_BACKUP_LAST_ATTEMPT_AT = "localHistoryBackupLastAttemptAt";
export const LOCAL_HISTORY_BACKUP_LAST_SUCCESS_AT = "localHistoryBackupLastSuccessAt";
export const LOCAL_HISTORY_BACKUP_LAST_FILE_NAME = "localHistoryBackupLastFileName";
export const LOCAL_HISTORY_BACKUP_LAST_RECORD_COUNT = "localHistoryBackupLastRecordCount";
export const LOCAL_HISTORY_BACKUP_LAST_ERROR = "localHistoryBackupLastError";
export const LOCAL_HISTORY_BACKUP_LAST_CLEANUP_WARNING = "localHistoryBackupLastCleanupWarning";
export const LOCAL_HISTORY_BACKUP_NEEDS_PERMISSION = "localHistoryBackupNeedsPermission";
export const DEFAULT_LOCAL_HISTORY_BACKUP_INTERVAL_HOURS = 24;
export const DEFAULT_LOCAL_HISTORY_BACKUP_RETENTION_COUNT = 30;

// 关注 UP 主追踪（following / followingEvents）
export const HAS_FULL_FOLLOWING_SYNC = "hasFullFollowingSync"; // 首次基线是否已建立
export const FOLLOWING_LAST_SYNC = "followingLastSync"; // 上次成功同步完成时间
export const FOLLOWING_AUTO_SYNC_ENABLED = "followingAutoSyncEnabled"; // 默认 true
export const FOLLOWING_SYNC_INTERVAL = "followingSyncInterval"; // 单位：分钟，默认 60*24
export const FOLLOWING_SYNC_PROGRESS = "followingSyncProgress"; // 游标与进度
export const DEFAULT_FOLLOWING_SYNC_INTERVAL_MINUTES = 60 * 24;
export const DEFAULT_FOLLOWING_AUTO_SYNC_ENABLED = true;

// 收藏夹自动同步（favFolders / favResources）
//
// 与关注/互动不同，收藏**一直只有手动同步**。补上定时任务，但默认关闭：
// 收藏的全量同步才会做"消失判定"（增量不判，见 buildVanishCandidates 的护栏），
// 而全量会翻完整个收藏夹并对消失条目逐条探测——开销明显大于增量，不该悄悄默认跑。
//
// 日常自动同步走**增量**（拉到本地边界就停），只有到 `FAV_FULL_SYNC_INTERVAL`
// 才做一次全量，用来发现"视频从收藏夹消失"。
export const FAVORITES_AUTO_SYNC_ENABLED = "favAutoSyncEnabled"; // 默认 false
export const FAVORITES_SYNC_INTERVAL = "favSyncInterval"; // 单位：分钟，默认 12 小时
export const FAVORITES_LAST_SYNC = "favLastSync"; // 上次成功同步完成时间
export const FAVORITES_LAST_FULL_SYNC = "favLastFullSync"; // 上次全量同步完成时间（只有全量做消失判定）
export const FAVORITES_FULL_SYNC_INTERVAL = "favFullSyncInterval"; // 单位：分钟，默认 7 天
export const DEFAULT_FAV_AUTO_SYNC_ENABLED = false;
export const DEFAULT_FAV_SYNC_INTERVAL_MINUTES = 60 * 12;
export const DEFAULT_FAV_FULL_SYNC_INTERVAL_MINUTES = 60 * 24 * 7;

// 注销前名字：第三方曾用名查询（aicu.cc）。
// 默认关闭、仅用户主动触发、仅限名字已是占位文案的账号。
export const THIRD_PARTY_NAME_LOOKUP_ENABLED = "thirdPartyNameLookupEnabled";
export const DEFAULT_THIRD_PARTY_NAME_LOOKUP_ENABLED = false;
/** 页面轮询这个键显示「已查 X / 共 Y」 */
export const THIRD_PARTY_NAME_LOOKUP_PROGRESS = "thirdPartyNameLookupProgress";
/** 首次同步后的一次性提示是否已经展示/关闭过，避免反复打扰 */
export const THIRD_PARTY_NAME_LOOKUP_PROMPTED = "thirdPartyNameLookupPrompted";
/** 是否已阅读并同意「会把关注用户的 UID 发送到 aicu.cc」 */
export const THIRD_PARTY_NAME_LOOKUP_CONSENT = "thirdPartyNameLookupConsent";
/** 第三方查询服务健康状态：连续服务型错误后写入，页面据此显示“服务暂不可用”并暂缓重试 */
export const THIRD_PARTY_SERVICE_STATUS = "thirdPartyServiceStatus";

// 图片字节归档（头像 / 收藏封面）。字节只存本地，不进 WebDAV 与本地目录备份
export const FOLLOWING_AVATAR_ARCHIVE_PROGRESS = "followingAvatarArchiveProgress";
export const FAV_COVER_ARCHIVE_PROGRESS = "favCoverArchiveProgress";
/** 订阅合集内容的封面归档进度。与收藏封面共用 `assets` 的 cover 类型 */
export const COLLECTION_COVER_ARCHIVE_PROGRESS = "collectionCoverArchiveProgress";
/** 订阅合集首次全量内容同步的进度。目录同步后自动排队，也可手动触发/取消。 */
export const COLLECTION_ARCHIVE_SYNC_PROGRESS = "collectionArchiveSyncProgress";
export const COLLECTION_LATEST_UPDATED_ID = "collectionLatestUpdatedId";
/** 合集内容列表接口的翻页间隔，避免一次性打太快 */
export const COLLECTION_ARCHIVE_PAGE_DELAY_MS = 1_200;
/** 进度超过这个时间没心跳就认为后台任务已经中断 */
export const COLLECTION_ARCHIVE_SYNC_STALE_MS = 120_000;
/** 失效收藏恢复的实时进度。页面据此轮询显示「已查 X / 共 Y」。 */
export const FAV_RECOVERY_PROGRESS = "favRecoveryProgress";
/** 恢复结束时，对因限流没处理的条目再等多久重试一次（毫秒） */
export const FAV_RECOVERY_FINAL_RETRY_DELAY_MS = 30_000;
/** 关注/收藏发生变动时是否弹系统通知。默认开启。作为总开关，分项开关见下 */
export const CHANGE_NOTIFICATION_ENABLED = "changeNotificationEnabled";
/** 通知分项：关注变动（取关 / 改名 / 注销）。默认开启 */
export const CHANGE_NOTIFY_FOLLOWING = "changeNotifyFollowing";
/** 通知分项：收藏内容消失（被删 / 不可见）。默认开启 */
export const CHANGE_NOTIFY_FAV_VANISHED = "changeNotifyFavVanished";
/** 通知分项：订阅合集本身失效（合集被删 / 无效）。默认开启 */
export const CHANGE_NOTIFY_COLLECTION_ARCHIVE = "changeNotifyCollectionArchive";

// 点赞 / 投币互动记录（interactions）
//
// 间隔刻意比关注同步短得多：B 站的「最近点赞的视频」/「最近投币的视频」都是滚动窗口，
// 匿名实测固定只返回 20 条。间隔太长会让新点赞在两次同步之间就被挤出窗口，永久丢失。
export const INTERACTIONS_LAST_SYNC = "interactionsLastSync"; // 上次同步完成时间
export const INTERACTIONS_AUTO_SYNC_ENABLED = "interactionsAutoSyncEnabled"; // 默认 true
export const INTERACTIONS_SYNC_INTERVAL = "interactionsSyncInterval"; // 单位：分钟，默认 3 小时
export const INTERACTIONS_SYNC_PROGRESS = "interactionsSyncProgress";
export const INTERACTIONS_COVER_ARCHIVE_PROGRESS = "interactionsCoverArchiveProgress";
export const DEFAULT_INTERACTIONS_AUTO_SYNC_ENABLED = true;
export const DEFAULT_INTERACTIONS_SYNC_INTERVAL_MINUTES = 60 * 3;
/**
 * 访问 B 站个人主页（space.bilibili.com）时顺带补一次同步的最小间隔。
 *
 * 这么做的唯一理由是那 20 条滚动窗口：定时同步要 3 小时才跑一次，中间点赞多了，
 * 早的那几条就被挤出窗口、永久丢失。用户正在浏览 B 站时顺手抓一把最划算。
 * 这类补充同步**不做消失判定**（不探测，见 background 的 maxProbesPerRun: 0）——
 * 判定交给定时任务，避免浏览页面时反复对接口发探测请求。
 */
export const INTERACTIONS_PAGE_TRIGGER_LAST_AT = "interactionsPageTriggerLastAt";
/**
 * 互动记录是否已经完成过第一次同步。
 *
 * 首轮抓到的记录只能说明"在你开始记录之前就已经点过赞/投过币"，
 * 界面据此显示「早期」而不是把同步时刻伪装成互动时间。
 */
export const INTERACTIONS_FIRST_SYNC_AT = "interactionsFirstSyncAt";
export const DEFAULT_INTERACTIONS_PAGE_TRIGGER_GAP_MINUTES = 30;

// WebDAV 同步相关
export const WEBDAV_CONFIG = "webdavConfig";
export const WEBDAV_LAST_SYNC = "webdavLastSync";
export const WEBDAV_AUTO_SYNC_ENABLED = "webdavAutoSyncEnabled";
export const WEBDAV_AUTO_SYNC_INTERVAL = "webdavAutoSyncInterval"; // 单位：分钟，默认 30
export const WEBDAV_SYNC_ITEMS = "webdavSyncItems"; // 勾选的同步数据项，页面与后台自动同步共用

/**
 * 各数据项是否参与备份，新配置默认全部选中。
 *
 * 注意：**「喜欢的音乐」刻意不在备份范围内**——对应页面在 fork 中已移除。
 * 它的 store 与读取接口仍然保留，因为「恢复失效收藏」的本地交叉引用要拿它当封面来源
 * （见 background 的 buildLocalCoverIndex），只是不再写进任何备份文件。
 */
export const DEFAULT_WEBDAV_SYNC_ITEMS = {
  history: true,
  favFolders: true,
  favResources: true,
  subscribedCollections: true,
  subscribedCollectionResources: true,
  /** 合集级消失档案（v13）。合集壳已从订阅目录消失，本地这份是唯一元数据 */
  collectionArchives: true,
  following: true,
  /** 曾用名独立存档（v12）。已取关账号的名字不会出现在 following 里 */
  formerNames: true,
  followingEvents: true,
  vanishedFavResources: true,
  interactions: true,
  /** 统一消失档案（v11）。**必须进备份**：它是"内容已经查不到"的唯一留档，
   *  本地丢失就等于永久丢失，与图片字节那种可再抓的缓存完全不同 */
  vanishArchive: true,
  /** 互动记录忽略名单。误触点赞/投币被人工忽略后不再出现在互动页，属于用户配置，应随备份走 */
  ignoredInteractions: true,
};

export type BackupItems = typeof DEFAULT_WEBDAV_SYNC_ITEMS;
export type BackupItemKey = keyof BackupItems;
export type WebDavSyncItems = BackupItems;
export type WebDavSyncKey = BackupItemKey;

/** 本地目录备份默认仅包含历史记录，用户可在备份页调整 */
export const DEFAULT_LOCAL_HISTORY_BACKUP_ITEMS: BackupItems = {
  history: true,
  favFolders: false,
  favResources: false,
  subscribedCollections: false,
  subscribedCollectionResources: false,
  collectionArchives: false,
  following: false,
  formerNames: false,
  followingEvents: false,
  vanishedFavResources: false,
  interactions: false,
  /**
   * 消失档案默认**包含**。
   *
   * 与其他项不同，它不是"能重新同步回来"的数据——内容已经查不到了，
   * 本地那份是唯一副本。默认排除等于让用户在一次盘崩里永久失去它。
   * （`vanishedFavResources` 是它的旧前身，保持默认排除以免改变既有行为。）
   */
  vanishArchive: true,
  /** 互动忽略名单默认包含：与 vanishArchive 同理，是用户手工整理的配置，丢了会重现误触条目 */
  ignoredInteractions: true,
};

/**
 * 图片字节（`assets` store）**刻意不进任何备份**。
 *
 * 理由：它是纯缓存——内容还在时随时能重新抓；真要防丢失，靠的是本地归档任务，
 * 而不是让备份体积膨胀几十 MB 并拖慢 WebDAV 同步。
 */
export const BLOB_ASSET_ITEMS: readonly BackupItemKey[] = [];

export const OPENAI_API_KEY = "openaiApiKey";
export const OPENAI_BASE_URL = "openaiBaseUrl";
export const OPENAI_MODEL = "openaiModel";
export const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
export const AI_SEARCH_HISTORY = "aiSearchHistory";

// WebDAV 双向同步时本地已删除历史记录的墓碑集合，用于阻止远端旧数据复活
export const DELETED_HISTORY_IDS = "deletedHistoryIds";

// "light" | "dark"
export const THEME_MODE = "themeMode";

export const UPDATE_HISTORY = [
  {
    date: "2026-12-27",
    version: "0.6.3",
    changes: [
      "关注与消失档案：修正列表排序与卡片显示时间不一致的问题，全部关注按关注时间排序，并简化消失档案顶部工具栏",
      "列表体验：统一收藏夹、关注、互动记录、订阅合集和消失档案的搜索范围，抽出共用筛选栏、计数标记、侧栏和悬浮操作栏",
      "总览与版本：调整时段分布和最近在看 UP 主布局，侧栏显示实际扩展版本",
    ],
  },
  {
    date: "2026-12-16",
    version: "0.6.2",
    changes: [
      "数据备份：JSON 导出 / 导入升级为更紧凑的 V3 格式，保留每次观看与删除标记，导入时重建每个内容的最新记录，仍兼容旧版 V1 / V2 备份",
      "界面：统一弹窗、筛选、搜索、排序等通用组件与页面设计；侧栏账号头部改为内嵌个人资料卡",
      "关注列表：已取关 / 已注销按卡片显示的取关 / 注销时间排序，修复列表页排序与显示时间不一致的问题",
      "总览：时段分布与最近在看 UP 主并排各占一半，观看报告移至下方独立面板",
    ],
  },
  {
    date: "2026-12-06",
    version: "0.6.1",
    changes: [
      "总览：新增统计视图快照，打开总览时先用上次算好的聚合数据秒出图表，后台再读事件校验刷新；跨自然日或切换时间窗口/榜单口径会自动重算，不会拿旧口径冒充当前筛选",
      "总览：每日变动趋势改为更细的圆角堆叠柱（降噪），时段分布保持不变",
      "动效：卡片与面板加入克制的淡入、图表柱子从底部生长、年报月度趋势折线画入，均遵循系统「减少动态效果」设置",
      "年报：月度趋势由柱状图改为折线图（含面积渐变、峰值标记与悬浮数值）",
    ],
  },
  {
    date: "2026-12-04",
    version: "0.6.0",
    changes: [
      "界面：全站改为「液态高光玻璃」风格——侧边栏与总览、收藏、合集、关注、互动、失效、历史等页面统一为半透明玻璃卡片、柔光渐变背景与细线描边；深色主题与系统「减少透明」设置会自动降级为不透明",
      "界面：统一字体与圆角、阴影层级，关于页、WebDAV 教程页与欢迎页同步改版",
      "合集：订阅合集本身被删除或失效时，发一次聚合通知",
      "合集：合集内视频被移到其他合集不再算作消失，显示「已移出合集 · 内容仍在」，也不计入消失统计；只有被删除或不可见才计入",
      "通知：设置页可分别开关「UP 主变动」「收藏内容消失」「订阅合集变动」，均默认开启，通知失败不影响同步",
      "互动记录：新增「忽略」——已取消的点赞支持单条忽略或「一键忽略已取消的点赞」，被忽略的记录不再出现在列表与统计中，可在「忽略名单」里随时恢复；忽略名单随备份一起导出导入",
      "取消：「曾用名」查询入口暂时移除——所依赖的第三方查询网站已不可用，相关提示与设置一并下线，网站恢复后会再上线",
      "移除「彻底重置」功能，避免误操作清空数据",
      "数据：本地数据库升级到 v15 并新增互动忽略名单存储，升级自动完成，旧备份仍可正常导入",
    ],
  },
  {
    date: "2026-11-25",
    version: "0.5.5",
    changes: [
      "收藏夹：打开页面时如果发现 B 站侧数量比本地多且夹内有未同步内容，会按需静默补跑一次单夹增量同步；带冷却与失败不重试，同步中或限流时自动跳过",
      "收藏夹：全量同步仍然补不齐时，数量角标改为灰色并标注「含隐藏条目」，不再用琥珀色反复提示同步",
      "首次使用：修复欢迎页首次同步收藏夹没有带上收藏夹列表和同步方式、导致同步被拒绝的问题",
      "总览：图型按左右两个位置分别记忆，7 / 30 / 90 天切到近一年时折线图不再跳回柱状图，近一年右侧保持热力或柱状选择",
      "关注列表：曾用名查询单次超时缩短到 10 秒，失败时显示 Cloudflare / 网络 / 限流等具体原因；aicu.cc 服务级故障会立即暂停整批并给出提示和重试入口，不再让每个人逐个等超时",
      "总览：修复「最近在看的 UP 主」和「观看报告」两栏内部的大块空白，加载骨架同步调整",
    ],
  },
  {
    date: "2026-11-22",
    version: "0.5.4",
    changes: [
      "页面改为按需加载：首次打开更快，切到其他页面时才加载对应代码，并显示轻量加载提示",
      "总览：首屏优先显示计数与目录，观看趋势、全年统计与图片归档在后台补齐；加载期间显示骨架占位，不再整页空白等待",
      "总览：切换时间范围时保留当前图型（365 天可选柱状/热力，其余可选柱状/折线，不支持时回退柱状），宽屏下图表宽度自适应",
      "收藏与互动记录：搜索过滤与状态计数改为单次计算，输入关键词不再卡顿",
      "订阅合集：快速切换合集不再重复请求，也不会被旧响应覆盖；同步回读时保留当前搜索与页码",
      "历史记录：翻页或刷新后不再重复查询同一页",
      "互动记录：修复投币记录误显示「点赞过」的问题，投币现在显示「投币过」；CSV / Markdown 导出同步修正",
    ],
  },
  {
    date: "2026-11-18",
    version: "0.5.3",
    changes: [
      "收藏：修复失效稿件标题一直停在「已失效视频」或文件名的问题；恢复时优先用本地历史里的真实标题兜底，不再生成「（视频投稿上传时的标题）」这类猜测标题，已猜测的也会被真实标题覆盖",
      "收藏：修复标题是猜测值时被恢复流程跳过、点「恢复失效内容」没反应的问题",
      "订阅合集：已删除的视频会合并显示在合集内，并按原来的位置排列，标记「已失效 · 本地保留」；合集列表数量改为本地实际条数",
      "消失档案：修复订阅合集内容「恢复到原页面」不生效、刷新后又变回占位的问题，标题与封面按字段合并恢复",
      "收藏：失效卡片的悬停详情支持鼠标移入不消失，可以直接划选复制",
      "总览：失效内容数量改成立即显示，不再长时间显示「—」；点击收藏夹 / 合集 KPI 会跳到最近更新的那个",
      "总览：回到页面或后台同步完成后自动静默刷新，数据与同步结果保持一致",
    ],
  },
  {
    date: "2026-11-11",
    version: "0.5.2",
    changes: [
      "总览：首屏只加载最近 90 天，全年数据后台补齐；新增 60 秒缓存与骨架屏",
      "总览：最近在看 UP 主改为三列表格，支持按观看时长/视频数排序",
      "历史记录：新增按范围清理，支持日期范围、删除预览和勾选确认",
      "修复加载阶段合集内容 KPI 显示负数",
      "总览：移除首屏串行合集计数，进一步缩短首次加载",
      "修复报告关注变动样式与 UP 榜信息过密",
      "消失档案：收藏夹、合集条目可直接跳转到对应页面",
    ],
  },
  {
    date: "2026-11-09",
    version: "0.5.1",
    changes: [
      "数据安全：全量同步前自动保存收藏标题与封面快照，同步后自动恢复被占位的元数据",
      "修复全量同步会误删新版 avid 收藏记录，导致已恢复的标题、封面和时间被打回占位",
      "数据备份导入改为字段级合并，旧备份只补缺失字段，不再覆盖当前真实数据",
      "修复失效收藏补全时收藏时间被清零；补全条目会自动探测稿件是否已删除",
    ],
  },
  {
    date: "2026-11-06",
    version: "0.5.0",
    changes: [
      "数据备份：改为按分类勾选备份内容；新增合集档案、曾用名存档，WebDAV 与本地目录备份保持一致",
      "首次使用：改为登录检测 / 首次同步 / 备份 3 步准备页，功能导览收敛为 6 步，并可从设置页重新查看",
      "设置页：重构为「数据与存储 / 自动同步」两栏，补齐手动同步、同步间隔与更明确的危险操作",
      "侧边栏：账号卡改为头像与身份牌，菜单支持拖拽排序",
      "订阅合集：UP 删除的合集会自动回到原来的订阅位置并标记「本地恢复」，不再只留在本地备份",
      "封面保护：收藏与档案封面支持从本地归档 / 原图地址自动回退；清理图片时跳过仍被引用的封面",
      "总览：最近在看 UP 主最多显示 9 位，观看报告改为周报 / 月报 / 年报清单；补未登录与同步失败提示",
      "新增项目信息弹窗：从侧边栏品牌卡查看 GitHub、问题反馈与更新日志",
      "移除旧反馈页和侧边栏反馈入口，问题反馈保留在项目信息弹窗中",
      "仓库整理：移除开发配置与废弃模块，补充项目地址和隐私说明",
    ],
  },
  {
    date: "2026-10-27",
    version: "0.4.1",
    changes: [
      "消失档案：收藏类卡片显示「所属收藏夹」，同一条视频存在于多个收藏夹时不再像重复条目",
      "消失档案：卡片日期改为视频的发布时间/收藏时间，不再整批显示同一天；新增「发布时间 新→旧 / 旧→新」排序，并换成自定义下拉样式",
      "恢复失效内容：jijidown 三轮后仍限流的条目，会在本轮结束前等待 30 秒用 biliplus 再补一次；结果会提示「N 条因限流未完成，建议稍后重试」",
    ],
  },
  {
    date: "2026-10-26",
    version: "0.4.0",
    changes: [
      "关注列表新增「第三方曾用名」查询：默认关闭、需知情同意后才会把关注用户的 UID 发送到第三方档案 aicu.ac.cc；只支持关注列表，可批量或单条查询，带限速、可随时停止",
      "收藏夹补全隐藏条目：列表接口漏掉的「仅自己可见」等条目会用 spaceDetail 找回，按邻居位置插入、不再按不可信日期重排",
      "恢复失效内容：只补到标题的条目会继续补封面；进度按阶段显示（biliplus / 公开接口 / jijidown / 归档封面），jijidown 间隔调整为 1.5 秒",
      "消失档案：归档判定要求本次同步完整覆盖收藏夹，否则跳过；原因只按本地 attr / invalidatedKind 推断，不再为归档额外请求 B 站",
      "消失档案：标题与封面按字段分别择优，不再让占位快照覆盖真实内容；关注类新增「账号注销」原因，名字按曾用名解析并可在浮层里点选切换",
      "消失档案关注卡片：改为「查看详情」按钮打开详情，不再整卡点击，避免点曾用名时误触",
      "移除本地曾用名存档模块及相关构建脚本，商店包与本地包功能一致",
      "隐私政策更新：补充可选的第三方 UID 查询说明",
    ],
  },
  {
    date: "2026-10-20",
    version: "0.3.1",
    changes: [
      "全新品牌图标（透明底）与「bilibili memory」标识，关于页 / 欢迎页 / 侧边栏统一展示",
      "修复关注数据被误判为「新增关注」：本地关注表为空但基线标记仍在时，不再一次性刷出上千条假事件",
      "「恢复失效内容」新增实时进度：显示已查询条数与成功找回数，不再长时间没有任何反馈",
      "侧边栏底部重排：主题切换独立成行并带文字标签，品牌图标放大",
      "存储明细移除已废弃的「喜欢的音乐」条目",
      "反馈页改为指向本仓库的 issue，并提醒不要在 issue 里粘贴 Cookie 等敏感信息",
      "更新公告与首次引导弹窗限高：内容过长时只有正文滚动，按钮始终可见",
      "固定扩展 ID，避免以后移动或重命名项目文件夹导致本地数据看似丢失",
    ],
  },
  {
    date: "2026-10-15",
    version: "0.3.0",
    changes: [
      "新增「消失档案」页面：收藏、订阅合集、关注、互动四处的「内容已查不到」统一汇总，可搜索、按来源与原因筛选、导出",
      "修复订阅合集会丢数据：合集同步原先整夹替换，视频从合集移出就永久消失、连 BV 号都不剩；现在改为**先留档再替换**，消失前先做稿件探测区分「已移出合集 / 稿件被删 / 不可见」",
      "互动记录里「稿件被删 / 不可见」的条目自动汇入消失档案；只是掉出 20 条窗口或尚未核查的**不进档案**（内容还在）",
      "关注账号注销时把快照汇入消失档案，改名链路与现有状态一并展示",
      "消失档案纳入 WebDAV / 本地目录 / JSON 备份默认范围——它是内容消失后的唯一副本，与可再抓的图片缓存不同",
      "数据库结构升级到 v11，新增统一消失档案存储；旧版收藏档案保持可读，页面合并展示",
      "设置页新增「存储明细」：按类别列出占用，图片字节为精确值、结构化数据为采样估算，并可分类清理图片归档",
      "互动记录排序重做为四档（日期新→旧 / 旧→新、时长长→短 / 短→长），排序改为按真实日期并修正约 20 条并列记录的次序颠倒问题",
      "互动记录卡片：失效内容改用标题删除线（与收藏页一致），不再整卡加透明度；状态文案改为「点赞过 / 取消点赞 / 未判定」",
      "设置页移除「历史记录加载方式」与「日期选择方式」：加载方式统一收在历史页的「历史视图设置」弹窗，日期只保留范围选择",
      "修复分页模式改每页条数、切换加载方式后未回到第一页，以及下拉加载重复请求的问题",
    ],
  },
  {
    date: "2026-10-13",
    version: "0.2.0",
    changes: [
      "新增「互动记录」页面：永久保存你点赞过与投币过的视频，B 站只保留最近 20 条、超出就再也查不到",
      "列表里消失的条目绝不删除：先留档，再用稿件详情与互动状态二次探测，尽力区分「你取消了」「稿件被删」「稿件不可见」",
      "探测到「B 站列表不再展示、但点赞/投币其实还在」的条目会单独标记——这条信息只有本地副本才有",
      "投币记录保留接口给的真实投币时间与投币枚数；点赞接口不返回点赞时间，界面如实标注为「首次记录时间」",
      "首次观测到的视频标题单独存档、永不被后续覆盖，稿件改名或被删后仍能看到当时点的是什么",
      "互动记录的封面纳入字节归档，封面被换成占位图后仍可追溯",
      "互动记录默认参与 WebDAV、本地目录与 JSON 备份，导入前预览与合并策略均已覆盖",
      "数据库结构升级到 v10，新增点赞/投币记录存储",
      "接口能力边界已对照同类项目 BilibiliHistoryFetcher 复核：点赞与投币都只有「最近列表」、点赞没有时间字段，历史记录无法找回",
      "数据来源就是个人主页的两个模块；翻页参数已穷举验证全部无效，因此改为「访问个人主页时顺手补抓一次」（半小时最多一次、只抓不判定）",
      "互动记录页的状态筛选收敛为三档（全部 / 仍在列表 / 已不在列表），精确原因只在卡片上显示，不再铺一屏的 0",
      "互动记录不设「全部」页：点赞与投币各自一个 tab，卡片上不再重复写类型，也不再出现两张几乎一样的卡",
      "互动记录卡片去掉图标与「首次记录时间」：只留必要的一格日期，投币显示真实时间（三天内相对、更早绝对），点赞卡不显示日期（悬停里说明）",
      "互动记录页改为一屏四列；卡片页脚左作者、右日期，与仓库其它页面保持同一套排版",
      "互动记录卡片与收藏页对齐：类型入口回到左侧栏、类型图标放进封面、页脚左作者右完整日期",
      "互动记录不再显示投币枚数（仍照常记录进数据与备份），投币角标改用单枚硬币图标",
      "互动记录卡片不再显示 BV 号与复制按钮",
      "总览页与周报/月报里的「星期分布」改为「时段分布」：24 小时每小时一根柱子，横轴每 3 小时标一个 H:00——周几看得多对回顾没有指导意义，「几点看得多」才有",
      "总览页构成面板改为等宽两列：「变动构成」与「每日变动趋势」是同一份数据的两种画法，已删除；互动记录构成改按类型拆（点赞 / 投币分色），状态改为圆点小结",
      "互动记录的封面图标改为描边样式且不再带底色：点赞是描边大拇指（保持粉色），投币是描边圆加「币」字",
      "总览页的日趋势图支持在柱状 / 折线 / 热力图之间切换；时段分布的柱子改成跨 24 小时连续渐变（蓝→绿→黄→橙→粉），每根柱子另有上浅下深的渐变",
      "「最爱时段」并入时段分布图（图表占满整行，24 根柱子不再被挤扁），并照 B 站「观看时间分析」加上 Y 轴刻度与网格线",
      "周报 / 月报 / 年报新增「本期关注变动」：新增关注多少、取关多少（另有改名与账号注销）",
      "时段分布与「最爱时段」改为跟随所选时间窗口（近 7 天 / 30 天 / 90 天 / 一年），此前无论怎么选都吃全量数据",
      "热力图的分档改成按具体数量区间（图例直接写「1–10 / 11–20 …」），不再用相对四分位",
      "年度报告里「看得最多的 UP 主」扩到 10 位并加占比条，右侧补上「视频时长分布」扇形图（缺时长的单列一档）",

    ],
  },
  {
    date: "2026-10-07",
    version: "0.1.0",
    changes: [
      "项目更名为「哔哩哔哩记忆」并更换图标，与上游 bilibili-history-wxt 区分",
      "移除上游作者的官网、微信、交流群与赞赏入口，改为标明出处与上游仓库地址",
      "移除会把历史数据发往第三方服务器的「云同步」功能，用户身份改为读取本地 B 站登录态",
      "数据库结构升级到 v9，新增关注追踪、消失档案与图片归档所需的存储",
      "新增「关注」页面：记录关注的 UP 主，每天统计新增关注、取关、改名与账号注销",
      "新增「数据面板」：汇总各模块数据量、关注变动趋势与数据健康度",
      "新增「消失档案」：收藏内容消失时不再直接删除本地记录，先留档再移除，避免证据被自己抹掉",
      "新增失效内容恢复：通过公开收藏夹接口、第三方档案与本地交叉引用找回已失效视频的标题与封面",
      "收藏夹卡片区分三种状态：正常、已失效但信息已保留、已失效且信息缺失，并支持一键复制完整信息",
      "新增封面字节归档：在封面还正常时把图片存到本地，防止内容被删或被替换为占位图后无从追溯",
      "备份范围扩展到关注列表、关注变动与消失档案，WebDAV 自动同步、本地目录备份与 JSON 导出导入均已覆盖",
      "移除「AI探索」与「听歌」两个功能，以及「消失档案」查看页面（档案机制本身保留，数据不会被硬删除）",
      "新增变动通知：UP 主注销、改名、取关或收藏内容消失时主动弹系统通知，不再需要自己打开插件才发现",
      "订阅合集的封面也纳入字节归档；恢复失效内容时顺手把封面字节存下来",
      "数据面板的归档进度改为实时更新，长任务不再只能干等",
      "本地目录备份新增 images/ 子目录，把归档的图片字节一图一文件写出来；此前这些字节不在任何备份里",
      "JSON 导入前先预览：列出每一项会新增多少、本地已有多少，确认后才写入",
      "新增通用格式导出：收藏、关注、消失档案可导出为 CSV（带 BOM，Excel 不乱码）或 Markdown",
      "关注头像与收藏封面开始归档图片字节，防止账号注销或视频失效后被替换为占位图",
    ],
  },
  {
    date: "2026-09-13",
    version: "2.2.3",
    changes: ["修复历史记录页面的分类筛选和日期选择弹层无法显示的问题"],
  },
  {
    date: "2026-09-12",
    version: "2.2.2",
    changes: [
      "修复删除页面中下部历史记录后自动回到顶部的问题，连续删除时无需反复滚动",
      "优化历史记录页面的视觉层级与交互体验，完善加载、错误、空状态、分页和日期筛选操作",
      "历史记录页新增搜索与筛选区域折叠功能，并自动记住上次的展开状态",
      "优化数据备份页面的视觉层级与交互状态，统一本地目录、WebDAV 和 JSON 备份体验",
      "本地目录自动备份支持自由选择历史记录、音乐、收藏和合集数据，默认仅备份历史记录",
      "完善备份文件兼容性，支持恢复任意数据组合，并修复恢复出厂设置后历史页面卡在加载状态的问题",
      "恢复出厂设置改为清空业务数据和本地配置，同时保留本地备份目录授权及已有备份文件",
      "更新赞赏名单",
    ],
  },
  {
    date: "2026-09-09",
    version: "2.2.1",
    changes: [
      "移除按视频删除历史记录时的二次确认弹窗，恢复快捷删除体验",
      "修复订阅合集首次同步未发起请求、导致合集列表为空的问题，并优化本地缓存加载逻辑",
    ],
  },
  {
    date: "2026-09-08",
    version: "2.2.0",
    changes: [
      "历史记录支持在“按视频”和“按观看次数”之间切换，支持了同一视频在不同时间观看算作多条记录",
      "优化增量同步边界判断，使用观看时间水位跨页扫描，避免重看已有视频时漏记新的观看记录",
      "完善历史删除语义，可单独删除某次本地观看，并通过删除墓碑防止备份同步后旧记录复活",
      "升级 JSON、本地目录和 WebDAV 历史备份格式，完整保留多次观看记录并兼容旧版数据",
    ],
  },
  {
    date: "2026-08-20",
    version: "2.1.5",
    changes: [
      "统一将“自动/手动备份”更名为“数据备份”，并修复本地备份周期和保留份数下拉列表被裁切、无法滚动的问题",
      "统一视频时长格式，听歌搜索结果中的时长支持补齐前导零显示",
      "设置页面新增隐藏 AI 探索选项，支持控制侧边栏 AI 探索菜单的显示状态",
    ],
  },
  {
    date: "2026-08-16",
    version: "2.1.4",
    changes: [
      "优化收藏夹同步与管理：支持清空本地收藏、删除本地收藏夹，并增强全部收藏夹同步进度、失败重试及中断续传",
      "单个收藏夹触发 B 站访问风控后支持保存进度、显示冷却倒计时并从断点继续同步",
      "历史记录和收藏夹页面的主题强调色调整为粉色，统一相关弹窗与操作反馈样式",
      "修复历史记录同步循环和分页异常；WebDAV 使用删除墓碑阻止已删记录复活，并加密保存连接凭据",
      "完善 WebDAV、本地目录和 JSON 备份中心，支持选择备份数据范围并新增首次使用引导",
      "AI 语义探索支持自定义 OpenAI 兼容接口和模型，并兼容流式与非流式响应",
      "增强订阅合集、云同步、恢复出厂设置及听歌登录态等功能的稳定性",
    ],
  },
  {
    date: "2026-08-04",
    version: "2.1.3",
    changes: ["修复同步历史记录一直卡在同步进行中的bug"],
  },
  {
    date: "2026-08-03",
    version: "2.1.2",
    changes: [
      "设置页面新增历史记录本地自动备份：支持选择备份目录、设置备份周期和保留份数，并可随时立即备份",
    ],
  },
  {
    date: "2026-08-03",
    version: "2.1.1",
    changes: ["优化数据备份提醒：改为每 7 天显示一次，并支持在弹窗中直接导出历史记录 JSON"],
  },
  {
    date: "2026-08-02",
    version: "2.1.0",
    changes: [
      "精简同步状态界面，优化历史记录同步响应处理",
      "历史记录页面新增手动增量/全量同步，并将加载方式和每行列数整合至视图设置",
      "收藏夹支持按文件夹手动增量/全量同步",
      "增强 IndexedDB 存储保护，新增存储状态、容量与写入异常提示",
      "收藏夹支持一键增量/全量同步全部文件夹，并展示各文件夹同步结果",
      "默认关闭“B站删除记录时同步删除本地记录”，降低本地历史记录误删风险",
      "后台同步去掉自动同步收藏夹的逻辑",
      "定期弹出数据备份提示，提醒用户备份历史记录，防止丢失",
    ],
  },
  {
    date: "2026-07-20",
    version: "2.0.0",
    changes: [
      "历史记录页面支持分页加载和下拉加载，支持切换",
      "新增订阅合集管理",
      "优化webdav数据管理",
    ],
  },
  {
    date: "2026-07-08",
    version: "1.9.9",
    changes: [
      "增加赞赏名单",
      "为 DNR 规则 8 增加 initiatorDomains 限制发起方, 避免误伤 www 页搜索 API",
      "设置页增加自动同步收藏夹控制开关，开启以后插件才会在后台定时自动同步收藏夹数据",
    ],
  },
  {
    date: "2026-05-03",
    version: "1.9.8",
    changes: ["增加白天/黑夜模式", "增加更新特性的弹窗", "增加赞赏入口"],
  },
  {
    date: "2026-03-14",
    version: "1.9.7",
    changes: [
      "新增 AI语义探索 功能，输入API Key即可模糊寻找遗忘历史记录",
      "优化收藏夹同步机制为增量同步（按需重试机制），大幅减少API请求",
      "新增收藏夹界面专属深度搜索栏，支持实时检索（标题、UP主、AV/BV号等）",
      "优化标签UI：添加“已收藏”标志并重构历史徽章位置",
    ],
  },
  {
    date: "2026-03-02",
    version: "1.9.6",
    changes: ["新增WebDAV同步功能", "优化部分UI"],
  },
  {
    date: "2026-02-26",
    version: "1.9.5",
    changes: ["修复搜索音乐时搜索失败的问题"],
  },
  {
    date: "2026-02-23",
    version: "1.9.4",
    changes: [
      "修复更新插件后历史记录丢失的问题",
      "新增历史记录列数自定义调节功能",
      "修复多个TypeScript类型错误",
      "修复HMR 重载后就会复现历史记录页面无法滚动的bug",
    ],
  },
  {
    date: "2026-02-23",
    version: "1.9.3",
    changes: ["修复滚动加载更多却没有加载更多的bug", "历史记录的列数根据屏幕适配"],
  },
  {
    date: "2026-02-14",
    version: "1.9.2",
    changes: [
      "历史记录页面支持AV号搜索",
      "新增日期选择模式（范围选择/单日点击）",
      "修复切换筛选时无法刷新的问题",
      "添加观看进度显示",
      "添加搜索选项选择",
    ],
  },
  {
    date: "2026-02-05",
    version: "1.9.1",
    changes: [
      "历史记录搜索支持BV号搜索",
      "优化部分UI",
      "新增可隐藏并禁用侧边栏功能",
      "新增可视化同步进度条",
    ],
  },
  {
    date: "2026-02-02",
    version: "1.9.0beta",
    changes: [
      "历史记录支持按类型筛选",
      "收藏夹支持自动清理已取消收藏的内容",
      "收藏夹支持保留已失效视频的元数据",
      "收藏夹增加分页功能",
      "优化UI界面",
    ],
  },
  {
    date: "2025-11-10",
    version: "1.8.8",
    changes: ["同步删除：插件 -> B站, 不需要打开b站标签页"],
  },
  {
    date: "2025-10-22",
    version: "1.8.7",
    changes: ["修复播放模式的bug"],
  },
  {
    date: "2025-10-21",
    version: "1.8.6",
    changes: ["听歌页面增加随机播放和单曲循环功能"],
  },
  {
    date: "2025-10-16",
    version: "1.8.5",
    changes: ["修复了部分歌不能听的问题"],
  },
  {
    date: "2025-09-18",
    version: "1.8.4",
    changes: ["修复了部分歌不能听的问题"],
  },
  {
    date: "2025-09-16",
    version: "1.8.3",
    changes: ["修复了不能上传b站视频的bug"],
  },
  {
    date: "2025-09-14",
    version: "1.8.0",
    changes: ["增加听歌功能，超级棒！！！"],
  },
  {
    date: "2025-07-09",
    version: "1.7.2",
    changes: [
      "支持在B站网页端删除历史记录时同步删除插件历史记录",
      "修复刷新按钮不刷新总记录数的bug",
    ],
  },
  {
    date: "2025-06-28",
    version: "1.7.1",
    changes: ["优化云同步功能(正式启用)", "显示历史记录总数", "优化关于和反馈页面"],
  },
  {
    date: "2025-06-15",
    version: "1.7.0",
    changes: ["增加云同步功能(测试阶段)", "pop中可选择增量同步或者全量同步", "优化菜单项"],
  },
  {
    date: "2025-05-30",
    version: "1.6.2",
    changes: ["修复了旧版本专栏的跳转", "间隔时间可以手动输入"],
  },
  {
    date: "2025-05-28",
    version: "1.6.1",
    changes: ["日期选择增加+、-按钮"],
  },
  {
    date: "2025-05-24",
    version: "1.6.0",
    changes: ["代码开源", "增加设置自动同步时间间隔功能"],
  },
  {
    date: "2025-05-22",
    version: "1.5.0",
    changes: ["修改导出功能，增加导入功能"],
  },
  {
    date: "2025-05-18",
    version: "1.4.2",
    changes: ["修复了打开浏览器历史页面跳转到插件页面的问题"],
  },
  {
    date: "2025-05-18",
    version: "1.4.1",
    changes: ["修复了1.4.0版本引入的视频跳转的bug"],
  },
  {
    date: "2025-05-18",
    version: "1.4.0",
    changes: ["修复了番剧和课堂的跳转", "侧边栏添加了更新日志和反馈"],
  },
] as const;
