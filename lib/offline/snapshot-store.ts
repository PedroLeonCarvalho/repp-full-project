// Minimal IndexedDB key/value store for read-only snapshots of server data.
// Values are structured-cloned, so Date objects survive.
const DB_NAME = "repp-offline";
const STORE = "snapshots";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = op(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveSnapshot(key: string, value: unknown): Promise<void> {
  try {
    await run("readwrite", (store) => store.put(value, key));
  } catch {
    // Snapshots are best-effort (private mode, quota, unsupported browser).
  }
}

export async function loadSnapshot<T>(key: string): Promise<T | undefined> {
  try {
    return await run<T | undefined>("readonly", (store) => store.get(key));
  } catch {
    return undefined;
  }
}

export async function clearSnapshots(): Promise<void> {
  try {
    await run("readwrite", (store) => store.clear());
  } catch {
    // ignore
  }
}
