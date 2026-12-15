import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { DEFAULT_WEBDAV_SYNC_ITEMS } from "../utils/constants";
import { mergeArchiveWithLegacy } from "../utils/vanishArchive";
import type {
  AssetRecord,
  CollectionArchive,
  FavoriteFolder,
  FavoriteResource,
  FollowingEvent,
  FollowingItem,
  FormerNameRecord,
  HistoryEvent,
  HistoryItem,
  HistoryTombstone,
  IgnoredInteraction,
  InteractionItem,
  SubscribedCollection,
  SubscribedCollectionResource,
  VanishArchiveItem,
  VanishedFavResource,
} from "../utils/types";

const memoryStorage = new Map<string, unknown>();
const blockedFetch = vi.fn(async () => {
  throw new Error("Network access is disabled");
});
const databaseConnections = new Set<IDBDatabase>();

const installMemoryEnvironment = (factory: IDBFactory): void => {
  const openDatabase = factory.open.bind(factory);
  vi.spyOn(factory, "open").mockImplementation((name, version) => {
    const request = openDatabase(name, version);
    request.addEventListener("success", () => databaseConnections.add(request.result));
    return request;
  });
  vi.stubGlobal("indexedDB", factory);
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: memoryStorage.get(key) }),
        set: async (values: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(values)) memoryStorage.set(key, value);
        },
        remove: async (key: string) => memoryStorage.delete(key),
      },
    },
    permissions: { contains: async () => false },
  });
  vi.stubGlobal("fetch", blockedFetch);
};

const makeHistoryItem = (
  id: number,
  business: HistoryItem["business"],
  viewAt: number,
  title: string,
  uploaded = false,
): HistoryItem => ({
  bvid: `BV${id}`,
  title,
  cover: `https://test.invalid/${id}.jpg`,
  tag_name: `tag-${id}`,
  business,
  view_at: viewAt,
  id,
  cid: `cid-${id}`,
  author_name: `author-${id}`,
  author_mid: id + 10_000,
  uri: `https://test.invalid/video/${id}`,
  uploaded,
  progress: id * 3,
  duration: id * 10,
  is_fav: id % 2 === 0,
});

const makeEvent = (item: HistoryItem, observedAt: number): HistoryEvent => {
  const { uploaded: _uploaded, ...snapshot } = item;
  return {
    ...snapshot,
    event_id: `${item.business}:${item.id}:${item.view_at}`,
    content_key: `${item.business}:${item.id}`,
    observed_at: observedAt,
    schema_version: 1,
  };
};

const historyEvents: HistoryEvent[] = [
  makeEvent(makeHistoryItem(101, "archive", 1_000, "first visit"), 11_001),
  makeEvent(makeHistoryItem(101, "archive", 2_000, "latest visit", true), 22_002),
  makeEvent(makeHistoryItem(102, "pgc", 2_100, "original title"), 22_103),
  makeEvent(makeHistoryItem(103, "article", 2_200, "article"), 22_204),
  makeEvent(makeHistoryItem(104, "article-list", 2_300, "article list"), 22_305),
  makeEvent(makeHistoryItem(105, "live", 2_400, "live"), 22_406),
  makeEvent(makeHistoryItem(106, "cheese", 2_500, "cheese"), 22_507),
  makeEvent(makeHistoryItem(107, "article", 2_600, "same-second article"), 22_608),
  makeEvent(makeHistoryItem(107, "article-list", 2_600, "same-second list"), 22_609),
];

const historyProjection: HistoryItem[] = [
  makeHistoryItem(101, "archive", 2_000, "latest visit", true),
  makeHistoryItem(102, "pgc", 2_100, "locally enriched title"),
  makeHistoryItem(103, "article", 2_200, "article"),
  makeHistoryItem(104, "article-list", 2_300, "article list"),
  makeHistoryItem(105, "live", 2_400, "live"),
  makeHistoryItem(106, "cheese", 2_500, "cheese"),
  makeHistoryItem(107, "article", 2_600, "chosen projection", true),
  makeHistoryItem(999, "archive", 2_700, "projection without an event", true),
];

