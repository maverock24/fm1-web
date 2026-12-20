import { describe, expect, it } from 'vitest';
import type {
  IdbDatabaseLike,
  IdbFactoryLike,
  IdbObjectStoreLike,
  IdbOpenRequestLike,
  IdbRequestLike,
  IdbTransactionLike,
} from './samples.ts';
import {
  createIndexedDbSampleStore,
  createMemorySampleStore,
  createSampleStore,
} from './samples.ts';

function pcmOf(values: number[]): Float32Array {
  return new Float32Array(values);
}

interface FakeIdb {
  factory: IdbFactoryLike;
  /** Raw record map per database, for injecting corrupt entries. */
  records(dbName: string): Map<string, unknown>;
}

function cloneValue(value: unknown): unknown {
  if (value === undefined) return undefined;
  return structuredClone(value);
}

function fakeIndexedDb(): FakeIdb {
  const stores = new Map<string, Map<string, unknown>>();

  function dataFor(dbName: string): Map<string, unknown> {
    let data = stores.get(dbName);
    if (data === undefined) {
      data = new Map<string, unknown>();
      stores.set(dbName, data);
    }
    return data;
  }

  function createTransaction(
    data: Map<string, unknown>,
  ): IdbTransactionLike {
    let pending = 0;
    let finished = false;
    const tx: IdbTransactionLike = {
      error: null,
      oncomplete: null,
      onerror: null,
      onabort: null,
      objectStore(name: string): IdbObjectStoreLike {
        if (name !== 'takes') throw new Error(`unknown store: ${name}`);
        return {
          put(value: unknown, key?: string): IdbRequestLike {
            return operation(() => {
              const record = cloneValue(value);
              const id =
                key ?? (record as { id?: unknown }).id;
              if (typeof id !== 'string') throw new Error('missing key');
              data.set(id, record);
              return id;
            });
          },
          get(key: string): IdbRequestLike {
            return operation(() => cloneValue(data.get(key)));
          },
          delete(key: string): IdbRequestLike {
            return operation(() => {
              data.delete(key);
              return undefined;
            });
          },
          getAll(): IdbRequestLike {
            return operation(() =>
              [...data.values()].map((value) => cloneValue(value)),
            );
          },
        };
      },
    };

    function finish(): void {
      if (finished || pending > 0) return;
      finished = true;
      queueMicrotask(() => tx.oncomplete?.());
    }

    function operation(run: () => unknown): IdbRequestLike {
      pending += 1;
      const request: IdbRequestLike = {
        result: undefined,
        error: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        try {
          request.result = run();
          request.onsuccess?.();
        } catch (err) {
          request.error = err;
          request.onerror?.();
          tx.error = err;
          tx.onerror?.();
        } finally {
          pending -= 1;
          finish();
        }
      });
      return request;
    }

    return tx;
  }

  const factory: IdbFactoryLike = {
    open(name: string): IdbOpenRequestLike {
      const request: IdbOpenRequestLike = {
        result: undefined as unknown as IdbDatabaseLike,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        const existing = stores.get(name);
        const needsUpgrade = existing === undefined;
        const data = dataFor(name);
        let hasStore = !needsUpgrade;
        const db: IdbDatabaseLike = {
          objectStoreNames: {
                  contains(storeName: string): boolean {
              return hasStore && storeName === 'takes';
            },
          },
          createObjectStore(storeName: string, options?: { keyPath?: string }): unknown {
            expect(storeName).toBe('takes');
            expect(options?.keyPath).toBe('id');
            hasStore = true;
            return {};
          },
          transaction(names: string | string[], mode?: string): IdbTransactionLike {
            expect(names).toBe('takes');
            expect(mode === 'readonly' || mode === 'readwrite').toBe(true);
            return createTransaction(data);
          },
          close(): void {},
        };
        request.result = db;
        try {
          if (needsUpgrade) request.onupgradeneeded?.();
          request.onsuccess?.();
        } catch (err) {
          request.error = err;
          request.onerror?.();
        }
      });
      return request;
    },
  };

  return {
    factory,
    records(dbName: string): Map<string, unknown> {
      return dataFor(dbName);
    },
  };
}

function rejectingFactory(): IdbFactoryLike {
  return {
    open(): IdbOpenRequestLike {
      const request: IdbOpenRequestLike = {
        result: undefined as unknown as IdbDatabaseLike,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        request.error = new Error('open blocked');
        request.onerror?.();
      });
      return request;
    },
  };
}

describe('memory sample store', () => {
  it('round-trips save, load, list and remove', async () => {
    const store = createMemorySampleStore();
    expect(store.persistent).toBe(false);

    const take = pcmOf([0.25, -0.5, 0.75, 0.125]);
    await store.save('take-1', { name: 'Kick', sampleRate: 44100, pcm: take });
    await store.save('take-2', {
      name: 'Snare',
      sampleRate: 48000,
      pcm: pcmOf([0, 1]),
    });

    const loaded = await store.load('take-1');
    expect(loaded).toBeInstanceOf(Float32Array);
    expect(Array.from(loaded ?? [])).toEqual([0.25, -0.5, 0.75, 0.125]);

    // Load returns a fresh copy, not an alias of stored or input data.
    expect(loaded).not.toBe(take);
    if (loaded !== null) loaded[0] = 99;
    take[1] = 99;
    const reloaded = await store.load('take-1');
    expect(Array.from(reloaded ?? [])).toEqual([0.25, -0.5, 0.75, 0.125]);

    const metas = await store.list();
    expect(metas).toHaveLength(2);
    const kick = metas.find((m) => m.id === 'take-1');
    expect(kick).toEqual({
      id: 'take-1',
      name: 'Kick',
      sampleRate: 44100,
      durationMs: (4 / 44100) * 1000,
      frames: 4,
    });
    for (const meta of metas) expect('pcm' in meta).toBe(false);

    await store.remove('take-1');
    expect(await store.load('take-1')).toBeNull();
    expect(await store.list()).toHaveLength(1);
    await store.remove('never-saved');
    expect(await store.load('never-saved')).toBeNull();
  });
});

