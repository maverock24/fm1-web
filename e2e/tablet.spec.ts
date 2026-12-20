// S20 browser proof: tablet viewports (portrait 768x1024, landscape 1024x768
// and 1366x1024) keep the 14 buttons, 7 encoders, 27 keys and 16 kit pads
// usable with touch: touch targets are at least 44x44, white keys are at
// least 44px wide in a key row at least 96px tall, the LCD stays 240x240 with
// no horizontal page overflow, landscape puts the LCD left of the controls, a
// touch tap plays a key (voice count 1 then 0) and a touch drag on the
// ALGORITHM encoder changes the algorithm number. The phone viewport
// (375x667) keeps the 27 keys in a horizontally scrollable strip with 44px
// white keys, kit pads >= 44x44 and no horizontal page overflow. Metrics only,
// no screenshots.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BUTTON_COUNT = 14;
const ENCODER_COUNT = 7;
const KEY_COUNT = 27;
const WHITE_KEY_COUNT = 16;
const TOUCH_MIN = 44;
const WHITE_KEY_MIN_WIDTH = 44;
const KEY_ROW_MIN_HEIGHT = 96;
const LCD_SIZE = 240;
const KIT_PAD_COUNT = 16;

interface ViewportCase {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly landscape: boolean;
}

const VIEWPORTS: readonly ViewportCase[] = [
  { name: 'portrait 768x1024', width: 768, height: 1024, landscape: false },
  { name: 'landscape 1024x768', width: 1024, height: 768, landscape: true },
  { name: 'landscape 1366x1024', width: 1366, height: 1024, landscape: true },
];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function requireBox(box: Box | null, name: string): Box {
  if (box === null) {
    throw new Error(`${name} has no bounding box`);
  }
  return box;
}

async function measureAll(
  page: Page,
  selector: string,
  count: number,
  label: string,
): Promise<Box[]> {
  const items = page.locator(selector);
  await expect(items, `${label} count`).toHaveCount(count);
  const result: Box[] = [];
  for (let index = 0; index < count; index += 1) {
    const item = items.nth(index);
    await expect(item, `${label} ${index} visible`).toBeVisible();
    result.push(requireBox(await item.boundingBox(), `${label} ${index}`));
  }
  return result;
}

function minSize(list: readonly Box[], dimension: 'width' | 'height'): number {
  return Math.min(...list.map((box) => box[dimension]));
}

async function openKitPage(page: Page): Promise<void> {
  const lcd = page.locator('.fm1-lcd');
  for (let step = 0; step < 10; step += 1) {
    if ((await lcd.getAttribute('data-page')) === 'KIT') return;
    await page.locator('[data-control="SEL"]').click();
  }
  await expect(lcd).toHaveAttribute('data-page', 'KIT');
}

