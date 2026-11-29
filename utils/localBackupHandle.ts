const LOCAL_BACKUP_DB_NAME = "bilibiliLocalBackup";
const LOCAL_BACKUP_DB_VERSION = 1;
const LOCAL_BACKUP_HANDLE_STORE = "handles";
const HISTORY_BACKUP_DIRECTORY_KEY = "historyBackupDirectory";
const LOCAL_BACKUP_DB_OPEN_TIMEOUT_MS = 10_000;
const LOCAL_BACKUP_DB_OPERATION_TIMEOUT_MS = 10_000;

const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
};

const openLocalBackupDatabase = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error: unknown, database?: IDBDatabase) => {
      if (settled) {
        database?.close();
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (error) {
        reject(error);
        return;
      }
      if (database) {
        resolve(database);
      } else {
        reject(new Error("无法打开本地备份配置"));
      }
    };
    const timer = setTimeout(() => {
      finish(new Error("打开本地备份配置数据库超时"));
    }, LOCAL_BACKUP_DB_OPEN_TIMEOUT_MS);
    const request = indexedDB.open(LOCAL_BACKUP_DB_NAME, LOCAL_BACKUP_DB_VERSION);

    request.onerror = () => finish(request.error ?? new Error("无法打开本地备份配置"));
    request.onblocked = () => finish(new Error("本地备份配置数据库被其他页面阻塞"));
    request.onsuccess = () => finish(null, request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LOCAL_BACKUP_HANDLE_STORE)) {
        db.createObjectStore(LOCAL_BACKUP_HANDLE_STORE);
      }
    };
  });
};

const runDatabaseOperation = async <T>(
  action: string,
  operation: (db: IDBDatabase) => Promise<T>,
): Promise<T> => {
  const db = await openLocalBackupDatabase();
  try {
    return await withTimeout(
      operation(db),
      LOCAL_BACKUP_DB_OPERATION_TIMEOUT_MS,
      `${action}超时，请关闭其他扩展页面后重试`,
    );
  } finally {
    db.close();
  }
};

const isDirectoryHandle = (value: unknown): value is FileSystemDirectoryHandle => {
  if (!value || typeof value !== "object") return false;
  const handle = value as Partial<FileSystemDirectoryHandle>;
  return handle.kind === "directory" && typeof handle.getFileHandle === "function";
};

export const saveLocalBackupDirectoryHandle = async (
  handle: FileSystemDirectoryHandle,
): Promise<void> => {
  await runDatabaseOperation("保存备份目录", (db) => {
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(LOCAL_BACKUP_HANDLE_STORE, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("保存备份目录失败"));
      transaction.onabort = () => reject(transaction.error ?? new Error("保存备份目录失败"));
      transaction.objectStore(LOCAL_BACKUP_HANDLE_STORE).put(handle, HISTORY_BACKUP_DIRECTORY_KEY);
    });
  });
};

export const getLocalBackupDirectoryHandle =
  async (): Promise<FileSystemDirectoryHandle | null> => {
    const value = await runDatabaseOperation<unknown>("读取备份目录", (db) => {
      return new Promise<unknown>((resolve, reject) => {
        const transaction = db.transaction(LOCAL_BACKUP_HANDLE_STORE, "readonly");
        const request = transaction
          .objectStore(LOCAL_BACKUP_HANDLE_STORE)
          .get(HISTORY_BACKUP_DIRECTORY_KEY);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("读取备份目录失败"));
        transaction.onabort = () =>
          reject(transaction.error ?? new Error("读取备份目录事务已中止"));
        transaction.onerror = () =>
          reject(transaction.error ?? new Error("读取备份目录事务失败"));
      });
    });
    return isDirectoryHandle(value) ? value : null;
  };

export const clearLocalBackupDirectoryHandle = async (): Promise<void> => {
  await runDatabaseOperation("清除备份目录", (db) => {
    return new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(LOCAL_BACKUP_HANDLE_STORE, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("清除备份目录失败"));
      transaction.onabort = () => reject(transaction.error ?? new Error("清除备份目录失败"));
      transaction.objectStore(LOCAL_BACKUP_HANDLE_STORE).delete(HISTORY_BACKUP_DIRECTORY_KEY);
    });
  });
};
