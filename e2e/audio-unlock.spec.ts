// Audio unlock regression proof for touch tablets: a real touch tap must
// resume an AudioContext that Chrome creates suspended on a non-activation
// pointerdown, the first tap's queued noteOn/noteOff must not be lost, a
// held key must reach the worklet port, and a later tap must resume a context
// suspended again. The probe wraps AudioContext so its state stays
// 'suspended' until resume() is called from a real activation event, and
// wraps AudioWorkletNode so posted messages are captured without changing
// what reaches the worklet.

import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

interface AcProbe {
  created: number;
  resumeCalls: number;
  resumeInActivation: number;
  activation: boolean;
  running: boolean;
  state: 'suspended' | 'running';
  messages: {
    type?: string;
    note?: number;
    velocity?: number;
    id?: string;
  }[];
  suspend(): void;
  closeCalls: number;
  failNextAddModule: boolean;
}

declare global {
  interface Window {
    __acProbe?: AcProbe;
  }
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function requireBox(box: Box | null, name: string): Box {
  if (box === null) throw new Error(`${name} has no bounding box`);
  return box;
}

async function installAudioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const OriginalAudioContext = window.AudioContext;
    const OriginalAudioWorkletNode = window.AudioWorkletNode;
    const messages: {
      type?: string;
      note?: number;
      velocity?: number;
      id?: string;
    }[] = [];
    const pendingResumes: (() => void)[] = [];
    let notifyState: () => void = () => {};
    const probe = {
      created: 0,
      resumeCalls: 0,
      resumeInActivation: 0,
      activation: false,
      running: false,
      state: 'suspended' as 'suspended' | 'running',
      messages,
      closeCalls: 0,
      failNextAddModule: false,
      suspend: (): void => {
        probe.running = false;
        probe.state = 'suspended';
        notifyState();
      },
    };
    window.__acProbe = probe;

    // Real activation-triggering events. pointerdown is deliberately absent:
    // Chrome does not treat it as an activation for AudioContext resume. Once
    // a genuine activation has happened it stays sticky, as in Chrome, so a
    // later visibilitychange resume() is allowed to complete.
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(
        type,
        () => {
          probe.activation = true;
        },
        true,
      );
    }

    class ProbeAudioContext extends OriginalAudioContext {
      #stateListeners = new Set<EventListenerOrEventListenerObject>();

      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        probe.created += 1;
        probe.running = false;
        probe.state = 'suspended';
        Object.defineProperty(this, 'state', {
          get: () => (probe.running ? 'running' : 'suspended'),
          configurable: true,
        });
        notifyState = (): void => {
          for (const listener of this.#stateListeners) {
            if (typeof listener === 'function') {
              listener.call(this, new Event('statechange'));
            } else {
              listener.handleEvent(new Event('statechange'));
            }
          }
        };
      }

      addEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions,
      ): void {
        if (type === 'statechange' && listener !== null) {
          this.#stateListeners.add(listener);
        }
        if (listener !== null) {
          super.addEventListener(type, listener, options);
        }
      }

      removeEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | EventListenerOptions,
      ): void {
        if (type === 'statechange' && listener !== null) {
          this.#stateListeners.delete(listener);
        }
        if (listener !== null) {
          super.removeEventListener(type, listener, options);
        }
      }

      resume(): Promise<void> {
        probe.resumeCalls += 1;
        if (probe.activation) {
          probe.resumeInActivation += 1;
          const pending = pendingResumes.splice(0);
          if (!probe.running) {
            probe.running = true;
            probe.state = 'running';
            notifyState();
          }
          for (const resolve of pending) resolve();
          return Promise.resolve();
        }
        // Outside activation Chrome can leave resume() pending until the next
        // real activation. Retain the promise; never resolve it early.
        return new Promise<void>((resolve) => {
          pendingResumes.push(resolve);
        });
      }

      close(): Promise<void> {
        probe.closeCalls += 1;
        return super.close();
      }
    }

    class ProbeAudioWorkletNode extends OriginalAudioWorkletNode {
      constructor(
        context: BaseAudioContext,
        name: string,
        options?: AudioWorkletNodeOptions,
      ) {
        super(context, name, options);
        const port = this.port;
        const original = port.postMessage.bind(port);
        Object.defineProperty(port, 'postMessage', {
          value: (
            message: unknown,
            transfer?: StructuredSerializeOptions['transfer'],
          ): void => {
            const raw = message as {
              type?: string;
              note?: number;
              velocity?: number;
              id?: string;
            };
            messages.push({
              type: raw.type,
              note: raw.note,
              velocity: raw.velocity,
              id: raw.id,
            });
            if (transfer !== undefined) original(message, transfer);
            else original(message);
          },
          configurable: true,
        });
      }
    }

    // Allow one test to force addModule to reject after a short delay, giving
    // the failed attempt time to queue a message before it fails.
    const workletProto =
      typeof AudioWorklet === 'function' ? AudioWorklet.prototype : null;
    if (workletProto !== null && typeof workletProto.addModule === 'function') {
      const originalAddModule = workletProto.addModule;
      Object.defineProperty(workletProto, 'addModule', {
        value: function (
          this: AudioWorklet,
          moduleURL: string | URL,
          options?: WorkletOptions,
        ): Promise<void> {
          const currentProbe = window.__acProbe;
          if (currentProbe?.failNextAddModule === true) {
            currentProbe.failNextAddModule = false;
            return new Promise<void>((_, reject) => {
              setTimeout(
                () => reject(new Error('forced addModule failure')),
                100,
              );
            });
          }
          return originalAddModule.call(this, moduleURL, options);
        },
        configurable: true,
        writable: true,
      });
    }

    Object.defineProperty(window, 'AudioContext', {
      value: ProbeAudioContext,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'AudioWorkletNode', {
      value: ProbeAudioWorkletNode,
      configurable: true,
      writable: true,
    });
  });
}

