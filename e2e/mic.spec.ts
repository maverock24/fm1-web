// S23 browser proof: microphone capture end to end in Chromium. Init scripts
// installed before any page script stub navigator.mediaDevices.getUserMedia,
// a fake AudioContext whose ScriptProcessorNode feeds a 440 Hz sine, and
// AudioWorkletNode whose port records the messages the real app engine sends.
// Granted: Record -> Stop -> Assign, KIT page marks the pad MIC, pressing the
// pad sends samplePlay for the take, the take lives in real IndexedDB with a
// 0.9 peak, and reload keeps the override, the MIC marker and the take. The
// unsupported context hides getUserMedia and the denied context rejects with
// NotAllowedError; neither stubs AudioContext. No real microphone is touched
// and nothing is skipped.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE_URL = 'http://localhost:5173/';
const UNSUPPORTED_TEXT = 'Microphone recording is not supported in this browser';
const DENIED_TEXT =
  'Microphone permission was denied. Allow microphone access and try again.';

interface WorkletPadMessage {
  kind?: string;
  sampleId?: string;
}

interface WorkletMessage {
  type?: string;
  id?: string;
  kit?: { pads?: WorkletPadMessage[] } | null;
}

interface StoredTakeReport {
  persistent: boolean;
  count: number;
  id: string;
  name: string;
  sampleRate: number;
  frames: number;
  peak: number;
}

declare global {
  interface Window {
    __getUserMediaCalls?: number;
    __micTrackStops?: number;
    __micBlocksEmitted?: number;
    __micContextsClosed?: number;
    __workletMessages?: WorkletMessage[];
  }
}

async function installGrantedStubs(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const track = {
      stop(): void {
        window.__micTrackStops = (window.__micTrackStops ?? 0) + 1;
      },
    };
    const stream = {
      getTracks(): (typeof track)[] {
        return [track];
      },
    };
    const existing: unknown = navigator.mediaDevices;
    const devices =
      typeof existing === 'object' && existing !== null ? existing : {};
    if (devices !== existing) {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: devices,
        configurable: true,
      });
    }
    Object.defineProperty(devices, 'getUserMedia', {
      value: (): Promise<typeof stream> => {
        window.__getUserMediaCalls = (window.__getUserMediaCalls ?? 0) + 1;
        return Promise.resolve(stream);
      },
      configurable: true,
    });

    const noopNode = {
      connect(): undefined {
        return undefined;
      },
      disconnect(): undefined {
        return undefined;
      },
    };

    type ProcessHandler = ((event: {
      inputBuffer: { getChannelData(channel: number): Float32Array };
    }) => void) | null;

    class FakeAudioContext {
      readonly sampleRate = 44100;
      readonly destination = noopNode;
      readonly audioWorklet = {
        addModule: (): Promise<void> => Promise.resolve(),
      };
      createMediaStreamSource(_stream: unknown): typeof noopNode {
        return noopNode;
      }
      createScriptProcessor(
        bufferSize: number,
        _inputs: number,
        _outputs: number,
      ): {
        connect(destination: unknown): undefined;
        disconnect(): void;
        onaudioprocess: ProcessHandler;
      } {
        const block = new Float32Array(bufferSize);
        for (let i = 0; i < block.length; i += 1) {
          block[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 44100);
        }
        const timers: ReturnType<typeof setTimeout>[] = [];
        let handler: ProcessHandler = null;
        const node = {
          connect(_destination: unknown): undefined {
            return undefined;
          },
          disconnect(): void {
            for (const timer of timers) clearTimeout(timer);
            timers.length = 0;
          },
          onaudioprocess: null as ProcessHandler,
        };
        Object.defineProperty(node, 'onaudioprocess', {
          get(): ProcessHandler {
            return handler;
          },
          set(next: ProcessHandler): void {
            handler = next;
            for (const timer of timers) clearTimeout(timer);
            timers.length = 0;
            if (typeof next !== 'function') return;
            for (let index = 0; index < 5; index += 1) {
              timers.push(
                setTimeout(() => {
                  if (handler !== next) return;
                  window.__micBlocksEmitted = (window.__micBlocksEmitted ?? 0) + 1;
                  next({
                    inputBuffer: { getChannelData: () => block },
                  });
                }, 10 * (index + 1)),
              );
            }
          },
          configurable: true,
        });
        return node;
      }
      resume(): Promise<void> {
        return Promise.resolve();
      }
      close(): Promise<void> {
        window.__micContextsClosed = (window.__micContextsClosed ?? 0) + 1;
        return Promise.resolve();
      }
    }

    class FakeAudioWorkletNode {
      readonly port: {
        onmessage: ((event: { data: unknown }) => void) | null;
        postMessage(message: WorkletMessage): void;
      };
      constructor(_context: unknown, _name: string, _options?: unknown) {
        this.port = {
          onmessage: null,
          postMessage(message: WorkletMessage): void {
            const list = window.__workletMessages ?? [];
            list.push(message);
            window.__workletMessages = list;
          },
        };
      }
      connect(_destination: unknown): undefined {
        return undefined;
      }
      disconnect(): undefined {
        return undefined;
      }
    }

    Object.defineProperty(window, 'AudioContext', {
      value: FakeAudioContext,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'webkitAudioContext', {
      value: FakeAudioContext,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'AudioWorkletNode', {
      value: FakeAudioWorkletNode,
      configurable: true,
      writable: true,
    });
  });
}