describe('IndexedDB sample store', () => {
  it('round-trips Float32Array PCM through the fake factory', async () => {
    const fake = fakeIndexedDb();
    const store = await createIndexedDbSampleStore('test-db', fake.factory);
    expect(store.persistent).toBe(true);

    const values = new Float32Array(256);
    for (let i = 0; i < values.length; i += 1) {
      values[i] = Math.sin(i / 8) * 0.5;
    }
    await store.save('take-1', {
      name: 'Voice',
      sampleRate: 48000,
      pcm: values,
    });
    await store.save('take-2', {
      name: 'Clap',
      sampleRate: 44100,
      pcm: pcmOf([0.5, -0.25]),
    });

    const loaded = await store.load('take-1');
    expect(loaded).toBeInstanceOf(Float32Array);
    expect(loaded).not.toBeNull();
    expect(loaded?.length).toBe(values.length);
    expect(Array.from(loaded ?? [])).toEqual(Array.from(values));

    const metas = await store.list();
    expect(metas).toHaveLength(2);
    expect(metas).toContainEqual({
      id: 'take-1',
      name: 'Voice',
      sampleRate: 48000,
      durationMs: (256 / 48000) * 1000,
      frames: 256,
    });
    for (const meta of metas) expect('pcm' in meta).toBe(false);

    await store.remove('take-2');
    expect(await store.load('take-2')).toBeNull();
    expect(await store.load('missing')).toBeNull();
    expect(await store.list()).toHaveLength(1);
  });

  it('a reopened store over the same factory sees the stored takes', async () => {
    const fake = fakeIndexedDb();
    const first = await createIndexedDbSampleStore('persist-db', fake.factory);
    await first.save('take-1', {
      name: 'Kick',
      sampleRate: 44100,
      pcm: pcmOf([0.5, 0.25, 0.125]),
    });

    const second = await createIndexedDbSampleStore('persist-db', fake.factory);
    expect(second.persistent).toBe(true);
    const loaded = await second.load('take-1');
    expect(Array.from(loaded ?? [])).toEqual([0.5, 0.25, 0.125]);
    expect(await second.list()).toHaveLength(1);
  });

  it('corrupt or wrong-shaped records load as null and are skipped by list', async () => {
    const fake = fakeIndexedDb();
    const store = await createIndexedDbSampleStore('corrupt-db', fake.factory);
    await store.save('good', {
      name: 'Good',
      sampleRate: 44100,
      pcm: pcmOf([0.5]),
    });

    const records = fake.records('corrupt-db');
    records.set('not-object', 'garbage');
    records.set('bad-pcm', {
      id: 'bad-pcm',
      name: 'Bad',
      sampleRate: 44100,
      pcm: 'not a typed array',
    });
    records.set('bad-rate', {
      id: 'bad-rate',
      name: 'Bad',
      sampleRate: 0,
      pcm: new Float32Array([0.1]),
    });

    expect(await store.load('not-object')).toBeNull();
    expect(await store.load('bad-pcm')).toBeNull();
    expect(await store.load('bad-rate')).toBeNull();

    const metas = await store.list();
    expect(metas).toHaveLength(1);
    expect(metas[0]?.id).toBe('good');
  });

  it('rejects when the database cannot be opened', async () => {
    await expect(
      createIndexedDbSampleStore('blocked-db', rejectingFactory()),
    ).rejects.toThrow('IndexedDB open failed: open blocked');
  });
});

describe('createSampleStore', () => {
  it('falls back to memory when indexedDB is missing', async () => {
    const store = await createSampleStore(undefined);
    expect(store.persistent).toBe(false);
    await store.save('take-1', {
      name: 'Kick',
      sampleRate: 44100,
      pcm: pcmOf([0.5, -0.5]),
    });
    expect(Array.from((await store.load('take-1')) ?? [])).toEqual([
      0.5, -0.5,
    ]);
  });

  it('falls back to memory when the default global indexedDB is absent', async () => {
    expect('indexedDB' in globalThis).toBe(false);
    const store = await createSampleStore();
    expect(store.persistent).toBe(false);
    expect(await store.load('missing')).toBeNull();
  });

  it('falls back to memory for a factory that is missing or invalid', async () => {
    const store = await createSampleStore({});
    expect(store.persistent).toBe(false);
    expect(await store.list()).toEqual([]);
  });

  it('falls back to memory when opening IndexedDB rejects', async () => {
    const store = await createSampleStore(rejectingFactory());
    expect(store.persistent).toBe(false);
    await store.save('take-1', {
      name: 'Snare',
      sampleRate: 48000,
      pcm: pcmOf([0.25]),
    });
    expect(Array.from((await store.load('take-1')) ?? [])).toEqual([0.25]);
  });

  it('uses IndexedDB when the factory works', async () => {
    const fake = fakeIndexedDb();
    const store = await createSampleStore(fake.factory);
    expect(store.persistent).toBe(true);
    await store.save('take-1', {
      name: 'Kick',
      sampleRate: 44100,
      pcm: pcmOf([0.5, 0.25]),
    });
    expect(Array.from((await store.load('take-1')) ?? [])).toEqual([
      0.5, 0.25,
    ]);
  });
});
