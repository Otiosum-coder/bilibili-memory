import { isGoneName } from "./followingDiff";
import type { FollowingItem } from "./types";

/**
 * 第三方曾用名查询（aicu.cc）。
 *
 * 只有「关注列表」里的人才查，而且**只在用户主动点击时**发请求：
 * 不是定时任务、不做任意 UID 查询、不批量自动跑。返回的 `hname` 没有时间戳、
 * 顺序不保证、也可能混入占位文案，所以只作为「第三方存档」独立展示，
 * 绝不并入本地 `nameHistory` 那条带时间的时间轴。
 */

export const THIRD_PARTY_NAME_ENDPOINT = "https://api.aicu.cc/api/v4/user/getusermark";

/**
 * 单次请求超时。第三方接口经常整体宕机（实测会返回 Cloudflare 522 源站超时），
 * 所以宁可 10 秒就放弃并明确报错，也不要把整批查询拖成几十分钟。
 */
export const THIRD_PARTY_LOOKUP_TIMEOUT_MS = 10_000;

/**
 * 两次查询之间的间隔。目标是人家的第三方站点，不是 B 站官方接口：
 * 比收藏夹探测（600ms）保守得多，先按 1.5s 跑，实测有问题再调。
 */
export const THIRD_PARTY_LOOKUP_INTERVAL_MS = 1_500;

/** 单次批量最多查多少人（约 5 分钟）。跑完可再点一次继续，天然断点续查 */
export const THIRD_PARTY_LOOKUP_BATCH_LIMIT = 200;

/** 连续失败这么多次就停：接口变了/被限流了，继续打只会更糟 */
export const THIRD_PARTY_LOOKUP_MAX_CONSECUTIVE_FAILURES = 3;

/**
 * 页面判断「后台任务是不是已经死了」的阈值。
 *
 * MV3 的 Service Worker 可能被浏览器休眠/重启，任务没了但 storage 里的进度还停在
 * `running`。后台每查一个人都会刷新 `updatedAt`，所以超过这个时间没更新就按中断处理，
 * 避免页面永远卡在「查询中」。
 */
export const THIRD_PARTY_LOOKUP_STALE_MS = 60_000;

const MAX_NAME_LENGTH = 30;
const MAX_NAMES_PER_USER = 200;

/** 失败分类：只用来决定要不要重试、以及给人看什么文案，绝不写进用户数据 */
export type LookupFailureKind =
  | "timeout"
  | "network"
  | "server"
  | "rate_limited"
  | "blocked"
  | "parse"
  | "unknown";

export interface ThirdPartyLookupResult {
  ok: boolean;
  /** 清洗后的曾用名（可能是空数组：接口正常返回但未收录） */
  names: string[];
  message?: string;
  /** 失败原因分类；ok 为 true 时不设置 */
  failureKind?: LookupFailureKind;
  /** HTTP 状态码（fetch 真拿到响应时才有），用于区分 522 这类网关错误 */
  httpStatus?: number;
}

/** 连续服务型错误后记录的服务健康状态。页面据此暂停自动重试，避免一路打到底 */
export interface ThirdPartyServiceStatus {
  state: "down";
  at: number;
  reason: string;
  failureKind?: LookupFailureKind;
}

/** 服务标记为不可用后的冷却时间：到期自动允许再试 */
export const THIRD_PARTY_SERVICE_DOWN_TTL_MS = 12 * 60 * 1000;

/** HTTP 状态码 → 失败分类 */
export const classifyLookupHttpStatus = (status: number): LookupFailureKind => {
  if (status === 429) return "rate_limited";
  if (status === 401 || status === 403) return "blocked";
  if (status >= 500) return "server";
  return "unknown";
};

/**
 * 把 HTTP 失败翻译成用户能看懂的一句话。
 * 重点是 Cloudflare 52x：aicu.cc 源站挂了时返回的是 522「Connection timed out」，
 * 这不是用户数据的问题，也不值得重试。
 */
