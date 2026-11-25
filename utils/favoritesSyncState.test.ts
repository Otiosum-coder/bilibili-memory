import { describe, expect, it } from "vitest";
import {
  findFoldersNeedingAutoSync,
  findTargetsNeedingFullSync,
  resolveMismatchBadge,
  shouldAttemptAutoSync,
} from "./favoritesSyncState";

describe("收藏夹静默增量判断", () => {
  const folders = [
    { id: 1, media_count: 100 },
    { id: 2, media_count: 50 },
    { id: 3, media_count: 0 },
  ];

  it("线上增长且本地不足的收藏夹会被选中", () => {
    expect(
      findFoldersNeedingAutoSync(folders, { 1: 90, 2: 50 }, { "1": 95, "2": 50 }),
    ).toEqual([1]);
  });

  it("本地已对齐的收藏夹不重复同步", () => {
    expect(findFoldersNeedingAutoSync(folders, { 1: 100, 2: 50 }, { "1": 100, "2": 50 })).toEqual([]);
  });

  it("线上数量没变但本地不足（多半是隐藏条目）不自动同步", () => {
    expect(findFoldersNeedingAutoSync(folders, { 1: 60, 2: 50 }, { "1": 100, "2": 50 })).toEqual([]);
  });

  it("首次没有同步记录时视上次值为 0，可触发", () => {
    expect(findFoldersNeedingAutoSync(folders, { 1: 10, 2: 50 }, {})).toEqual([1]);
  });

  it("空收藏夹和非法 id 会被忽略", () => {
    expect(
      findFoldersNeedingAutoSync(
        [
          { id: 0, media_count: 10 },
          { id: 3, media_count: 0 },
        ],
        {},
        {},
      ),
    ).toEqual([]);
  });
});

describe("增量未补齐时是否自动全量", () => {
  const targets = [
    { id: 1, mediaCount: 100 },
    { id: 2, mediaCount: 50 },
  ];

  it("增量后仍不足且没试过全量 -> 需要全量", () => {
    expect(findTargetsNeedingFullSync(targets, { 1: 90, 2: 50 }, {})).toEqual([1]);
  });

  it("已补齐的不再全量", () => {
    expect(findTargetsNeedingFullSync(targets, { 1: 100, 2: 50 }, {})).toEqual([]);
  });

  it("同一数量已自动全量过就不再重跑（隐藏条目场景）", () => {
    expect(findTargetsNeedingFullSync(targets, { 1: 90, 2: 50 }, { "1": 100 })).toEqual([]);
  });

  it("线上数量增长后会重新尝试全量", () => {
    expect(
      findTargetsNeedingFullSync([{ id: 1, mediaCount: 101 }], { 1: 90 }, { "1": 100 }),
    ).toEqual([1]);
  });
});

describe("静默增量冷却", () => {
  it("从未同步过时允许触发", () => {
    expect(shouldAttemptAutoSync({ now: 1000, cooldownMs: 500 })).toBe(true);
  });

  it("冷却期内不再触发", () => {
    expect(
      shouldAttemptAutoSync({ now: 1000, lastAttemptAt: 700, cooldownMs: 500 }),
    ).toBe(false);
  });

  it("超过冷却时间后允许再次触发", () => {
    expect(
      shouldAttemptAutoSync({ now: 1300, lastAttemptAt: 700, cooldownMs: 500 }),
    ).toBe(true);
  });
});

describe("收藏夹数量角标", () => {
  it("本地已对齐时不显示角标", () => {
    expect(resolveMismatchBadge({ mediaCount: 100, localCount: 100 })).toBe("none");
  });

  it("未尝试全量时显示琥珀色待同步", () => {
    expect(resolveMismatchBadge({ mediaCount: 100, localCount: 60 })).toBe("pending");
  });

  it("全量后仍补不齐且数量一致时转灰", () => {
    expect(
      resolveMismatchBadge({
        mediaCount: 100,
        localCount: 60,
        hiddenGap: { mediaCount: 100 },
      }),
    ).toBe("hidden");
  });

  it("线上数量变化后旧的隐藏结论作废", () => {
    expect(
      resolveMismatchBadge({
        mediaCount: 120,
        localCount: 60,
        hiddenGap: { mediaCount: 100 },
      }),
    ).toBe("pending");
  });

  it("空收藏夹不显示角标", () => {
    expect(resolveMismatchBadge({ mediaCount: 0, localCount: 0 })).toBe("none");
  });
});
