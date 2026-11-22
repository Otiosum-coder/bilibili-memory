import { describe, expect, it } from "vitest";
import {
  createCoalescedRefresh,
  getDashboardHistoryWindows,
  readDashboardHistoryWindow,
} from "./dashboardLoading";
import { summarizeViewCounts } from "./historyStats";

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
};

describe("getDashboardHistoryWindows", () => {
  it("近期和补充窗口没有重叠或遗漏，且共用固定的本轮时间", () => {
    const now = new Date("2026-11-19T10:00:00.999Z").getTime();
    const windows = getDashboardHistoryWindows(now);
    expect(windows.recent.to).toBe(Math.floor(now / 1000));
    expect(windows.older!.to + 1).toBe(windows.recent.from);
    expect(windows.older!.from).toBe(Math.floor((now - 365 * 86_400_000) / 1000));
    const boundary = windows.recent.from;
    const matchingWindows = [windows.recent, windows.older!].filter(
      (window) => boundary >= window.from && boundary <= window.to,
    );
    expect(matchingWindows).toHaveLength(1);
  });

  it("最大范围不超过首段时无需补充查询", () => {
    expect(getDashboardHistoryWindows(Date.now(), 90, 90).older).toBeNull();
  });
});

describe("readDashboardHistoryWindow", () => {
  const now = new Date("2026-11-19T10:00:00Z").getTime();
  const windows = getDashboardHistoryWindows(now);
  const recent = {
    business: "archive", content_key: "recent", view_at: Math.floor(now / 1000),
    author_mid: 1, author_name: "UP",
  };
  const older = {
    ...recent, content_key: "older",
    view_at: Math.floor(new Date("2026-04-01T10:00:00Z").getTime() / 1000),
  };

  it("较早记录未就绪时不发布近期小计，全年数字只发布一次", async () => {
    const olderRead = deferred();
    const published: number[] = [];
    const calls: number[][] = [];
    const pending = readDashboardHistoryWindow(windows, async (from, to) => {
      calls.push([from, to]);
      if (from === windows.recent.from) return [recent];
      await olderRead.promise;
      return [older];
    }).then((items) => { published.push(summarizeViewCounts(items, now).yearVideos); });
    await Promise.resolve();
    await Promise.resolve();
    expect(published).toEqual([]);
    expect(calls).toEqual([
      [windows.recent.from, windows.recent.to],
      [windows.older!.from, windows.older!.to],
    ]);
    olderRead.resolve();
    await pending;
    expect(published).toEqual([2]);
  });

  it("完整窗口读取失败时不把已有全年结果覆盖为近期小计", async () => {
    const error = new Error("older read failed");
    let displayedYear = 2;
    let caught: unknown;
    await readDashboardHistoryWindow(windows, async (from) => {
      if (from === windows.recent.from) return [recent];
      throw error;
    }).then((items) => {
      displayedYear = summarizeViewCounts(items, now).yearVideos;
    }).catch((failure) => { caught = failure; });
    expect(caught).toBe(error);
    expect(displayedYear).toBe(2);
  });

  it("没有较早窗口时只读取并返回一次近期记录", async () => {
    let calls = 0;
    const result = await readDashboardHistoryWindow(
      getDashboardHistoryWindows(now, 90, 90),
      async () => { calls += 1; return [recent]; },
    );
    expect(calls).toBe(1);
    expect(result).toEqual([recent]);
  });
});

describe("createCoalescedRefresh", () => {
  it("不并行扫描，读取期间的多次通知合并为一次使用最新参数的补读", async () => {
    const firstRead = deferred();
    const calls: string[] = [];
    const refresh = createCoalescedRefresh(async (label: string) => {
      calls.push(label);
      if (calls.length === 1) await firstRead.promise;
    });
    const first = refresh("initial");
    await Promise.resolve();
    expect(calls).toEqual(["initial"]);
    expect(refresh("sync finished")).toBe(first);
    expect(refresh("focused")).toBe(first);
    expect(calls).toHaveLength(1);
    firstRead.resolve();
    await first;
    expect(calls).toEqual(["initial", "focused"]);
    await refresh("later");
    expect(calls).toEqual(["initial", "focused", "later"]);
  });

  it("读取失败后仍能再次刷新", async () => {
    const error = new Error("read failed");
    let calls = 0;
    const refresh = createCoalescedRefresh(async () => {
      calls += 1;
      if (calls === 1) throw error;
    });
    let caught: unknown;
    try {
      await refresh(undefined);
    } catch (failure) {
      caught = failure;
    }
    expect(caught).toBe(error);
    await refresh(undefined);
    expect(calls).toBe(2);
  });
});