export const summarizeLookupHttpFailure = (status: number, body = ""): string => {
  const match = body.match(/Error code\s*(\d{3})/i);
  const code = match ? Number(match[1]) : status;
  const cloudflare: Record<number, string> = {
    520: "源站返回未知错误",
    521: "源站拒绝连接",
    522: "源站连接超时",
    523: "源站不可达",
    524: "源站响应超时",
    525: "SSL 握手失败",
    526: "SSL 证书无效",
    530: "源站 DNS 解析失败",
  };
  if (cloudflare[code]) return `aicu.cc ${cloudflare[code]}（Cloudflare ${code}）`;
  if (status === 429) return "aicu.cc 请求被限流（HTTP 429）";
  if (status === 401 || status === 403) return `aicu.cc 拒绝访问（HTTP ${status}）`;
  if (status >= 500) return `aicu.cc 服务异常（HTTP ${status}）`;
  return `aicu.cc 返回 HTTP ${status}`;
};

/**
 * 这个失败是否说明“再查下一个用户也没意义”。
 * 超时/网络不可达/52x/限流/被拦截/响应不是 JSON，都直接停整批，避免 200 个人 × 10 秒。
 */
export const isServiceWideLookupFailure = (result: ThirdPartyLookupResult): boolean =>
  !result.ok &&
  (result.failureKind === "timeout" ||
    result.failureKind === "network" ||
    result.failureKind === "blocked" ||
    result.failureKind === "rate_limited" ||
    result.failureKind === "parse" ||
    (typeof result.httpStatus === "number" && result.httpStatus >= 500));

/** 失败分类 → 给人看的短文案 */
export const describeLookupFailure = (kind?: LookupFailureKind): string => {
  switch (kind) {
    case "timeout":
      return "请求超时";
    case "network":
      return "网络无法连接";
    case "server":
      return "第三方服务异常";
    case "rate_limited":
      return "查询被限流";
    case "blocked":
      return "请求被拦截";
    case "parse":
      return "响应格式异常";
    default:
      return "查询失败";
  }
};

/** 服务状态是否仍在“不可用”冷却期内 */
export const isThirdPartyServiceDown = (
  status: ThirdPartyServiceStatus | null | undefined,
  now: number = Date.now(),
): boolean =>
  Boolean(status && status.state === "down" && now - status.at < THIRD_PARTY_SERVICE_DOWN_TTL_MS);

export interface FormerNameBatchResult {
  /** 关注总数 */
  scanned: number;
  /** 本轮计划查询的人数 */
  total: number;
  /** 本轮实际完成的人数 */
  done: number;
  /** 其中查到曾用名的人数 */
  found: number;
  /** 请求失败的人数（不写 `thirdPartyQueriedAt`，下次还能重试） */
  failed: number;
  cancelled: boolean;
  /** 本轮最后一次失败的原因分类（用于文案与健康判断） */
  failureKind?: LookupFailureKind;
  /** 是否因为服务级错误而提前暂停（页面据此用错误样式提示，而不是成功提示） */
  serviceUnavailable?: boolean;
  /** 服务级失败的具体原因，直接展示给用户 */
  serviceReason?: string;
}

export type FormerNameLookupStatus = "running" | "completed" | "cancelled" | "failed";

/** 页面轮询这个结构来显示「已查 X / 共 Y」 */
export interface FormerNameLookupProgress {
  status: FormerNameLookupStatus;
  total: number;
  done: number;
  found: number;
  failed: number;
  startedAt: number;
  /** 最近一次心跳时间。页面据此判断任务是活着还是已经中断 */
  updatedAt: number;
  completedAt?: number;
  message?: string;
  /** 最后一次失败的原因分类 */
  failureKind?: LookupFailureKind;
  /** 最近一次失败的具体原因（进度面板与暂停提示直接展示） */
  lastError?: string;
}

/**
 * 清洗接口返回的名字：去空白、去占位文案、去超长脏数据、去重、限量。
 * 与 `buildThirdPartyNames` 的展示过滤保持一致，避免存进去的脏数据需要二次清理。
 */
export const sanitizeFormerNames = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const names: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string") continue;
    const name = value.trim();
    if (!name || name.length > MAX_NAME_LENGTH) continue;
    if (isGoneName(name)) continue;
    if (seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    if (names.length >= MAX_NAMES_PER_USER) break;
  }
  return names;
};