async function openKitPage(page: Page): Promise<void> {
  const lcd = page.locator('.fm1-lcd');
  for (let step = 0; step < 10; step += 1) {
    if ((await lcd.getAttribute('data-page')) === 'KIT') return;
    await page.locator('[data-control="SEL"]').click();
  }
  await expect(lcd).toHaveAttribute('data-page', 'KIT');
}

async function readStoredTake(page: Page): Promise<StoredTakeReport> {
  return page.evaluate(async (): Promise<StoredTakeReport> => {
    const samplesUrl: string = '/src/state/samples.ts';
    const mod = (await import(samplesUrl)) as {
      createSampleStore(): Promise<{
        persistent: boolean;
        list(): Promise<
          { id: string; name: string; sampleRate: number; frames: number }[]
        >;
        load(id: string): Promise<Float32Array | null>;
      }>;
    };
    const store = await mod.createSampleStore();
    const metas = await store.list();
    const meta = metas[0];
    if (meta === undefined) throw new Error('IndexedDB holds no take');
    const pcm = await store.load(meta.id);
    if (pcm === null) throw new Error(`stored PCM missing for ${meta.id}`);
    let peak = 0;
    for (let i = 0; i < pcm.length; i += 1) {
      const value = Math.abs(pcm[i]);
      if (value > peak) peak = value;
    }
    return {
      persistent: store.persistent,
      count: metas.length,
      id: meta.id,
      name: meta.name,
      sampleRate: meta.sampleRate,
      frames: pcm.length,
      peak,
    };
  });
}

async function waitForKitSamplePad(
  page: Page,
  sampleId: string,
): Promise<void> {
  await expect
    .poll(async () =>
      page.evaluate((id) => {
        const messages = window.__workletMessages ?? [];
        return messages.some(
          (message) =>
            message.type === 'kit' &&
            message.kit?.pads?.some(
              (pad) => pad.kind === 'sample' && pad.sampleId === id,
            ) === true,
        );
      }, sampleId),
    )
    .toBe(true);
}

async function pressPadAndExpectSamplePlay(
  page: Page,
  sampleId: string,
): Promise<void> {
  await page.locator('.fm1-pad-grid [data-pad="0"]').click();
  await expect
    .poll(async () =>
      page.evaluate((id) => {
        const messages = window.__workletMessages ?? [];
        return messages.some(
          (message) => message.type === 'samplePlay' && message.id === id,
        );
      }, sampleId),
    )
    .toBe(true);
}

