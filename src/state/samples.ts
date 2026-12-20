// PCM take storage for fm1-web: recorded takes live in IndexedDB (one record
// per take with the Float32Array PCM inline), falling back to an in-memory
// store when IndexedDB is missing or fails to open. Pure TypeScript: no
// top-level indexedDB access, no DOM lib types (the small IndexedDB surface
// used here is declared structurally), no base64 encoding, no Math.random.

const DEFAULT_DB_NAME = 'fm1web-samples';
const DB_VERSION = 1;
const STORE_NAME = 'takes';

/** Input for one recorded take. */
export interface SampleInput {
  readonly name: string;
  readonly sampleRate: number;
  readonly pcm: Float32Array;
}

/** Metadata for a stored take; list() never includes the PCM array. */
export interface SampleMeta {
  readonly id: string;
  readonly name: string;
  readonly sampleRate: number;
  readonly durationMs: number;
  readonly frames: number;
}

/** Injectable PCM take store. */
export interface SampleStore {
  /** True only when backed by a real IndexedDB database. */
  readonly persistent: boolean;
  save(id: string, sample: SampleInput): Promise<void>;
  load(id: string): Promise<Float32Array | null>;
  list(): Promise<SampleMeta[]>;
  remove(id: string): Promise<void>;
}

interface StoredSample extends SampleMeta {
  readonly pcm: Float32Array;
}

// Structural slices of the IndexedDB API so this module compiles without the
// DOM lib and tests can pass a small fake factory.
export interface IdbFactoryLike {
  open(name: string, version?: number): IdbOpenRequestLike;
}

export interface IdbOpenRequestLike {
  result: IdbDatabaseLike;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded: (() => void) | null;
}

export interface IdbDatabaseLike {
  objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string, options?: { keyPath?: string }): unknown;
  transaction(names: string | string[], mode?: string): IdbTransactionLike;
  close(): void;
}

export interface IdbTransactionLike {
  error: unknown;
  oncomplete: (() => void) | null;
  onerror: (() => void) | null;
  onabort: (() => void) | null;
  objectStore(name: string): IdbObjectStoreLike;
}

export interface IdbObjectStoreLike {
  put(value: unknown, key?: string): IdbRequestLike;
  get(key: string): IdbRequestLike;
  delete(key: string): IdbRequestLike;
  getAll(): IdbRequestLike;
}

export interface IdbRequestLike {
  result: unknown;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdbFactory(value: unknown): value is IdbFactoryLike {
  return isRecord(value) && typeof value.open === 'function';
}

// Read the global lazily so importing this module never touches indexedDB.
function globalIndexedDb(): unknown {
  return (globalThis as { indexedDB?: unknown }).indexedDB;
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (isRecord(err) && typeof err.message === 'string') return err.message;
  return err === undefined || err === null ? 'unknown error' : String(err);
}

function makeStored(
  id: string,
  name: string,
  sampleRate: number,
  pcm: Float32Array,
): StoredSample {
  const frames = pcm.length;
  return {
    id,
    name,
    sampleRate,
    durationMs: (frames / sampleRate) * 1000,
    frames,
    pcm,
  };
}

function publicMeta(meta: SampleMeta): SampleMeta {
  return {
    id: meta.id,
    name: meta.name,
    sampleRate: meta.sampleRate,
    durationMs: meta.durationMs,
    frames: meta.frames,
  };
}

// Validates a stored record and rebuilds metadata without trusting stored
// derived fields. Returns null for anything corrupt or the wrong shape.
function parseRecord(value: unknown): StoredSample | null {
  if (!isRecord(value)) return null;
  const { id, name, sampleRate, pcm } = value;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  if (
    typeof sampleRate !== 'number' ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0
  ) {
    return null;
  }
  if (!(pcm instanceof Float32Array)) return null;
  return makeStored(id, name, sampleRate, pcm);
}

/** In-memory sample store used when IndexedDB is unavailable. */
export function createMemorySampleStore(): SampleStore {
  const entries = new Map<string, StoredSample>();
  return {
    persistent: false,
    async save(id: string, sample: SampleInput): Promise<void> {
      entries.set(
        id,
        makeStored(id, sample.name, sample.sampleRate, new Float32Array(sample.pcm)),
      );
    },
    async load(id: string): Promise<Float32Array | null> {
      const entry = entries.get(id);
      if (entry === undefined) return null;
      return new Float32Array(entry.pcm);
    },
    async list(): Promise<SampleMeta[]> {
      return [...entries.values()].map(publicMeta);
    },
    async remove(id: string): Promise<void> {
      entries.delete(id);
    },
  };
}

function requestResult(request: IdbRequestLike): Promise<unknown> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error(`IndexedDB request failed: ${describeError(request.error)}`));
  });
}

