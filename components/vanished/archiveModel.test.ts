import { describe, expect, it } from "vitest";
import { sortCollectionArchives, sortVanishArchiveItems } from "./archiveModel";
import type { CollectionArchive, VanishArchiveItem } from "../../utils/types";

const makeArchiveItem = (
  sourceId: string,
  patch: Partial<VanishArchiveItem> & { pubtime?: number; fav_time?: number } = {},
): VanishArchiveItem => {
  const { pubtime, fav_time, ...rest } = patch;
  return {
    id: `favorite:${sourceId}`,
    kind: "favorite",
    source: "favorites",
    sourceId,
    title: `条目 ${sourceId}`,
    cover: "",
    reason: "unknown",
    vanishedAt: 1_000,
    item: pubtime || fav_time ? { pubtime, fav_time } : {},
    ...rest,
  } as VanishArchiveItem;
};

const makeCollectionArchive = (
  id: number,
  title: string,
  archivedAt: number,
): CollectionArchive => ({
  id,
  title,
  cover: "",
  intro: "",
  ctime: 0,
  mtime: 0,
  media_count: 0,
  upper: { mid: 1, name: "UP", face: "" },
  index: id,
  reason: "collection_gone",
  archivedAt,
  resourceCount: 0,
  lastSyncedMediaCount: 0,
});

describe("sortVanishArchiveItems", () => {
  const items = [
    makeArchiveItem("1", { pubtime: 100, vanishedAt: 1_000 }),
    makeArchiveItem("2", { pubtime: 300, vanishedAt: 2_000 }),
    makeArchiveItem("3", { vanishedAt: 3_000 }),
  ];

  it("发布时间新→旧/旧→新按卡片显示时间排，时间未知的沉底", () => {
    expect(sortVanishArchiveItems(items, "pubtime_desc").map((item) => item.sourceId)).toEqual([
      "2",
      "1",
      "3",
    ]);
    expect(sortVanishArchiveItems(items, "pubtime_asc").map((item) => item.sourceId)).toEqual([
      "1",
      "2",
      "3",
    ]);
    // 不改动入参
    expect(items.map((item) => item.sourceId)).toEqual(["1", "2", "3"]);
  });

  it("都没有内容时间时（如关注类档案）退回归档时间，并跟随升/降序", () => {
    const following = [
      makeArchiveItem("1", { kind: "following", source: "following", vanishedAt: 1_000 }),
      makeArchiveItem("2", { kind: "following", source: "following", vanishedAt: 3_000 }),
      makeArchiveItem("3", { kind: "following", source: "following", vanishedAt: 2_000 }),
    ];
    expect(sortVanishArchiveItems(following, "pubtime_desc").map((item) => item.sourceId)).toEqual([
      "2",
      "3",
      "1",
    ]);
    expect(sortVanishArchiveItems(following, "pubtime_asc").map((item) => item.sourceId)).toEqual([
      "1",
      "3",
      "2",
    ]);
  });

  it("最近消失/最早消失按消失时间排，标题排序忽略首尾空白", () => {
    const list = [
      makeArchiveItem("b", { title: "  charlie  ", vanishedAt: 2_000 }),
      makeArchiveItem("a", { title: "alpha", vanishedAt: 3_000 }),
      makeArchiveItem("c", { title: "   ", vanishedAt: 1_000 }),
    ];
    expect(sortVanishArchiveItems(list, "vanished_desc").map((item) => item.sourceId)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(sortVanishArchiveItems(list, "vanished_asc").map((item) => item.sourceId)).toEqual([
      "c",
      "b",
      "a",
    ]);
    // 空标题显示为「（标题未知）」，不能再拿隐藏 sourceId 插进 A-Z 中间
    const titled = [
      makeArchiveItem("a", { title: "zeta" }),
      makeArchiveItem("z", { title: "alpha" }),
      makeArchiveItem("b", { title: "   " }),
    ];
    expect(sortVanishArchiveItems(titled, "title_asc").map((item) => item.sourceId)).toEqual([
      "b",
      "z",
      "a",
    ]);
  });

  it("消失时间并列时，次键方向跟随升/降序", () => {
    const items = [
      makeArchiveItem("newer-display", { pubtime: 300, vanishedAt: 2_000 }),
      makeArchiveItem("older-display", { pubtime: 100, vanishedAt: 2_000 }),
    ];
    expect(sortVanishArchiveItems(items, "vanished_desc").map((item) => item.sourceId)).toEqual([
      "newer-display",
      "older-display",
    ]);
    expect(sortVanishArchiveItems(items, "vanished_asc").map((item) => item.sourceId)).toEqual([
      "older-display",
      "newer-display",
    ]);
  });

  it("标题排序可使用与卡片一致的显示名解析器", () => {
    const items = [
      makeArchiveItem("1", { kind: "following", source: "following", title: "旧昵称" }),
      makeArchiveItem("2", { kind: "following", source: "following", title: "旧昵称 B" }),
    ];
    const byCardName: Record<string, string> = {
      "1": "zeta 卡片名",
      "2": "alpha 卡片名",
    };
    expect(
      sortVanishArchiveItems(items, "title_asc", (item) => byCardName[item.sourceId]).map(
        (item) => item.sourceId,
      ),
    ).toEqual(["2", "1"]);
  });
});

describe("sortCollectionArchives", () => {
  const archives = [
    makeCollectionArchive(1, "charlie", 1_000),
    makeCollectionArchive(2, "alpha", 3_000),
    makeCollectionArchive(3, "bravo", 2_000),
  ];

  it("标题排序按合集标题排", () => {
    expect(sortCollectionArchives(archives, "title_asc").map((item) => item.id)).toEqual([2, 3, 1]);
  });

  it("时间排序按卡片显示的归档时间排，升降序都生效", () => {
    expect(sortCollectionArchives(archives, "pubtime_desc").map((item) => item.id)).toEqual([
      2, 3, 1,
    ]);
    expect(sortCollectionArchives(archives, "vanished_asc").map((item) => item.id)).toEqual([
      1, 3, 2,
    ]);
    expect(archives.map((item) => item.id)).toEqual([1, 2, 3]);
  });
});