async function readProbe(page: Page): Promise<AcProbe> {
  const probe = await page.evaluate(() => window.__acProbe ?? null);
  if (probe === null) throw new Error('__acProbe is missing');
  return probe as AcProbe;
}

async function touchKey(
  context: BrowserContext,
  page: Page,
  holdMs: number,
): Promise<void> {
  const key = page.locator('[data-note="60"]');
  await expect(key, 'C4 key present').toHaveCount(1);
  await key.scrollIntoViewIfNeeded();
  await expect(key, 'C4 key visible').toBeVisible();
  const box = requireBox(await key.boundingBox(), 'C4 key');
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.25;
  const client = await context.newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  });
  if (holdMs > 0) await page.waitForTimeout(holdMs);
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}

test.describe('touch audio unlock 800x1280', () => {
  test.use({
    viewport: { width: 800, height: 1280 },
    hasTouch: true,
    isMobile: true,
  });

  test('short tap resumes the suspended context and queues the first note', async ({
    page,
    context,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();

    const probeBefore = await readProbe(page);
    expect(probeBefore.created, 'context created only on gesture').toBe(0);

    await touchKey(context, page, 0);

    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveCount(1);
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });

    const probe = await readProbe(page);
    expect(probe.created, 'AudioContext constructed').toBe(1);
    expect(probe.resumeCalls, 'resume() called on activation').toBeGreaterThan(
      0,
    );
    expect(probe.resumeInActivation).toBeGreaterThan(0);
    expect(probe.state).toBe('running');
    const noteOns = probe.messages.filter(
      (message) => message.type === 'noteOn' && message.note === 60,
    );
    const noteOffs = probe.messages.filter(
      (message) => message.type === 'noteOff' && message.note === 60,
    );
    expect(noteOns.length, 'first tap noteOn reached the worklet port').toBeGreaterThan(
      0,
    );
    expect(noteOffs.length, 'first tap noteOff reached the worklet port').toBeGreaterThan(
      0,
    );
    const types = probe.messages.map((message) => message.type);
    const patchIndex = types.indexOf('patch');
    const noteOnIndex = types.indexOf('noteOn');
    const noteOffIndex = types.indexOf('noteOff');
    expect(patchIndex, 'initial patch reached the port').toBe(0);
    expect(noteOnIndex, 'first noteOn arrives after the patch').toBeGreaterThan(
      patchIndex,
    );
    expect(noteOffIndex).toBeGreaterThan(noteOnIndex);

    // Simulate Android suspending the context on background, then tap again:
    // the next real activation must resume it again.
    const callsBefore = probe.resumeCalls;
    await page.evaluate(() => {
      window.__acProbe?.suspend();
    });
    await expect(status).toHaveAttribute('data-engine-status', 'suspended');
    await touchKey(context, page, 0);
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const after = await readProbe(page);
    expect(after.resumeCalls).toBeGreaterThan(callsBefore);
    expect(after.state).toBe('running');
  });

  test('context stays suspended until a real activation gesture resumes it', async ({
    page,
    context,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();

    const key = page.locator('[data-note="60"]');
    await expect(key).toHaveCount(1);
    await key.scrollIntoViewIfNeeded();
    await expect(key).toBeVisible();
    const box = requireBox(await key.boundingBox(), 'C4 key');
    const x = box.x + box.width / 2;
    const y = box.y + box.height * 0.25;
    const client = await context.newCDPSession(page);
    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveCount(1);

    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    });
    // pointerdown is not an activation: start() must finish with the context
    // suspended instead of awaiting the pending resume().
    await expect(status).toHaveAttribute('data-engine-status', 'suspended', {
      timeout: 10000,
    });
    const before = await readProbe(page);
    expect(before.created).toBe(1);
    expect(before.resumeCalls).toBeGreaterThan(0);
    expect(before.resumeInActivation).toBe(0);
    expect(before.state).toBe('suspended');

    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const after = await readProbe(page);
    expect(after.resumeInActivation).toBeGreaterThan(0);
    expect(after.state).toBe('running');
  });

  test('quick tap with a sampled kit arrives after patch and sampleLoad', async ({
    page,
    context,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'fm1web.v1.kit',
        JSON.stringify({
          version: 1,
          data: {
            kit: { on: true, activeKitId: 'beat', padIndex: 0, overrides: [] },
            recordings: [],
          },
        }),
      );
    });
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();
    await expect(page.locator('[data-status="kit"]')).toHaveText('Beat');

    await touchKey(context, page, 0);
    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 15000,
    });
    const probe = await readProbe(page);
    const types = probe.messages.map((message) => message.type);
    const patchIndex = types.indexOf('patch');
    const firstSampleLoad = types.indexOf('sampleLoad');
    const kitIndex = types.indexOf('kit');
    const samplePlayIndex = types.indexOf('samplePlay');
    expect(patchIndex, 'initial patch reached the port').toBe(0);
    expect(firstSampleLoad).toBeGreaterThan(patchIndex);
    expect(kitIndex).toBeGreaterThan(firstSampleLoad);
    expect(samplePlayIndex).toBeGreaterThan(kitIndex);
    const plays = probe.messages.filter(
      (message) => message.type === 'samplePlay',
    );
    expect(plays).toHaveLength(1);
    expect(plays[0].id).toBe('/samples/beat/p07.wav');
  });

  test('visibilitychange to visible resumes a suspended context', async ({
    page,
    context,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();

    await touchKey(context, page, 0);
    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const before = await readProbe(page);
    expect(before.state).toBe('running');
    const callsBefore = before.resumeCalls;

    await page.evaluate(() => {
      window.__acProbe?.suspend();
    });
    await expect(status).toHaveAttribute('data-engine-status', 'suspended');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const after = await readProbe(page);
    expect(after.resumeCalls).toBeGreaterThan(callsBefore);
    expect(after.state).toBe('running');
  });

  test('failed start closes the context and clears stale queued messages', async ({
    page,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();
    await page.evaluate(() => {
      if (window.__acProbe) window.__acProbe.failNextAddModule = true;
    });
    const play = page.locator('[data-control="PLAY"]');
    await expect(play).toHaveCount(1);
    await play.click();
    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveAttribute('data-engine-status', 'error', {
      timeout: 10000,
    });
    const failed = await readProbe(page);
    expect(failed.closeCalls).toBe(1);
    expect(failed.messages).toHaveLength(0);

    await page.locator('.fm1-app-title').click();
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const retried = await readProbe(page);
    expect(retried.messages[0]?.type).toBe('patch');
    const types = retried.messages.map((message) => message.type);
    expect(types.indexOf('transport')).toBeGreaterThan(types.indexOf('patch'));
  });

  test('held key reaches the worklet port and releases', async ({
    page,
    context,
  }) => {
    await installAudioProbe(page);
    await page.goto('/');
    await expect(page.locator('.fm1-lcd')).toBeVisible();

    const key = page.locator('[data-note="60"]');
    await expect(key).toHaveCount(1);
    await key.scrollIntoViewIfNeeded();
    await expect(key).toBeVisible();
    const box = requireBox(await key.boundingBox(), 'C4 key');
    const x = box.x + box.width / 2;
    const y = box.y + box.height * 0.25;
    const client = await context.newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    });
    await expect(key).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(600);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(key).toHaveAttribute('aria-pressed', 'false');
    const status = page.locator('[data-engine-status]');
    await expect(status).toHaveCount(1);
    await expect(status).toHaveAttribute('data-engine-status', 'running', {
      timeout: 10000,
    });
    const during = await readProbe(page);
    expect(during.resumeCalls).toBeGreaterThan(0);
    expect(during.state).toBe('running');
    expect(
      during.messages.some(
        (message) => message.type === 'noteOn' && message.note === 60,
      ),
      'held key noteOn reached the worklet port',
    ).toBe(true);
    await expect
      .poll(async () =>
        (await readProbe(page)).messages.some(
          (message) => message.type === 'noteOff' && message.note === 60,
        ),
      )
      .toBe(true);
  });
});
