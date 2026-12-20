// S17 browser proof: the device surface carries the 14 panel buttons, 7
// encoders and 27 keys (F3 to G5) with the research Q4 labels; pointer and
// laptop-keyboard presses move the voice count readout to 1 and back to 0;
// HOME plus the page buttons reach all ten LCD pages; dragging the
// ALGORITHM encoder up changes the displayed algorithm number. No audibility
// claims.

import { expect, test } from '@playwright/test';

const BUTTON_LABELS = [
  'OCT-',
  'OCT+',
  'FX',
  'SEL',
  'ENV',
  'LFO',
  'EDIT',
  'GLO',
  'HOME',
  'SAVE',
  'ARP',
  'SEQ',
  'PLAY',
  'REC',
] as const;

const ENCODER_LABELS = [
  'SELECT',
  'ALGORITHM',
  'KNOB1',
  'KNOB2',
  'KNOB3',
  'KNOB4',
  'PRESETS',
] as const;

const KEY_LABELS: ReadonlyArray<readonly [number, string]> = [
  [53, 'F3'],
  [54, 'F#3'],
  [55, 'G3'],
  [56, 'G#3'],
  [57, 'A3'],
  [58, 'A#3'],
  [59, 'B3'],
  [60, 'C4'],
  [61, 'C#4'],
  [62, 'D4'],
  [63, 'D#4'],
  [64, 'E4'],
  [65, 'F4'],
  [66, 'F#4'],
  [67, 'G4'],
  [68, 'G#4'],
  [69, 'A4'],
  [70, 'A#4'],
  [71, 'B4'],
  [72, 'C5'],
  [73, 'C#5'],
  [74, 'D5'],
  [75, 'D#5'],
  [76, 'E5'],
  [77, 'F5'],
  [78, 'F#5'],
  [79, 'G5'],
];

function requireBox(
  box: { x: number; y: number; width: number; height: number } | null,
  name: string,
): { x: number; y: number; width: number; height: number } {
  if (box === null) {
    throw new Error(`${name} has no bounding box`);
  }
  return box;
}

test('all 14 button, 7 encoder and 27 key labels are in the DOM', async ({
  page,
}) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');
  await expect(lcd).toHaveAttribute('data-page', 'HOME');

  await expect(page.locator('.fm1-button')).toHaveCount(14);
  await expect(page.locator('.fm1-encoder-dial')).toHaveCount(7);
  await expect(page.locator('[data-note]')).toHaveCount(27);

  for (const label of BUTTON_LABELS) {
    const control = page.locator(`[data-control="${label}"]`);
    await expect(control).toHaveCount(1);
    await expect(control).toHaveAttribute('aria-label', label);
    await expect(
      page.getByRole('button', { name: label, exact: true }),
    ).toHaveCount(1);
  }

  for (const label of ENCODER_LABELS) {
    const control = page.locator(`[data-control="${label}"]`);
    await expect(control).toHaveCount(1);
    await expect(control).toHaveAttribute('aria-label', label);
    await expect(control).toHaveAttribute('role', 'slider');
    await expect(control).toHaveAttribute('aria-valuemin', /^-?[0-9.]+$/);
    await expect(control).toHaveAttribute('aria-valuemax', /^-?[0-9.]+$/);
    await expect(control).toHaveAttribute('aria-valuenow', /^-?[0-9.]+$/);
    await expect(
      page.getByRole('slider', { name: label, exact: true }),
    ).toHaveCount(1);
  }

  for (const [note, label] of KEY_LABELS) {
    const key = page.locator(`[data-note="${note}"]`);
    await expect(key).toHaveCount(1);
    await expect(key).toHaveAttribute('aria-label', label);
    await expect(key).toHaveAttribute('aria-pressed', 'false');
  }
  await expect(page.locator('[data-note="53"]')).toHaveAttribute(
    'aria-label',
    'F3',
  );
  await expect(page.locator('[data-note="79"]')).toHaveAttribute(
    'aria-label',
    'G5',
  );
});

