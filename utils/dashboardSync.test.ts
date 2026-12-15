import { describe, expect, it } from "vitest";
import {
  FAVORITES_AUTO_SYNC_ENABLED,
  FAVORITES_LAST_SYNC,
  FAVORITES_SYNC_INTERVAL,
  FOLLOWING_LAST_SYNC,
  HISTORY_LAST_SYNC,
  INTERACTIONS_AUTO_SYNC_ENABLED,
  INTERACTIONS_LAST_SYNC,
  SYNC_INTERVAL,
} from "./constants";
import { buildDashboardSync } from "./dashboardSync";

describe("buildDashboardSync", () => {
  const now = new Date("2026-12-14T10:00:00").getTime();

  it("只展示非历史记录的三类同步，收起时选最近的有效时间", () => {
    const result = buildDashboardSync(
      {
        [HISTORY_LAST_SYNC]: now - 3 * 60_000,
        [SYNC_INTERVAL]: 5,
        [FOLLOWING_LAST_SYNC]: now - 60 * 60_000,
        [FAVORITES_LAST_SYNC]: now - 5 * 60_000,
        [INTERACTIONS_LAST_SYNC]: now - 30 * 60_000,
      },
      now,
      true,
      1,
    );

    expect(result.rows).toMatchObject([
      { name: "关注列表", next: now + 23 * 60 * 60_000 },
      { name: "收藏夹", next: "自动同步已关闭" },
      { name: "点赞与投币", next: now + 150 * 60_000 },
    ]);
    expect(result.upcoming).toEqual({ name: "点赞与投币", at: now + 150 * 60_000 });
  });

  it("未登录、未启用、无收藏夹和首次同步不显示虚构时间", () => {
    const values = {
      [FAVORITES_AUTO_SYNC_ENABLED]: true,
      [INTERACTIONS_AUTO_SYNC_ENABLED]: false,
    };

    const disconnected = buildDashboardSync(values, now, false, 0);
    expect(disconnected.rows).toMatchObject([
      { name: "关注列表", next: "等待登录" },
      { name: "收藏夹", next: "等待登录" },
      { name: "点赞与投币", next: "自动同步已关闭" },
    ]);

    const loggedIn = buildDashboardSync(values, now, true, 0);
    expect(loggedIn.rows).toMatchObject([
      { name: "关注列表", next: "等待首次同步" },
      { name: "收藏夹", next: "暂无收藏夹" },
      { name: "点赞与投币", next: "自动同步已关闭" },
    ]);
    expect(loggedIn.upcoming).toBeNull();
  });

  it("将未读取的收藏夹视为未知，把过期同步标为到期提醒", () => {
    const values = {
      [HISTORY_LAST_SYNC]: now - 60_000,
      [FAVORITES_AUTO_SYNC_ENABLED]: true,
      [FAVORITES_LAST_SYNC]: now,
      [FAVORITES_SYNC_INTERVAL]: 720,
    };
    const pending = buildDashboardSync(values, now, null, null);
    expect(pending.rows[1].next).toBe("读取中…");
    expect(pending.upcoming).toBeNull();
    const loaded = buildDashboardSync({ ...values, [SYNC_INTERVAL]: 0 }, now, true, 2);
    expect(loaded.upcoming).toEqual({ name: "收藏夹", at: now + 720 * 60_000 });
  });
});