const historyTombstones: HistoryTombstone[] = [
  {
    tombstone_id: "event:archive:900:9000",
    scope: "event",
    event_id: "archive:900:9000",
    deleted_through_view_at: 9_000,
    deleted_at: 90_001,
    source: "extension-ui",
  },
  {
    tombstone_id: "content:pgc:901",
    scope: "content",
    content_key: "pgc:901",
    deleted_through_view_at: 9_100,
    deleted_at: 91_001,
    source: "bilibili-page",
  },
  {
    tombstone_id: "legacy:902",
    scope: "legacy-id",
    legacy_id: 902,
    deleted_through_view_at: 9_200,
    deleted_at: 92_001,
    source: "extension-ui",
  },
];

const favoriteFolders: FavoriteFolder[] = [
  {
    id: 1,
    fid: 11,
    mid: 21,
    attr: 0,
    title: "Synthetic favorites",
    fav_state: 0,
    media_count: 1,
    index: 0,
  },
];

const favoriteResources: FavoriteResource[] = [
  {
    id: 301,
    type: 2,
    title: "Synthetic favorite",
    cover: "https://test.invalid/favorite.jpg",
    intro: "favorite intro",
    duration: 120,
    upper: { mid: 31, name: "favorite author", face: "https://test.invalid/face.jpg" },
    cnt_info: { collect: 1, play: 2, danmaku: 3 },
    link: "https://test.invalid/favorite",
    ctime: 10,
    pubtime: 20,
    fav_time: 30,
    bv_id: "BV301",
    bvid: "BV301",
    folder_id: 1,
    index: 0,
    attr: 9,
    invalidatedAt: 40,
    invalidatedKind: "removed_by_uploader",
    recoveredAt: 50,
    recoverySource: "local_history",
    titleGuessed: true,
    page: 1,
    pages: [{ title: "page one", page: 1, duration: 120 }],
    coverAssetId: "cover:synthetic-favorite",
  },
];

const subscribedCollections: SubscribedCollection[] = [
  {
    id: 401,
    mid: 41,
    title: "Synthetic collection",
    cover: "https://test.invalid/collection.jpg",
    intro: "collection intro",
    ctime: 10,
    mtime: 20,
    media_count: 1,
    upper: { mid: 42, name: "collection author", face: "https://test.invalid/author.jpg" },
    index: 0,
    localRestore: true,
  },
];

const subscribedCollectionResources: SubscribedCollectionResource[] = [
  {
    id: "collection-video-1",
    collection_id: 401,
    aid: 402,
    bvid: "BV402",
    title: "Synthetic collection video",
    cover: "https://test.invalid/collection-video.jpg",
    coverAssetId: "cover:collection-video",
    duration: 140,
    author_name: "resource author",
    author_mid: 43,
    pubdate: 50,
    index: 0,
    attr: 1,
    invalidatedKind: "removed_by_other",
    invalidatedAt: 60,
  },
];

const collectionArchives: CollectionArchive[] = [
  {
    id: 403,
    title: "Deleted collection",
    cover: "https://test.invalid/deleted-collection.jpg",
    intro: "archive intro",
    ctime: 10,
    mtime: 20,
    media_count: 3,
    upper: { mid: 44, name: "archived author", face: "https://test.invalid/archived.jpg" },
    index: 2,
    reason: "collection_gone",
    archivedAt: 70,
    deletedAt: 80,
    resourceCount: 3,
    lastSyncedMediaCount: 4,
  },
];

const following: FollowingItem[] = [
  {
    mid: 501,
    name: "Synthetic creator",
    face: "https://test.invalid/creator.jpg",
    avatarSourceUrl: "https://test.invalid/creator-original.jpg",
    avatarAssetId: "avatar:501",
    sign: "creator sign",
    mtime: 10,
    attribute: 2,
    special: 1,
    officialVerifyDesc: "verified",
    status: "unfollowed",
    firstSeenAt: 20,
    lastSeenAt: 30,
    lastSeenInSyncAt: 31,
    unfollowedDetectedAt: 32,
    goneDetectedAt: 33,
    nameHistory: [{ name: "Old creator", seenAt: 21 }],
    nameSource: "local_backfill",
    thirdPartyNames: ["Former creator"],
    thirdPartyQueriedAt: 34,
    formerNameDisplayIndex: 0,
  },
];

const formerNames: FormerNameRecord[] = [
  { mid: 501, names: ["Former creator"], queriedAt: 34, displayIndex: 0, updatedAt: 35 },
  { mid: 502, names: ["Unfollowed creator"], queriedAt: 36, displayIndex: 0, updatedAt: 37 },
];

