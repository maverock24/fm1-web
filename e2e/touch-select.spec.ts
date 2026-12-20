// Touch selection on the tablet viewport (800x1280): tapping a PRESETS row
// selects that slot, the bank buttons move whole banks, KIT rows swap the kit,
// the kit toggle flips kit mode, pad taps select the pad, and a 24 px vertical
// touch drag on the ALGORITHM encoder steps at least 6 (3 px per step).

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

function requireBox(
  box: { x: number; y: number; width: number; height: number } | null,
  name: string,
): { x: number; y: number; width: number; height: number } {
  if (box === null) throw new Error(`${name} has no bounding box`);
  return box;
}

async function openPageWithSelect(page: Page, target: string): Promise<void> {
  const lcd = page.locator('.fm1-lcd');
  const select = page.locator('[data-control="SEL"]');
  await expect(select).toHaveCount(1);
  for (let step = 0; step < 12; step += 1) {
    if ((await lcd.getAttribute('data-page')) === target) return;
    await select.tap();
  }
  await expect(lcd).toHaveAttribute('data-page', target);
}

test.describe('touch select 800x1280', () => {
  test.use({
    viewport: { width: 800, height: 1280 },
    hasTouch: true,
    isMobile: true,
  });

  test('tapping preset rows and bank buttons changes the selected preset', async ({
    page,
  }) => {
    await page.goto('/');
    const lcd = page.locator('.fm1-lcd');
    await expect(lcd).toHaveAttribute('data-page', 'HOME');

    const presetsEncoder = page.locator('[data-control="PRESETS"]');
    await expect(presetsEncoder).toHaveCount(1);
    await presetsEncoder.tap();
    await expect(lcd).toHaveAttribute('data-page', 'PRESETS');

    const presets = page.locator('.fm1-presets');
    await expect(presets).toHaveCount(1);
    const rows = page.locator('.fm1-preset-row button');
    await expect(rows).toHaveCount(32);

    const thirdRow = page.locator('.fm1-preset-row button[data-slot-index="3"]');
    await expect(thirdRow).toHaveCount(1);
    await thirdRow.tap();
    await expect(presets).toHaveAttribute('data-slot', '3');
    await expect(presetsEncoder).toHaveAttribute('aria-valuenow', '2');
    await expect(thirdRow).toHaveAttribute('data-selected', 'true');

    const bankBadge = page.locator('.fm1-presets [data-field="bank"]');
    await expect(bankBadge).toHaveText('1/8');
    const firstNameBefore = (await rows.first().innerText()).trim();

    const bankNext = page.locator('[data-action="bank-next"]');
    await expect(bankNext).toHaveCount(1);
    await bankNext.tap();
    await expect(bankBadge).toHaveText('2/8');
    await expect(presets).toHaveAttribute('data-bank', '2');
    const firstNameAfter = (await rows.first().innerText()).trim();
    expect(firstNameAfter).not.toBe(firstNameBefore);
    // The slot inside the bank is preserved: bank 2 slot 3 is preset 35.
    await expect(presets).toHaveAttribute('data-slot', '35');
    await expect(presetsEncoder).toHaveAttribute('aria-valuenow', '34');

    const bankPrev = page.locator('[data-action="bank-prev"]');
    await expect(bankPrev).toHaveCount(1);
    await bankPrev.tap();
    await expect(bankBadge).toHaveText('1/8');
    await expect(presets).toHaveAttribute('data-bank', '1');
  });

  test('tapping kit rows, toggle and pads changes kit state; touch drag steps faster', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await openPageWithSelect(page, 'KIT');

    const kit = page.locator('.fm1-kit');
    await expect(kit).toHaveCount(1);
    const initialKit = await kit.getAttribute('data-kit');
    expect(initialKit, 'initial kit id').toBeTruthy();

    const rows = page.locator('.fm1-kit-row[data-kit-entry]');
    await expect(rows).toHaveCount(6);
    const secondRow = page.locator('.fm1-kit-row[data-kit-entry]').nth(1);
    const secondKitId = await secondRow.getAttribute('data-kit-entry');
    expect(secondKitId, 'second kit id').toBeTruthy();
    expect(secondKitId).not.toBe(initialKit);

    const pads = page.locator('.fm1-kit-pad[data-pad-index]');
    await expect(pads).toHaveCount(16);
    const labelsBefore = await pads.allInnerTexts();
    expect(labelsBefore).toHaveLength(16);

    await secondRow.tap();
    await expect(kit).toHaveAttribute('data-kit', secondKitId ?? '');
    await expect(secondRow).toHaveAttribute('data-active', 'true');
    const labelsAfter = await pads.allInnerTexts();
    expect(labelsAfter).toHaveLength(16);
    expect(labelsAfter).not.toEqual(labelsBefore);

    const toggle = page.locator('[data-action="kit-toggle"]');
    await expect(toggle).toHaveCount(1);
    await expect(kit).toHaveAttribute('data-kit-on', 'false');
    await toggle.tap();
    await expect(kit).toHaveAttribute('data-kit-on', 'true');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    const pad5 = page.locator('.fm1-kit-pad[data-pad-index="5"]');
    await expect(pad5).toHaveCount(1);
    await pad5.tap();
    await expect(pad5).toHaveAttribute('data-pad-selected', 'true');
    await expect(
      page.locator('.fm1-kit-pad[data-pad-index="0"]'),
    ).toHaveAttribute('data-pad-selected', 'false');

    const client = await context.newCDPSession(page);
    const dial = page.locator('[data-control="ALGORITHM"]');
    await expect(dial).toHaveCount(1);
    await dial.scrollIntoViewIfNeeded();
    const before = Number(await dial.getAttribute('aria-valuenow'));
    expect(Number.isFinite(before)).toBe(true);
    const box = requireBox(await dial.boundingBox(), 'ALGORITHM encoder');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: cx, y: cy, id: 1 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: cx, y: cy - 12, id: 1 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: cx, y: cy - 24, id: 1 }],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect
      .poll(async () => Number(await dial.getAttribute('aria-valuenow')))
      .toBeGreaterThanOrEqual(before + 6);
  });
});