for (const viewportCase of VIEWPORTS) {
  test.describe(viewportCase.name, () => {
    test.use({
      viewport: { width: viewportCase.width, height: viewportCase.height },
      hasTouch: true,
      isMobile: true,
    });

    test('layout keeps touch targets, LCD, keys and overflow in bounds', async ({
      page,
    }) => {
      // Make sure the mic panel renders its supported idle buttons even in a
      // browser without mediaDevices, so their touch targets are measured.
      await page.addInitScript(() => {
        const existing: unknown = navigator.mediaDevices;
        if (
          typeof existing === 'object' &&
          existing !== null &&
          typeof (existing as { getUserMedia?: unknown }).getUserMedia ===
            'function'
        ) {
          return;
        }
        Object.defineProperty(navigator, 'mediaDevices', {
          value: {
            getUserMedia: (): Promise<never> =>
              Promise.reject(new Error('stub: not called')),
          },
          configurable: true,
        });
      });
      await page.goto('/');
      const lcd = page.locator('.fm1-lcd');
      await expect(lcd).toBeVisible();
      await expect(lcd).toHaveAttribute('data-page', 'HOME');

      const lcdBox = requireBox(await lcd.boundingBox(), 'LCD');
      expect(lcdBox.width).toBeCloseTo(LCD_SIZE, 0);
      expect(lcdBox.height).toBeCloseTo(LCD_SIZE, 0);

      const buttonBoxes = await measureAll(
        page,
        '.fm1-button',
        BUTTON_COUNT,
        'button',
      );
      for (const [index, box] of buttonBoxes.entries()) {
        expect(box.width, `button ${index} width`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
        expect(box.height, `button ${index} height`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
      }

      const dialBoxes = await measureAll(
        page,
        '.fm1-encoder-dial',
        ENCODER_COUNT,
        'encoder dial',
      );
      for (const [index, box] of dialBoxes.entries()) {
        expect(box.width, `dial ${index} width`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
        expect(box.height, `dial ${index} height`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
      }

      const encoderBoxes = await measureAll(
        page,
        '.fm1-encoder',
        ENCODER_COUNT,
        'encoder wrapper',
      );
      for (const [index, box] of encoderBoxes.entries()) {
        expect(
          box.width,
          `encoder wrapper ${index} width`,
        ).toBeGreaterThanOrEqual(TOUCH_MIN);
        expect(
          box.height,
          `encoder wrapper ${index} height`,
        ).toBeGreaterThanOrEqual(TOUCH_MIN);
      }

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

      const keyRow = page.locator('.fm1-key-row');
      await expect(keyRow).toHaveCount(1);
      await keyRow.scrollIntoViewIfNeeded();
      await expect(keyRow).toBeVisible();
      const keyRowBox = requireBox(await keyRow.boundingBox(), 'key row');
      expect(keyRowBox.height).toBeGreaterThanOrEqual(KEY_ROW_MIN_HEIGHT);

      await expect(page.locator('[data-note]')).toHaveCount(KEY_COUNT);
      const whiteBoxes = await measureAll(
        page,
        '.fm1-key:not(.fm1-key--black)',
        WHITE_KEY_COUNT,
        'white key',
      );
      for (const [index, box] of whiteBoxes.entries()) {
        expect(box.width, `white key ${index} width`).toBeGreaterThanOrEqual(
          WHITE_KEY_MIN_WIDTH,
        );
        expect(box.height, `white key ${index} height`).toBeGreaterThan(0);
      }

      const micRecord = page.locator('[data-testid="mic-record"]');
      await expect(micRecord, 'mic record button visible').toBeVisible();
      const micButtons = page.locator('.fm1-mic button');
      const micCount = await micButtons.count();
      expect(micCount, 'mic button count').toBeGreaterThanOrEqual(1);
      const micBoxes: Box[] = [];
      for (let index = 0; index < micCount; index += 1) {
        const item = micButtons.nth(index);
        await expect(item, `mic button ${index} visible`).toBeVisible();
        micBoxes.push(
          requireBox(await item.boundingBox(), `mic button ${index}`),
        );
      }
      for (const [index, box] of micBoxes.entries()) {
        expect(box.width, `mic button ${index} width`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
        expect(box.height, `mic button ${index} height`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
      }

      const controls = page.locator('.fm1-controls');
      await expect(controls).toHaveCount(1);
      await expect(controls).toBeVisible();
      const controlsBox = requireBox(await controls.boundingBox(), 'controls');
      if (viewportCase.landscape) {
        expect(lcdBox.x + lcdBox.width).toBeLessThanOrEqual(controlsBox.x);
      }

      // Kit mode replaces the key row with the 4x4 pad grid; every pad is a
      // 44x44 touch target and the page still has no horizontal overflow.
      await openKitPage(page);
      await expect(page.locator('.fm1-kit')).toHaveAttribute(
        'data-kit-on',
        'false',
      );
      await page.locator('[data-control="KNOB2"]').click();
      await expect(page.locator('.fm1-kit')).toHaveAttribute(
        'data-kit-on',
        'true',
      );
      const padBoxes = await measureAll(
        page,
        '.fm1-pad',
        KIT_PAD_COUNT,
        'kit pad',
      );
      for (const [index, box] of padBoxes.entries()) {
        expect(box.width, `kit pad ${index} width`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
        expect(box.height, `kit pad ${index} height`).toBeGreaterThanOrEqual(
          TOUCH_MIN,
        );
      }
      const kitOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(kitOverflow.scrollWidth).toBeLessThanOrEqual(
        kitOverflow.innerWidth + 1,
      );

      console.log(
        `[${viewportCase.name}] buttons ${minSize(buttonBoxes, 'width')}x${minSize(buttonBoxes, 'height')} mic ${minSize(micBoxes, 'width')}x${minSize(micBoxes, 'height')} dials ${minSize(dialBoxes, 'width')}x${minSize(dialBoxes, 'height')} wrappers ${minSize(encoderBoxes, 'width')}x${minSize(encoderBoxes, 'height')} whiteKeyW ${minSize(whiteBoxes, 'width')} keyRowH ${keyRowBox.height} pads ${minSize(padBoxes, 'width')}x${minSize(padBoxes, 'height')} lcd ${lcdBox.width}x${lcdBox.height} lcdRight ${lcdBox.x + lcdBox.width} controlsLeft ${controlsBox.x} scrollWidth ${overflow.scrollWidth}/${overflow.innerWidth}`,
      );
    });

    test('touch tap plays a key and a touch drag changes the algorithm', async ({
      page,
      context,
    }) => {
      await page.goto('/');
      const statusVoices = page.locator('[data-status="voices"]');
      const homeVoices = page.locator('.fm1-lcd [data-field="voices"]');
      await expect(statusVoices).toHaveText('0');
      await expect(homeVoices).toHaveText('0');

      // Record every voice-readout value rendered during the tap so the
      // instantaneous 1 -> 0 transition can be observed after touchscreen.tap.
      await page.evaluate(() => {
        const status = document.querySelector('[data-status="voices"]');
        if (!(status instanceof HTMLElement)) {
          throw new Error('voice readout missing');
        }
        const seen: string[] = [];
        const record = (): void => {
          const text = (status.textContent ?? '').trim();
          if (seen[seen.length - 1] !== text) seen.push(text);
        };
        record();
        const observer = new MutationObserver(record);
        observer.observe(status, {
          childList: true,
          subtree: true,
          characterData: true,
        });
        const scope = window as unknown as {
          __voiceSeen: string[];
          __voiceObserver: MutationObserver;
        };
        scope.__voiceSeen = seen;
        scope.__voiceObserver = observer;
      });

      const key = page.locator('[data-note="60"]');
      await expect(key).toHaveCount(1);
      await key.scrollIntoViewIfNeeded();
      await expect(key).toBeVisible();
      const keyBox = requireBox(await key.boundingBox(), 'C4 key');
      await page.touchscreen.tap(
        keyBox.x + keyBox.width / 2,
        keyBox.y + keyBox.height * 0.25,
      );

      const seen = await page.evaluate(() => {
        const scope = window as unknown as {
          __voiceSeen: string[];
          __voiceObserver: MutationObserver;
        };
        scope.__voiceObserver.disconnect();
        return scope.__voiceSeen;
      });
      expect(seen).toContain('1');
      expect(seen[seen.length - 1]).toBe('0');
      await expect(statusVoices).toHaveText('0');
      await expect(homeVoices).toHaveText('0');
      await expect(key).toHaveAttribute('aria-pressed', 'false');

      const client = await context.newCDPSession(page);
      const dial = page.locator('[data-control="ALGORITHM"]');
      await expect(dial).toHaveCount(1);
      await expect(dial).toHaveAttribute('role', 'slider');
      await dial.scrollIntoViewIfNeeded();
      await expect(dial).toBeVisible();
      const algorithm = page.locator('.fm1-lcd [data-field="algorithm"]');
      await expect(algorithm).toHaveCount(1);
      const beforeText = (await algorithm.innerText()).trim();
      const beforeValue = Number(await dial.getAttribute('aria-valuenow'));
      expect(Number.isFinite(beforeValue)).toBe(true);

      const dialBox = requireBox(await dial.boundingBox(), 'ALGORITHM dial');
      const cx = dialBox.x + dialBox.width / 2;
      const cy = dialBox.y + dialBox.height / 2;
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: cx, y: cy, id: 1 }],
      });
      for (let step = 1; step <= 6; step += 1) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: cx, y: cy - step * 6, id: 1 }],
        });
      }
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });

      await expect(algorithm).not.toHaveText(beforeText);
      const afterText = (await algorithm.innerText()).trim();
      const afterValue = Number(await dial.getAttribute('aria-valuenow'));
      expect(Number.isFinite(afterValue)).toBe(true);
      expect(afterValue).not.toBe(beforeValue);
      expect(afterValue).toBe(Number(afterText) - 1);
    });
  });
}