function transactionDone(tx: IdbTransactionLike): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(new Error(`IndexedDB transaction failed: ${describeError(tx.error)}`));
    tx.onabort = () =>
      reject(new Error(`IndexedDB transaction aborted: ${describeError(tx.error)}`));
  });
}

function openDatabase(
  factory: IdbFactoryLike,
  dbName: string,
): Promise<IdbDatabaseLike> {
  return new Promise((resolve, reject) => {
    let request: IdbOpenRequestLike;
    try {
      request = factory.open(dbName, DB_VERSION);
    } catch (err) {
      reject(new Error(`IndexedDB open failed: ${describeError(err)}`));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error(`IndexedDB open failed: ${describeError(request.error)}`));
  });
}

function wrapDatabase(db: IdbDatabaseLike): SampleStore {
  return {
    persistent: true,
    async save(id: string, sample: SampleInput): Promise<void> {
      const record = makeStored(
        id,
        sample.name,
        sample.sampleRate,
        new Float32Array(sample.pcm),
      );
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const done = transactionDone(tx);
      const request = tx.objectStore(STORE_NAME).put(record);
      await Promise.all([requestResult(request), done]);
    },
    async load(id: string): Promise<Float32Array | null> {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get(id);
        const record = await requestResult(request);
        const parsed = parseRecord(record);
        if (parsed === null) return null;
        return new Float32Array(parsed.pcm);
      } catch {
        return null;
      }
    },
    async list(): Promise<SampleMeta[]> {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).getAll();
        const records = await requestResult(request);
        if (!Array.isArray(records)) return [];
        const metas: SampleMeta[] = [];
        for (const record of records) {
          const parsed = parseRecord(record);
          if (parsed !== null) metas.push(publicMeta(parsed));
        }
        return metas;
      } catch {
        return [];
      }
    },
    async remove(id: string): Promise<void> {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const done = transactionDone(tx);
      const request = tx.objectStore(STORE_NAME).delete(id);
      await Promise.all([requestResult(request), done]);
    },
  };
}

/**
 * Open the IndexedDB-backed store. Rejects when no factory is available or the
 * database fails to open; callers wanting a fallback should use
 * createSampleStore().
 */
export async function createIndexedDbSampleStore(
  dbName: string = DEFAULT_DB_NAME,
  factory: unknown = globalIndexedDb(),
): Promise<SampleStore> {
  if (!isIdbFactory(factory)) {
    throw new Error('IndexedDB is not available');
  }
  const db = await openDatabase(factory, dbName);
  return wrapDatabase(db);
}

/**
 * Pick IndexedDB when available, otherwise fall back to the memory store.
 * Never throws.
 */
export async function createSampleStore(
  factory: unknown = globalIndexedDb(),
): Promise<SampleStore> {
  if (!isIdbFactory(factory)) return createMemorySampleStore();
  try {
    return await createIndexedDbSampleStore(DEFAULT_DB_NAME, factory);
  } catch {
    return createMemorySampleStore();
  }
}