test('granted: record, stop, assign, pad plays the take, IndexedDB survives reload', async ({
  page,
}) => {
  await installGrantedStubs(page);
  await page.goto(BASE_URL);

  // Real IndexedDB is the take store, and no capture starts before Record.
  await expect(page.locator('[data-status="mic"]')).toHaveText('IndexedDB');
  expect(await page.evaluate(() => window.__getUserMediaCalls ?? 0)).toBe(0);

  // Enable kit mode first so assigning the take later must re-send the kit
  // patch to an already-active kit (App kitChanged override re-sync path).
  await openKitPage(page);
  await expect(page.locator('.fm1-kit')).toHaveAttribute(
    'data-kit-on',
    'false',
  );
  await page.locator('[data-control="KNOB2"]').click();
  await expect(page.locator('.fm1-kit')).toHaveAttribute('data-kit-on', 'true');
  await expect(page.locator('.fm1-engine-status')).toHaveAttribute(
    'data-engine-status',
    'running',
  );

  const panel = page.locator('.fm1-mic');
  await expect(panel).toHaveAttribute('data-mic', 'idle');
  await expect(page.locator('[data-testid="mic-status"]')).toHaveText(
    'Ready to record',
  );

  await page.locator('[data-testid="mic-record"]').click();
  await expect(panel).toHaveAttribute('data-mic', 'recording');
  await expect(page.locator('[data-testid="mic-status"]')).toHaveText(
    'Recording…',
  );
  await expect(page.locator('[data-testid="mic-stop"]')).toBeEnabled();
  expect(await page.evaluate(() => window.__getUserMediaCalls ?? 0)).toBe(1);

  // The ScriptProcessor stub delivers PCM blocks to the real captureSample.
  await page.waitForFunction(() => (window.__micBlocksEmitted ?? 0) >= 2);
  await page.locator('[data-testid="mic-stop"]').click();

  await expect(panel).toHaveAttribute('data-mic', 'ready');
  await expect(page.locator('[data-testid="mic-status"]')).toHaveText('Saved');
  await expect(page.locator('[data-testid="mic-take"]')).toHaveAttribute(
    'data-mic-take',
    'Take 1',
  );
  await expect(page.locator('[data-testid="mic-assign"]')).toHaveText(
    'Assign to pad 1',
  );
  expect(await page.evaluate(() => window.__micTrackStops ?? 0)).toBe(1);
  expect(
    await page.evaluate(() => window.__micContextsClosed ?? 0),
  ).toBeGreaterThanOrEqual(1);

  // The take lands in real IndexedDB, trimmed and normalised to a 0.9 peak.
  // Wait until the sample is uploaded and a kit patch has been sent after
  // that upload, so the assign below is the only thing that can re-sync it.
  await expect
    .poll(async () => (await readStoredTake(page)).count)
    .toBe(1);
  const stored = await readStoredTake(page);
  expect(stored.persistent).toBe(true);
  expect(stored.name).toBe('Take 1');
  expect(stored.sampleRate).toBe(44100);
  expect(stored.frames).toBeGreaterThan(1000);
  expect(Math.abs(stored.peak - 0.9)).toBeLessThan(0.001);
  const sampleId = `rec-${stored.id}`;
  await expect
    .poll(async () =>
      page.evaluate((id) => {
        const messages = window.__workletMessages ?? [];
        const loadIndex = messages.findIndex(
          (message) => message.type === 'sampleLoad' && message.id === id,
        );
        return (
          loadIndex >= 0 &&
          messages
            .slice(loadIndex + 1)
            .some((message) => message.type === 'kit')
        );
      }, sampleId),
    )
    .toBe(true);

  await page.locator('[data-testid="mic-assign"]').click();
  await expect(page.locator('[data-testid="mic-assigned"]')).toHaveText(
    'Assigned to pad 1',
  );

  // KIT page marks pad 1 with MIC and the pad grid shows the take name.
  const kitPad = page.locator('.fm1-kit [data-pad="0"]');
  await expect(kitPad).toHaveAttribute('data-pad-selected', 'true');
  await expect(kitPad).toHaveAttribute('data-source', 'mic');
  await expect(kitPad.locator('[data-marker="mic"]')).toHaveText('MIC');
  const gridPad = page.locator('.fm1-pad-grid [data-pad="0"]');
  await expect(gridPad).toHaveText('Take 1');
  await expect(page.locator('[data-status="kit"]')).not.toHaveText('off');

  await waitForKitSamplePad(page, sampleId);
  await pressPadAndExpectSamplePlay(page, sampleId);

  // Reload: the override, MIC marker and IndexedDB take persist, and the
  // engine loads the take back from IndexedDB before playing the pad again.
  await page.reload();
  await expect(page.locator('[data-status="mic"]')).toHaveText('IndexedDB');
  await expect(page.locator('.fm1-pad-grid [data-pad="0"]')).toHaveText(
    'Take 1',
  );
  await openKitPage(page);
  await expect(page.locator('.fm1-kit')).toHaveAttribute('data-kit-on', 'true');
  const kitPadAfter = page.locator('.fm1-kit [data-pad="0"]');
  await expect(kitPadAfter).toHaveAttribute('data-source', 'mic');
  await expect(kitPadAfter.locator('[data-marker="mic"]')).toHaveText('MIC');

  const afterReload = await readStoredTake(page);
  expect(afterReload.persistent).toBe(true);
  expect(afterReload.count).toBe(1);
  expect(afterReload.id).toBe(stored.id);
  expect(afterReload.frames).toBe(stored.frames);
  expect(Math.abs(afterReload.peak - 0.9)).toBeLessThan(0.001);

  await expect(page.locator('.fm1-engine-status')).toHaveAttribute(
    'data-engine-status',
    'running',
  );
  await expect
    .poll(async () =>
      page.evaluate((id) => {
        const messages = window.__workletMessages ?? [];
        return messages.some(
          (message) => message.type === 'sampleLoad' && message.id === id,
        );
      }, sampleId),
    )
    .toBe(true);
  await waitForKitSamplePad(page, sampleId);
  await pressPadAndExpectSamplePlay(page, sampleId);
});