const followingEvents: FollowingEvent[] = [
  {
    event_id: "renamed:501:2026-01-01",
    type: "renamed",
    mid: 501,
    day: "2026-01-01",
    occurred_at: 38,
    name: "Synthetic creator",
    previous_name: "Old creator",
  },
];

const vanishedFavorite: VanishedFavResource = {
  ...favoriteResources[0],
  id: 302,
  title: "Vanished favorite",
  bvid: "BV302",
  bv_id: "BV302",
  vanishedAt: 90,
  vanishReason: "content_deleted",
  probeAttemptedAt: 91,
  probeError: "synthetic probe error",
  lastKnownTitle: "Last known favorite title",
  lastKnownCover: "https://test.invalid/last-known.jpg",
};

const vanishArchive: VanishArchiveItem[] = [
  {
    id: "collection:collection-video-2",
    kind: "collection",
    source: "collections",
    sourceId: "collection-video-2",
    title: "Vanished collection item",
    cover: "https://test.invalid/vanished-collection.jpg",
    coverAssetId: "cover:vanished-collection",
    bvid: "BV404",
    aid: 404,
    authorName: "vanished author",
    authorMid: 45,
    duration: 100,
    reason: "collection_removed",
    vanishedAt: 92,
    probeAttemptedAt: 93,
    probeError: "offline",
    invalidationUnproven: true,
    item: { id: "collection-video-2", detail: "synthetic snapshot" },
  },
];

const interactions: InteractionItem[] = [
  {
    id: "coin:BV601",
    type: "coin",
    bvid: "BV601",
    aid: 601,
    title: "Synthetic coin",
    firstTitle: "First synthetic coin title",
    cover: "https://test.invalid/coin.jpg",
    coverAssetId: "cover:coin",
    duration: 200,
    authorName: "coin author",
    authorMid: 602,
    pubdate: 10,
    interactedAt: 20,
    interactedAtExact: true,
    caughtInBaseline: true,
    listRank: 3,
    coins: 2,
    state: "content_hidden",
    firstSeenAt: 30,
    lastSeenAt: 40,
    lastSeenOnlineAt: 41,
    unlistedDetectedAt: 42,
    endedDetectedAt: 43,
    probeAttemptedAt: 44,
    probeError: "synthetic interaction probe error",
  },
];

const ignoredInteractions: IgnoredInteraction[] = [
  {
    id: "like:BV701",
    type: "like",
    bvid: "BV701",
    title: "Ignored synthetic like",
    authorName: "ignored author",
    state: "listed",
    ignoredAt: 50,
  },
];

const assetRecords: AssetRecord[] = [
  {
    id: "cover:synthetic-favorite",
    kind: "cover",
    mimeType: "image/png",
    blob: new Blob(["synthetic image bytes"], { type: "image/png" }),
    sourceUrl: "https://test.invalid/asset.png",
    createdAt: 60,
  },
];

const syntheticStores: Record<string, unknown[]> = {
  history: historyProjection,
  historyEvents,
  historyTombstones,
  favFolders: favoriteFolders,
  favResources: favoriteResources,
  subscribedCollections,
  subscribedCollectionResources,
  collectionArchives,
  following,
  formerNames,
  followingEvents,
  vanishedFavResources: [vanishedFavorite],
  vanishArchive,
  interactions,
  ignoredInteractions,
  assets: assetRecords,
};

const seedDatabase = async (
  database: IDBDatabase,
  stores: Record<string, unknown[]>,
): Promise<void> => {
  const storeNames = Object.keys(stores);
  const transaction = database.transaction(storeNames, "readwrite");
  for (const [storeName, records] of Object.entries(stores)) {
    const store = transaction.objectStore(storeName);
    for (const record of records) store.put(record);
  }
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};

const canonicalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => [key, canonicalize(entry)]),
  );
};

const canonicalRows = (rows: unknown[]): string[] =>
  rows.map((row) => JSON.stringify(canonicalize(row))).sort();

afterEach(() => {
  const networkCalls = blockedFetch.mock.calls.length;
  for (const connection of databaseConnections) connection.close();
  databaseConnections.clear();
  blockedFetch.mockClear();
  memoryStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
  expect(networkCalls).toBe(0);
});