test('pointer press on a key sets voice count 1 and release returns 0', async ({
  page,
}) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');
  const statusVoices = page.locator('[data-status="voices"]');
  const homeVoices = page.locator('.fm1-lcd [data-field="voices"]');
  const key = page.locator('[data-note="60"]');

  await expect(lcd).toHaveAttribute('data-page', 'HOME');
  await expect(statusVoices).toHaveText('0');
  await expect(homeVoices).toHaveText('0');

  const box = requireBox(await key.boundingBox(), 'C4 key');
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.25;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(statusVoices).toHaveText('1');
  await expect(homeVoices).toHaveText('1');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.up();
  await expect(statusVoices).toHaveText('0');
  await expect(homeVoices).toHaveText('0');
  await expect(key).toHaveAttribute('aria-pressed', 'false');

  // Pointer leaving the key while held also releases it.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(statusVoices).toHaveText('1');
  await page.mouse.move(5, 5);
  await expect(statusVoices).toHaveText('0');
  await page.mouse.up();
  await expect(statusVoices).toHaveText('0');
});

test('voice readout reports the engine voice count, not the held-note set', async ({
  page,
}) => {
  await page.goto('/');
  const statusVoices = page.locator('[data-status="voices"]');
  const engineStatus = page.locator('.fm1-engine-status');

  // Start the realtime engine with a click and wait for it to run.
  await page.locator('[data-control="HOME"]').click();
  await expect(page.locator('.fm1-lcd')).toHaveAttribute('data-page', 'HOME');
  await expect(engineStatus).toHaveAttribute(
    'data-engine-status',
    'running',
    { timeout: 10000 },
  );
  await expect(statusVoices).toHaveText('0');

  // Hold C4 with the pointer and strike the same note from the laptop row:
  // the engine allocates two voices while the held-note set holds one note.
  const key = page.locator('[data-note="60"]');
  const box = requireBox(await key.boundingBox(), 'C4 key');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.25);
  await page.mouse.down();
  await expect(statusVoices).toHaveText('1');
  await page.keyboard.down('z');
  await expect(statusVoices).toHaveText('2');
  await page.keyboard.up('z');
  await expect(statusVoices).toHaveText('1');
  await page.mouse.up();
  await expect(statusVoices).toHaveText('0');
});

test('laptop keyboard z plays C4 and returns to 0 on keyup', async ({
  page,
}) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');
  await expect(lcd).toHaveAttribute('data-page', 'HOME');
  const statusVoices = page.locator('[data-status="voices"]');
  const c4 = page.locator('[data-note="60"]');

  await page.keyboard.down('z');
  await expect(statusVoices).toHaveText('1');
  await expect(c4).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('z');
  await expect(statusVoices).toHaveText('0');
  await expect(c4).toHaveAttribute('aria-pressed', 'false');

  // OCT+ shifts the laptop keyboard base up one octave: z becomes C5 (72).
  await page.locator('[data-control="OCT+"]').click();
  await page.keyboard.down('z');
  await expect(statusVoices).toHaveText('1');
  await expect(page.locator('[data-note="72"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.up('z');
  await expect(statusVoices).toHaveText('0');
});

test('HOME and the page buttons reach all ten LCD pages', async ({ page }) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');

  await page.locator('[data-control="HOME"]').click();
  await expect(lcd).toHaveAttribute('data-page', 'HOME');

  const pageButtons: ReadonlyArray<readonly [string, string]> = [
    ['ENV', 'ENV'],
    ['LFO', 'LFO'],
    ['FX', 'FX'],
    ['GLO', 'GLO'],
    ['ARP', 'ARP'],
    ['SEQ', 'SEQ'],
  ];
  for (const [control, pageId] of pageButtons) {
    await page.locator(`[data-control="${control}"]`).click();
    await expect(lcd).toHaveAttribute('data-page', pageId);
  }

  // SEL cycles forward: SEQ -> PRESETS -> HOME -> ALGORITHM.
  await page.locator('[data-control="SEL"]').click();
  await expect(lcd).toHaveAttribute('data-page', 'PRESETS');
  await page.locator('[data-control="SEL"]').click();
  await expect(lcd).toHaveAttribute('data-page', 'HOME');
  await page.locator('[data-control="SEL"]').click();
  await expect(lcd).toHaveAttribute('data-page', 'ALGORITHM');

  // SELECT encoder click cycles forward as well: ALGORITHM -> ENV -> ... -> KIT.
  const select = page.getByRole('slider', { name: 'SELECT', exact: true });
  await select.click();
  await expect(lcd).toHaveAttribute('data-page', 'ENV');
  const selectToKit: ReadonlyArray<string> = ['LFO', 'FX', 'GLO', 'ARP', 'KIT'];
  for (const pageId of selectToKit) {
    await select.click();
    await expect(lcd).toHaveAttribute('data-page', pageId);
  }
});