test('unsupported: missing getUserMedia shows the honest sentence and no Record button', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const existing: unknown = navigator.mediaDevices;
    const devices =
      typeof existing === 'object' && existing !== null ? existing : {};
    if (devices !== existing) {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: devices,
        configurable: true,
      });
    }
    Object.defineProperty(devices, 'getUserMedia', {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto(BASE_URL);

  const panel = page.locator('.fm1-mic');
  await expect(panel).toHaveAttribute('data-mic', 'unsupported');
  await expect(page.locator('[data-testid="mic-unsupported"]')).toHaveText(
    UNSUPPORTED_TEXT,
  );
  await expect(page.locator('[data-testid="mic-record"]')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Record sample', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('[data-testid="mic-stop"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="mic-status"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="mic-assign"]')).toHaveCount(0);
  await expect(page.locator('[data-status="mic"]')).toHaveText('unsupported');
});

test('denied: NotAllowedError shows the permission message', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const denied = (): Promise<never> =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    const existing: unknown = navigator.mediaDevices;
    const devices =
      typeof existing === 'object' && existing !== null ? existing : {};
    if (devices !== existing) {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: devices,
        configurable: true,
      });
    }
    Object.defineProperty(devices, 'getUserMedia', {
      value: denied,
      configurable: true,
    });
  });
  await page.goto(BASE_URL);

  const panel = page.locator('.fm1-mic');
  await expect(panel).toHaveAttribute('data-mic', 'idle');
  await expect(page.locator('[data-testid="mic-record"]')).toHaveCount(1);
  await page.locator('[data-testid="mic-record"]').click();

  await expect(panel).toHaveAttribute('data-mic', 'error');
  const status = page.locator('[data-testid="mic-status"]');
  await expect(status).toHaveText(DENIED_TEXT);
  await expect(status).toHaveAttribute('data-mic-error', 'true');
  await expect(page.locator('[data-testid="mic-assign"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="mic-take"]')).toHaveCount(0);
});