describe("V3 JSON backup restore with isolated IndexedDB", () => {
  it("round-trips the exported history and every included data category", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const sourceDb = await import("../utils/db");
    await seedDatabase(await sourceDb.openDB(), syntheticStores);

    const { buildHistoryBackupJson } = await import("../utils/localHistoryBackup");
    const { json } = await buildHistoryBackupJson(DEFAULT_WEBDAV_SYNC_ITEMS);
    const payload = JSON.parse(json) as Record<string, unknown>;

    expect(payload.formatVersion).toBe(3);
    expect(payload).not.toHaveProperty("history");
    expect(payload).not.toHaveProperty("assets");
    expect(payload).not.toHaveProperty("likedMusic");
    expect(payload).not.toHaveProperty("settings");

    const sourceFollowing = await sourceDb.getAllFollowing();
    expect(canonicalRows(payload.following as unknown[])).toEqual(canonicalRows(sourceFollowing));
    (await sourceDb.openDB()).close();
    memoryStorage.clear();
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const destinationDb = await import("../utils/db");
    const { restoreBackupPayload } = await import("../utils/backupRestore");
    const importResult = await restoreBackupPayload(payload);

    expect(importResult.recognized).toBe(true);
    expect(importResult.merged).toBeGreaterThan(0);

    const actualHistory = await destinationDb.getAllHistory();
    const actualEvents = await destinationDb.getAllHistoryEvents();
    const actualTombstones = await destinationDb.getAllHistoryTombstones();
    expect(canonicalRows(actualHistory)).toEqual(canonicalRows(historyProjection));
    expect(canonicalRows(actualEvents)).toEqual(canonicalRows(historyEvents));
    expect(canonicalRows(actualTombstones)).toEqual(
      canonicalRows(historyTombstones.map((item) => ({ ...item, source: "import" }))),
    );

    expect(canonicalRows(await destinationDb.getAllFavFolders())).toEqual(
      canonicalRows(favoriteFolders),
    );
    expect(canonicalRows(await destinationDb.getAllFavResources())).toEqual(
      canonicalRows(favoriteResources),
    );
    expect(canonicalRows(await destinationDb.getAllSubscribedCollections())).toEqual(
      canonicalRows(subscribedCollections),
    );
    expect(canonicalRows(await destinationDb.getAllSubscribedCollectionResources())).toEqual(
      canonicalRows(subscribedCollectionResources),
    );
    expect(canonicalRows(await destinationDb.getAllCollectionArchives(true))).toEqual(
      canonicalRows(collectionArchives),
    );
    expect(canonicalRows(await destinationDb.getAllFollowing())).toEqual(
      canonicalRows(sourceFollowing),
    );
    expect(
      canonicalRows(
        (await destinationDb.getAllFormerNames()).map(({ updatedAt: _updatedAt, ...item }) => item),
      ),
    ).toEqual(canonicalRows(formerNames.map(({ updatedAt: _updatedAt, ...item }) => item)));
    expect(canonicalRows(await destinationDb.getAllFollowingEvents())).toEqual(
      canonicalRows(followingEvents),
    );
    expect(canonicalRows(await destinationDb.getAllVanishedFavResources())).toEqual(
      canonicalRows([vanishedFavorite]),
    );
    expect(canonicalRows(await destinationDb.getAllVanishArchive())).toEqual(
      canonicalRows(mergeArchiveWithLegacy(vanishArchive, [vanishedFavorite])),
    );
    expect(canonicalRows(await destinationDb.getAllInteractions())).toEqual(
      canonicalRows(interactions),
    );
    expect(canonicalRows(await destinationDb.getAllIgnoredInteractions())).toEqual(
      canonicalRows(ignoredInteractions),
    );
    expect(await destinationDb.countAssets()).toBe(0);

    await restoreBackupPayload(payload);
    expect(canonicalRows(await destinationDb.getAllHistory())).toEqual(
      canonicalRows(historyProjection),
    );
    expect(canonicalRows(await destinationDb.getAllHistoryEvents())).toEqual(
      canonicalRows(historyEvents),
    );
    expect(canonicalRows(await destinationDb.getAllVanishArchive())).toEqual(
      canonicalRows(
        mergeArchiveWithLegacy(vanishArchive, [vanishedFavorite]).map((item) => ({
          ...item,
          liveDerived: false,
        })),
      ),
    );
    expect(canonicalRows(await destinationDb.getAllIgnoredInteractions())).toEqual(
      canonicalRows(ignoredInteractions),
    );
  });

  it("applies imported deletion markers to stale events on the destination", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const staleItems = [
      makeHistoryItem(900, "archive", 9_000, "deleted exact event"),
      makeHistoryItem(901, "pgc", 9_100, "deleted content"),
      makeHistoryItem(902, "live", 9_200, "deleted legacy id"),
    ];
    const staleEvents = staleItems.map((item, index) => makeEvent(item, 100_000 + index));
    await seedDatabase(await database.openDB(), {
      history: staleItems,
      historyEvents: staleEvents,
    });

    const payload = {
      formatVersion: 3,
      historyEvents: staleEvents,
      historyTombstones,
      historyFallback: [],
      historyUploadState: [],
    };
    const { restoreBackupPayload } = await import("../utils/backupRestore");
    const importResult = await restoreBackupPayload(payload);

    expect(importResult.recognized).toBe(true);
    expect(await database.getAllHistory()).toEqual([]);
    expect(await database.getAllHistoryEvents()).toEqual([]);
  });

  it("restores a rewatch strictly after a deletion cutoff", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const oldVisit = makeHistoryItem(901, "pgc", 9_100, "deleted old visit");
    const rewatch = makeHistoryItem(901, "pgc", 9_300, "new visit after deletion");
    const payload = {
      formatVersion: 3,
      historyEvents: [makeEvent(oldVisit, 91_101), makeEvent(rewatch, 93_001)],
      historyTombstones: [historyTombstones[1]],
      historyFallback: [],
      historyUploadState: [],
    };

    await (await import("../utils/backupRestore")).restoreBackupPayload(payload);

    expect(await database.getAllHistory()).toEqual([rewatch]);
    expect(await database.getAllHistoryEvents()).toEqual([makeEvent(rewatch, 93_001)]);
  });

  it("keeps V1 array and standalone V2 history imports readable", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const restore = (await import("../utils/backupRestore")).restoreBackupPayload;
    const legacyItem = makeHistoryItem(701, "archive", 7_010, "legacy V1 row");
    const v2Event = makeEvent(
      makeHistoryItem(702, "article", 7_020, "standalone V2 event"),
      70_201,
    );

    expect(await restore([legacyItem])).toMatchObject({ recognized: true, merged: 1 });
    expect(
      await restore({ schemaVersion: 2, events: [v2Event], tombstones: [], updatedAt: 70_202 }),
    ).toMatchObject({ recognized: true, merged: 1 });
    expect((await database.getAllHistory()).map((item) => item.id).sort()).toEqual([701, 702]);
    expect((await database.getAllHistoryEvents()).find((event) => event.id === 702)).toMatchObject({
      observed_at: 70_201,
    });
  });

  it("honors a partial export while always including the ignored-interaction list", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    await seedDatabase(await database.openDB(), syntheticStores);
    const selectedItems = {
      ...DEFAULT_WEBDAV_SYNC_ITEMS,
      history: false,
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
      vanishArchive: false,
      ignoredInteractions: false,
    };

    const { buildHistoryBackupJson } = await import("../utils/localHistoryBackup");
    const { json } = await buildHistoryBackupJson(selectedItems);
    const payload = JSON.parse(json) as Record<string, unknown>;

    expect(payload.formatVersion).toBe(3);
    expect(payload.ignoredInteractions).toEqual(ignoredInteractions);
    for (const key of Object.keys(selectedItems)) {
      if (key !== "ignoredInteractions") expect(payload).not.toHaveProperty(key);
    }
  });

  it("imports the combined V2 JSON format without duplicating the latest visit", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const latest = makeHistoryItem(703, "archive", 7_030, "combined V2 latest visit");
    const earlier = makeHistoryItem(703, "archive", 7_000, "combined V2 earlier visit");
    const events = [makeEvent(earlier, 70_001), makeEvent(latest, 70_301)];
    const { restoreBackupPayload } = await import("../utils/backupRestore");

    const result = await restoreBackupPayload({
      version: "2.0",
      formatVersion: 2,
      history: [latest],
      historyEvents: events,
      historyTombstones: [],
    });

    expect(result.recognized).toBe(true);
    expect(await database.getAllHistory()).toEqual([latest]);
    expect(canonicalRows(await database.getAllHistoryEvents())).toEqual(canonicalRows(events));
  });

  it("rejects invalid or deleted fallback rows and only applies exact upload markers", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const existing = makeHistoryItem(810, "archive", 8_100, "existing unuploaded visit");
    const restored = makeHistoryItem(811, "archive", 8_110, "valid fallback");
    const uploaded = makeHistoryItem(812, "archive", 8_120, "uploaded fallback");
    await seedDatabase(await database.openDB(), { history: [existing] });
    const { restoreBackupPayload } = await import("../utils/backupRestore");

    await restoreBackupPayload({
      formatVersion: 3,
      historyEvents: [],
      historyTombstones: [historyTombstones[1]],
      historyFallback: [
        null,
        { ...restored, id: true },
        { ...restored, view_at: [8_110] },
        { ...restored, id: "811", view_at: "8110" },
        uploaded,
        makeHistoryItem(901, "pgc", 9_100, "must remain deleted"),
      ],
      historyUploadState: [
        [810, 8_099, "archive"],
        [811, 8_110, "pgc"],
        [812, 8_120, "archive"],
        [true, 8_110, "archive"],
      ],
    });

    expect(canonicalRows(await database.getAllHistory())).toEqual(
      canonicalRows([existing, restored, { ...uploaded, uploaded: true }]),
    );
    expect(await database.getAllHistoryEvents()).toEqual([]);
  });

  it("preserves newer destination history when importing an older V3 projection", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const database = await import("../utils/db");
    const newer = makeHistoryItem(801, "archive", 8_100, "newer local visit", true);
    await seedDatabase(await database.openDB(), { history: [newer] });

    const payload = {
      formatVersion: 3,
      historyEvents: [makeEvent(makeHistoryItem(801, "archive", 8_000, "older backup"), 80_001)],
      historyTombstones: [],
      historyFallback: [],
      historyUploadState: [],
    };
    await (await import("../utils/backupRestore")).restoreBackupPayload(payload);

    expect(await database.getAllHistory()).toEqual([newer]);
  });

  it("restores 44,460 synthetic content rows and 59,680 watch events", async () => {
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const sourceDb = await import("../utils/db");
    const contentCount = 44_460;
    const repeatedContentCount = 15_220;
    const largeHistory: HistoryItem[] = [];
    const largeEvents: HistoryEvent[] = [];

    for (let id = 1; id <= contentCount; id += 1) {
      const latest = makeHistoryItem(
        id,
        "archive",
        200_000 + id,
        `Synthetic video ${id}`,
        id % 7 === 0,
      );
      largeHistory.push(latest);
      largeEvents.push(makeEvent(latest, 400_000 + id));
      if (id <= repeatedContentCount) {
        const earlier = makeHistoryItem(id, "archive", 100_000 + id, `Earlier visit ${id}`);
        largeEvents.push(makeEvent(earlier, 300_000 + id));
      }
    }

    await seedDatabase(await sourceDb.openDB(), {
      history: largeHistory,
      historyEvents: largeEvents,
    });
    const selectedItems = {
      ...DEFAULT_WEBDAV_SYNC_ITEMS,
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
      vanishArchive: false,
    };

    const { buildHistoryBackupJson } = await import("../utils/localHistoryBackup");
    const { json } = await buildHistoryBackupJson(selectedItems);
    const payload = JSON.parse(json) as Record<string, unknown>;
    expect(payload.historyEvents).toHaveLength(59_680);
    expect(payload.historyFallback).toHaveLength(0);
    expect(payload.historyUploadState).toHaveLength(Math.floor(contentCount / 7));

    (await sourceDb.openDB()).close();
    memoryStorage.clear();
    installMemoryEnvironment(new IDBFactory());
    vi.resetModules();
    const destinationDb = await import("../utils/db");
    const { restoreBackupPayload } = await import("../utils/backupRestore");
    const importResult = await restoreBackupPayload(payload);

    expect(importResult.recognized).toBe(true);
    expect(await destinationDb.getTotalHistoryCount()).toBe(contentCount);
    expect(await destinationDb.getTotalHistoryCount("visit")).toBe(59_680);
    expect(canonicalRows(await destinationDb.getAllHistory())).toEqual(canonicalRows(largeHistory));
    const restoredEvents = await destinationDb.getAllHistoryEvents();
    expect(canonicalRows(restoredEvents)).toEqual(canonicalRows(largeEvents));
  }, 180_000);
});
