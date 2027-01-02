/**
 * Tiny promise wrapper around IndexedDB for the few things too big or too structured for localStorage
 * (today: Coach chats). One database, one object store per kind of record, keyed by `id`.
 */
export const IDB_NAME = "kaffe";
export const IDB_VERSION = 1;

/** Every object store in the database. Backup reads and restores each of these. */
export const IDB_STORES = ["coachChats"] as const;
export type IdbStore = (typeof IDB_STORES)[number];

export function idbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

let opening: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!idbAvailable()) return Promise.reject(new Error("IndexedDB is not available"));
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        for (const name of IDB_STORES) {
          if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
      req.onblocked = () => reject(new Error("IndexedDB open blocked"));
    }).catch((e) => {
      opening = null;
      throw e;
    });
  }
  return opening;
}

/** Close the cached connection (tests that delete the database, or a version change). */
export async function idbClose(): Promise<void> {
  if (!opening) return;
  const p = opening;
  opening = null;
  try {
    (await p).close();
  } catch {
    /* never opened */
  }
}

async function run<T>(store: IdbStore, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let req: IDBRequest<T> | void;
    try {
      req = work(tx.objectStore(store));
    } catch (e) {
      // What was already asked for (a clear, some puts) must not be committed.
      tx.abort();
      reject(e);
      return;
    }
    tx.oncomplete = () => resolve(req ? (req.result as T) : undefined);
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export const idbGet = <T>(store: IdbStore, id: string) => run<T>(store, "readonly", (s) => s.get(id));
export const idbPut = (store: IdbStore, value: object) => run(store, "readwrite", (s) => void s.put(value)).then(() => undefined);
export const idbDelete = (store: IdbStore, id: string) => run(store, "readwrite", (s) => void s.delete(id)).then(() => undefined);
export const idbClear = (store: IdbStore) => run(store, "readwrite", (s) => void s.clear()).then(() => undefined);
export async function idbGetAll<T>(store: IdbStore): Promise<T[]> {
  return ((await run<T[]>(store, "readonly", (s) => s.getAll())) ?? []) as T[];
}

/**
 * Read one record and write it back in one transaction. A record that is not there is not created; `change`
 * returning null deletes it. Returns what was stored.
 */
export async function idbChange<T extends object>(store: IdbStore, id: string, change: (have: T) => T | null): Promise<T | undefined> {
  let stored: T | undefined;
  await run(store, "readwrite", (s) => {
    const req = s.get(id);
    req.onsuccess = () => {
      if (!req.result) return;
      const next = change(req.result as T);
      if (next) s.put((stored = next));
      else s.delete(id);
    };
  });
  return stored;
}

export const idbDeleteMany = (store: IdbStore, ids: string[]) =>
  run(store, "readwrite", (s) => ids.forEach((id) => void s.delete(id))).then(() => undefined);

/** Write many records in one transaction (all or none). `clear` empties the store first, in the same transaction. */
export async function idbPutMany(store: IdbStore, values: object[], clear = false): Promise<void> {
  await run(store, "readwrite", (s) => {
    if (clear) s.clear();
    for (const v of values) s.put(v);
  });
}

/**
 * Read a whole store and write records back in one transaction, so nothing another tab stores in between is lost.
 * `change` gets what is stored and returns the records to put; if it or a write throws, the store stays as it was.
 */
export async function idbUpdate<T>(store: IdbStore, change: (have: T[]) => object[]): Promise<void> {
  await run(store, "readwrite", (s) => {
    const all = s.getAll();
    all.onsuccess = () => {
      for (const v of change(all.result as T[])) s.put(v);
    };
  });
}
