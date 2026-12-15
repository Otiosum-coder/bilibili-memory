import {
  getDeletedHistoryIds,
  importCollectionArchives,
  importFavFolders,
  importFormerNames,
  importIgnoredInteractions,
  importSubscribedCollections,
  mergeHistoryBackupFallback,
  mergeHistoryV2Backup,
  smartMergeFavResources,
  smartMergeFollowing,
  smartMergeFollowingEvents,
  smartMergeHistory,
  smartMergeInteractions,
  smartMergeLikedMusic,
  smartMergeSubscribedCollectionResources,
  smartMergeVanishedFavResources,
  smartMergeVanishArchive,
  restoreHistoryBackupUploadState,
} from "./db";
import type { HistoryItem, HistoryV2Backup, LikedMusic } from "./types";

export interface BackupRestoreResult {
  recognized: boolean;
  merged: number;
  skipped: number;
}

const getArray = (payload: Record<string, unknown>, key: string): unknown[] | null =>
  Array.isArray(payload[key]) ? payload[key] : null;

export const restoreBackupPayload = async (data: unknown): Promise<BackupRestoreResult> => {
  let merged = 0;
  let skipped = 0;
  let recognized = false;
  const deletedHistoryIds = await getDeletedHistoryIds();

  if (Array.isArray(data)) {
    const first = data[0];
    if (first && typeof first === "object" && "view_at" in first) {
      const result = await smartMergeHistory(data as HistoryItem[], deletedHistoryIds);
      merged = result.merged;
      skipped = result.skipped;
      recognized = true;
    } else if (first && typeof first === "object" && "bvid" in first && "added_at" in first) {
      const result = await smartMergeLikedMusic(data as LikedMusic[]);
      merged = result.merged;
      skipped = result.skipped;
      recognized = true;
    }

    return { recognized, merged, skipped };
  }

  if (!data || typeof data !== "object") return { recognized, merged, skipped };
  const payload = data as Record<string, unknown>;
  const events = getArray(payload, "historyEvents");
  const history = getArray(payload, "history");
  const isStandaloneHistoryV2 =
    payload.schemaVersion === 2 &&
    Array.isArray(payload.events) &&
    Array.isArray(payload.tombstones);

  if (isStandaloneHistoryV2) {
    const result = await mergeHistoryV2Backup(payload as unknown as HistoryV2Backup);
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  if (events) {
    const result = await mergeHistoryV2Backup({
      schemaVersion: 2,
      events: events as HistoryV2Backup["events"],
      tombstones: (getArray(payload, "historyTombstones") ?? []) as HistoryV2Backup["tombstones"],
      updatedAt: Date.now(),
    });
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;

    if (payload.formatVersion === 3) {
      const fallback = getArray(payload, "historyFallback");
      if (fallback) {
        const fallbackResult = await mergeHistoryBackupFallback(fallback, deletedHistoryIds);
        merged += fallbackResult.merged;
        skipped += fallbackResult.skipped;
      }
      const uploadState = getArray(payload, "historyUploadState");
      if (uploadState) await restoreHistoryBackupUploadState(uploadState);
    }
  }

  if (history) {
    const result = await smartMergeHistory(history as HistoryItem[], deletedHistoryIds);
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const likedMusic = getArray(payload, "likedMusic");
  if (likedMusic) {
    const result = await smartMergeLikedMusic(likedMusic as LikedMusic[]);
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const favFolders = getArray(payload, "favFolders");
  if (favFolders) {
    await importFavFolders(favFolders as Parameters<typeof importFavFolders>[0]);
    merged += favFolders.length;
    recognized = true;
  }

  const favResources = getArray(payload, "favResources");
  if (favResources) {
    const result = await smartMergeFavResources(
      favResources as Parameters<typeof smartMergeFavResources>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const subscribedCollections = getArray(payload, "subscribedCollections");
  if (subscribedCollections) {
    await importSubscribedCollections(
      subscribedCollections as Parameters<typeof importSubscribedCollections>[0],
    );
    merged += subscribedCollections.length;
    recognized = true;
  }

  const subscribedCollectionResources = getArray(payload, "subscribedCollectionResources");
  if (subscribedCollectionResources) {
    const result = await smartMergeSubscribedCollectionResources(
      subscribedCollectionResources as Parameters<
        typeof smartMergeSubscribedCollectionResources
      >[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const collectionArchives = getArray(payload, "collectionArchives");
  if (collectionArchives) {
    const result = await importCollectionArchives(
      collectionArchives as Parameters<typeof importCollectionArchives>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const following = getArray(payload, "following");
  if (following) {
    const result = await smartMergeFollowing(
      following as Parameters<typeof smartMergeFollowing>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const formerNames = getArray(payload, "formerNames");
  if (formerNames) {
    const result = await importFormerNames(formerNames as Parameters<typeof importFormerNames>[0]);
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const followingEvents = getArray(payload, "followingEvents");
  if (followingEvents) {
    const result = await smartMergeFollowingEvents(
      followingEvents as Parameters<typeof smartMergeFollowingEvents>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const vanishedFavResources = getArray(payload, "vanishedFavResources");
  if (vanishedFavResources) {
    const result = await smartMergeVanishedFavResources(
      vanishedFavResources as Parameters<typeof smartMergeVanishedFavResources>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const interactions = getArray(payload, "interactions");
  if (interactions) {
    const result = await smartMergeInteractions(
      interactions as Parameters<typeof smartMergeInteractions>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const vanishArchive = getArray(payload, "vanishArchive");
  if (vanishArchive) {
    const result = await smartMergeVanishArchive(
      vanishArchive as Parameters<typeof smartMergeVanishArchive>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  const ignoredInteractions = getArray(payload, "ignoredInteractions");
  if (ignoredInteractions) {
    const result = await importIgnoredInteractions(
      ignoredInteractions as Parameters<typeof importIgnoredInteractions>[0],
    );
    merged += result.merged;
    skipped += result.skipped;
    recognized = true;
  }

  return { recognized, merged, skipped };
};