/**
 * 解析 `getusermark` 响应。任何结构问题都归一成 `ok: false`，绝不抛错——
 * 调用方（批量任务）需要区分「查到了」「这个账号没收录」「接口挂了」。
 */
export const parseUserMarkPayload = (payload: unknown): ThirdPartyLookupResult => {
  if (!payload || typeof payload !== "object") {
    return { ok: false, names: [], message: "响应不是对象", failureKind: "parse" };
  }
  const record = payload as Record<string, unknown>;
  const code = Number(record.code);
  if (!Number.isFinite(code) || code !== 0) {
    const message = typeof record.message === "string" && record.message ? record.message : `接口返回 code=${String(record.code)}`;
    return { ok: false, names: [], message, failureKind: "unknown" };
  }
  const data = record.data;
  if (!data || typeof data !== "object") {
    return { ok: false, names: [], message: "响应缺少 data", failureKind: "parse" };
  }
  // hname 缺失/不是数组时按「未收录」处理，而不是失败：
  // 接口对没有存档的账号也可能返回空对象。
  return { ok: true, names: sanitizeFormerNames((data as Record<string, unknown>).hname) };
};

/** 这个账号是否值得在卡片上直接给「查曾用名」入口：已注销 / 名字未知 / 占位文案 */
export const isSuspiciousFormerNameTarget = (item: FollowingItem): boolean =>
  item.status === "gone" || !item.name || isGoneName(item.name);

/**
 * 挑选本轮要查的人：
 * - 只查还没有 `thirdPartyQueriedAt` 的人（已查过的不重复请求）；
 * - 「可疑账号」（已注销 / 名字未知）排前面，普通关注排后面；
 * - 最多取 `limit` 个。
 */
export const pickFormerNameCandidates = (
  items: FollowingItem[],
  limit: number = THIRD_PARTY_LOOKUP_BATCH_LIMIT,
): FollowingItem[] => {
  const pending = items.filter((item) => !item.thirdPartyQueriedAt);
  pending.sort((left, right) => {
    const leftRank = isSuspiciousFormerNameTarget(left) ? 0 : 1;
    const rightRank = isSuspiciousFormerNameTarget(right) ? 0 : 1;
    if (leftRank !== rightRank) return leftRank - rightRank;
    return left.mid - right.mid;
  });
  return pending.slice(0, Math.max(0, Math.floor(limit)));
};

/**
 * 单次查询。永远不抛错：超时 / 网络错误 / 接口变更都归一成 `ok: false`。
 *
 * 不做自动重试：aicu.cc 一旦整体宕机（Cloudflare 522），每条重试只会把
 * 10 秒放大成 30 秒，对用户毫无帮助。失败原因会原样交给页面展示。
 */
export const fetchThirdPartyFormerNames = async (uid: number): Promise<ThirdPartyLookupResult> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), THIRD_PARTY_LOOKUP_TIMEOUT_MS);
  try {
    const response = await fetch(`${THIRD_PARTY_NAME_ENDPOINT}?uid=${encodeURIComponent(uid)}`, {
      method: "GET",
      signal: controller.signal,
    });
    const text = await response.text().catch(() => "");
    if (!response.ok) {
      return {
        ok: false,
        names: [],
        message: summarizeLookupHttpFailure(response.status, text),
        failureKind: classifyLookupHttpStatus(response.status),
        httpStatus: response.status,
      };
    }
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      // 被网关/风控拦截时常见：返回 HTML 而不是 JSON
      return {
        ok: false,
        names: [],
        message: "aicu.cc 响应不是 JSON（可能被 Cloudflare 拦截）",
        failureKind: "parse",
        httpStatus: response.status,
      };
    }
    return parseUserMarkPayload(payload);
  } catch (error) {
    const name = typeof error === "object" && error ? (error as { name?: unknown }).name : undefined;
    if (name === "AbortError") {
      return {
        ok: false,
        names: [],
        message: `aicu.cc ${Math.round(THIRD_PARTY_LOOKUP_TIMEOUT_MS / 1000)} 秒内无响应（请求超时）`,
        failureKind: "timeout",
      };
    }
    const raw = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      names: [],
      message: `无法连接 aicu.cc（${raw}）`,
      failureKind: "network",
    };
  } finally {
    clearTimeout(timer);
  }
};
