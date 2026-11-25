import { describe, expect, it } from "vitest";
import {
  classifyLookupHttpStatus,
  describeLookupFailure,
  isServiceWideLookupFailure,
  isSuspiciousFormerNameTarget,
  isThirdPartyServiceDown,
  parseUserMarkPayload,
  pickFormerNameCandidates,
  sanitizeFormerNames,
  summarizeLookupHttpFailure,
  THIRD_PARTY_SERVICE_DOWN_TTL_MS,
  type ThirdPartyServiceStatus,
} from "./thirdPartyNameLookup";
import type { FollowingItem } from "./types";

const NOW = 1_800_000_000_000;

const makeItem = (mid: number, patch: Partial<FollowingItem> = {}): FollowingItem => ({
  mid,
  name: `UP_${mid}`,
  face: "",
  sign: "",
  mtime: Math.floor(NOW / 1000),
  attribute: 2,
  special: 0,
  status: "following",
  firstSeenAt: NOW,
  lastSeenAt: NOW,
  nameHistory: [{ name: `UP_${mid}`, seenAt: NOW }],
  ...patch,
});

describe("sanitizeFormerNames", () => {
  it("过滤占位文案、空值、超长文本与重复项，保持原顺序", () => {
    expect(
      sanitizeFormerNames([
        " 旧名A ",
        "账号已注销",
        "",
        "旧名A",
        "x".repeat(31),
        "旧名B",
        123,
        null,
      ]),
    ).toEqual(["旧名A", "旧名B"]);
  });

  it("不是数组时返回空数组", () => {
    expect(sanitizeFormerNames(undefined)).toEqual([]);
    expect(sanitizeFormerNames("旧名")).toEqual([]);
  });
});

describe("parseUserMarkPayload", () => {
  it("正常响应取 data.hname", () => {
    const result = parseUserMarkPayload({
      code: 0,
      data: { hname: ["尚硅谷", "尚硅谷官方", "账号已注销"] },
      message: "",
    });
    expect(result.ok).toBe(true);
    expect(result.names).toEqual(["尚硅谷", "尚硅谷官方"]);
  });

  it("hname 缺失按「未收录」处理，而不是失败", () => {
    const result = parseUserMarkPayload({ code: 0, data: {} });
    expect(result).toEqual({ ok: true, names: [] });
  });

  it("code 非 0、结构异常都归一成失败并带原因", () => {
    expect(parseUserMarkPayload({ code: -1, message: "限流" }).ok).toBe(false);
    expect(parseUserMarkPayload({ code: -1, message: "限流" }).message).toBe("限流");
    expect(parseUserMarkPayload({ code: 0 }).ok).toBe(false);
    expect(parseUserMarkPayload(null).ok).toBe(false);
  });
});

describe("isSuspiciousFormerNameTarget", () => {
  it("已注销、空名字、占位文案都算可疑", () => {
    expect(isSuspiciousFormerNameTarget(makeItem(1, { status: "gone" }))).toBe(true);
    expect(isSuspiciousFormerNameTarget(makeItem(2, { name: "" }))).toBe(true);
    expect(isSuspiciousFormerNameTarget(makeItem(3, { name: "账号已注销" }))).toBe(true);
    expect(isSuspiciousFormerNameTarget(makeItem(4))).toBe(false);
  });
});

describe("失败分类与服务健康", () => {
  it("HTTP 状态映射到失败分类", () => {
    expect(classifyLookupHttpStatus(401)).toBe("blocked");
    expect(classifyLookupHttpStatus(403)).toBe("blocked");
    expect(classifyLookupHttpStatus(429)).toBe("rate_limited");
    expect(classifyLookupHttpStatus(500)).toBe("server");
    expect(classifyLookupHttpStatus(502)).toBe("server");
    expect(classifyLookupHttpStatus(404)).toBe("unknown");
  });

  it("Cloudflare 52x 会被翻译成用户能看懂的具体原因", () => {
    const body = "<title>aicu.cc | 522: Connection timed out</title> Connection timed out Error code 522";
    expect(summarizeLookupHttpFailure(522, body)).toBe("aicu.cc 源站连接超时（Cloudflare 522）");
    expect(summarizeLookupHttpFailure(503, "")).toBe("aicu.cc 服务异常（HTTP 503）");
    expect(summarizeLookupHttpFailure(429, "")).toBe("aicu.cc 请求被限流（HTTP 429）");
  });

  it("服务级失败会立刻停整批，业务错误则不会", () => {
    const base = { names: [] };
    expect(
      isServiceWideLookupFailure({ ...base, ok: false, failureKind: "timeout" }),
    ).toBe(true);
    expect(
      isServiceWideLookupFailure({ ...base, ok: false, failureKind: "server", httpStatus: 522 }),
    ).toBe(true);
    expect(
      isServiceWideLookupFailure({ ...base, ok: false, failureKind: "unknown" }),
    ).toBe(false);
  });

  it("失败文案区分未收录与服务异常", () => {
    expect(describeLookupFailure("timeout")).toBe("请求超时");
    expect(describeLookupFailure("server")).toBe("第三方服务异常");
    expect(describeLookupFailure(undefined)).toBe("查询失败");
  });

  it("服务状态只在 TTL 内算不可用", () => {
    const now = 10_000_000;
    const status: ThirdPartyServiceStatus = {
      state: "down",
      at: now - 1_000,
      reason: "HTTP 500",
      failureKind: "server",
    };
    expect(isThirdPartyServiceDown(status, now)).toBe(true);
    expect(isThirdPartyServiceDown(status, now + THIRD_PARTY_SERVICE_DOWN_TTL_MS)).toBe(false);
    expect(isThirdPartyServiceDown(null, now)).toBe(false);
  });
});

describe("pickFormerNameCandidates", () => {
  it("跳过已查询过的，可疑账号优先，并遵守上限", () => {
    const items = [
      makeItem(10),
      makeItem(20, { status: "gone" }),
      makeItem(30, { thirdPartyQueriedAt: NOW }),
      makeItem(40, { name: "" }),
      makeItem(50),
    ];

    expect(pickFormerNameCandidates(items, 10).map((item) => item.mid)).toEqual([20, 40, 10, 50]);
    expect(pickFormerNameCandidates(items, 2).map((item) => item.mid)).toEqual([20, 40]);
    expect(pickFormerNameCandidates(items, 0)).toEqual([]);
  });
});