test.describe('phone 375x667', () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  });

  test('key strip scrolls inside the viewport with 44px keys and pads', async ({
    page,
  }) => {
    await page.goto('/');
    const initialOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(initialOverflow.scrollWidth).toBeLessThanOrEqual(
      initialOverflow.innerWidth + 1,
    );

    const keyRow = page.locator('.fm1-key-row');
    await keyRow.scrollIntoViewIfNeeded();
    await expect(keyRow).toBeVisible();
    const keyRowBox = requireBox(await keyRow.boundingBox(), 'phone key row');
    expect(keyRowBox.height).toBeGreaterThanOrEqual(KEY_ROW_MIN_HEIGHT);

    const whiteBoxes = await measureAll(
      page,
      '.fm1-key:not(.fm1-key--black)',
      WHITE_KEY_COUNT,
      'phone white key',
    );
    for (const [index, box] of whiteBoxes.entries()) {
      expect(box.width, `phone white key ${index} width`).toBeGreaterThanOrEqual(
        WHITE_KEY_MIN_WIDTH,
      );
      expect(box.height, `phone white key ${index} height`).toBeGreaterThan(0);
    }

    const strip = page.locator('.fm1-key-scroll');
    await expect(strip).toHaveCount(1);
    await expect(strip).toBeVisible();
    const stripMetrics = await strip.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      overflowX: window.getComputedStyle(element).overflowX,
    }));
    expect(['auto', 'scroll']).toContain(stripMetrics.overflowX);
    expect(stripMetrics.scrollWidth).toBeGreaterThan(stripMetrics.clientWidth);
    expect(stripMetrics.clientWidth).toBeLessThanOrEqual(
      initialOverflow.innerWidth,
    );
    const scrolled = await strip.evaluate((element) => {
      element.scrollLeft = 120;
      return element.scrollLeft;
    });
    expect(scrolled).toBeGreaterThan(0);

    await openKitPage(page);
    await expect(page.locator('.fm1-kit')).toHaveAttribute(
      'data-kit-on',
      'false',
    );
    await page.locator('[data-control="KNOB2"]').click();
    await expect(page.locator('.fm1-kit')).toHaveAttribute(
      'data-kit-on',
      'true',
    );
    const padBoxes = await measureAll(
      page,
      '.fm1-pad',
      KIT_PAD_COUNT,
      'phone kit pad',
    );
    for (const [index, box] of padBoxes.entries()) {
      expect(box.width, `phone kit pad ${index} width`).toBeGreaterThanOrEqual(
        TOUCH_MIN,
      );
      expect(box.height, `phone kit pad ${index} height`).toBeGreaterThanOrEqual(
        TOUCH_MIN,
      );
    }

    const finalOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(finalOverflow.scrollWidth).toBeLessThanOrEqual(
      finalOverflow.innerWidth + 1,
    );

    console.log(
      `[phone 375x667] whiteKeyW ${minSize(whiteBoxes, 'width')} keyRowH ${keyRowBox.height} strip ${stripMetrics.clientWidth}/${stripMetrics.scrollWidth} pads ${minSize(padBoxes, 'width')}x${minSize(padBoxes, 'height')} scrollWidth ${finalOverflow.scrollWidth}/${finalOverflow.innerWidth}`,
    );
  });
});