test('dragging the ALGORITHM encoder up changes the algorithm number', async ({
  page,
}) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');
  await expect(lcd).toHaveAttribute('data-page', 'HOME');

  const algorithm = lcd.locator('[data-field="algorithm"]');
  await expect(algorithm).toHaveCount(1);
  const before = (await algorithm.innerText()).trim();

  const dial = page.locator('[data-control="ALGORITHM"]');
  await expect(dial).toHaveAttribute('aria-label', 'ALGORITHM');
  await expect(dial).toHaveAttribute('role', 'slider');
  await expect(dial).toHaveAttribute('aria-valuemin', '0');
  await expect(dial).toHaveAttribute('aria-valuemax', '31');
  const nowBefore = Number(await dial.getAttribute('aria-valuenow'));
  expect(Number.isFinite(nowBefore)).toBe(true);
  const box = requireBox(await dial.boundingBox(), 'ALGORITHM encoder');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 36, { steps: 6 });
  await page.mouse.up();

  await expect(algorithm).not.toHaveText(before);
  const after = (await algorithm.innerText()).trim();
  expect(Number(after)).toBeGreaterThan(Number(before));
  const nowAfter = Number(await dial.getAttribute('aria-valuenow'));
  expect(Number.isFinite(nowAfter)).toBe(true);
  expect(nowAfter).toBeGreaterThan(nowBefore);
  expect(nowAfter).toBe(Number(after) - 1);
});

test('focused key plays on Enter and Space and releases on keyup', async ({
  page,
}) => {
  await page.goto('/');
  const statusVoices = page.locator('[data-status="voices"]');
  const homeVoices = page.locator('.fm1-lcd [data-field="voices"]');
  const key = page.locator('[data-note="60"]');
  await expect(statusVoices).toHaveText('0');

  await key.focus();
  await page.keyboard.down('Enter');
  await expect(statusVoices).toHaveText('1');
  await expect(homeVoices).toHaveText('1');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('Enter');
  await expect(statusVoices).toHaveText('0');
  await expect(key).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.down('Space');
  await expect(statusVoices).toHaveText('1');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('Space');
  await expect(statusVoices).toHaveText('0');
  await expect(key).toHaveAttribute('aria-pressed', 'false');
});

test('dragging the SEQ KNOB2 encoder moves the cursor cell marker', async ({
  page,
}) => {
  await page.goto('/');
  const lcd = page.locator('.fm1-lcd');
  await page.locator('[data-control="SEQ"]').click();
  await expect(lcd).toHaveAttribute('data-page', 'SEQ');

  await expect(lcd.locator('[data-step="1"]')).toHaveAttribute(
    'data-cursor',
    'true',
  );
  const dial = page.locator('[data-control="KNOB2"]');
  await expect(dial).toHaveAttribute('aria-label', 'KNOB2');
  const box = requireBox(await dial.boundingBox(), 'KNOB2 encoder');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 24, { steps: 4 });
  await page.mouse.up();

  await expect(lcd.locator('[data-step="1"]')).toHaveAttribute(
    'data-cursor',
    'false',
  );
  await expect(lcd.locator('[data-cursor="true"]')).toHaveCount(1);
  await expect(lcd.locator('[data-step="5"]')).toHaveAttribute(
    'data-cursor',
    'true',
  );
  await expect(lcd.locator('[data-field="cursor"]')).toHaveText('5');
});
