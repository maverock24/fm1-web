// S19 browser proof: Web MIDI wiring end to end in Chromium. A fake
// navigator.requestMIDIAccess (one input whose onmidimessage the spec fires)
// and a permissions.query stub resolving 'prompt' stand in for hardware;
// browser APIs are overridden with defineProperty, never deleted. No sysex is
// requested. A second context hides requestMIDIAccess and asserts the honest
// unsupported panel with no Enable button.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE_URL = 'http://localhost:5173/';
const FAKE_INPUT_NAME = 'Fake MIDI Keyboard';

interface FakeMidiInput {
  id: string;
  name: string;
  onmidimessage: ((event: { data: Uint8Array }) => void) | null;
}

declare global {
  interface Window {
    __midiInput?: FakeMidiInput;
  }
}

async function installFakeMidi(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const input: {
      id: string;
      name: string;
      onmidimessage: ((event: { data: Uint8Array }) => void) | null;
    } = { id: 'fake-input-1', name: 'Fake MIDI Keyboard', onmidimessage: null };
    const access = {
      inputs: new Map([[input.id, input]]),
      onstatechange: null as ((event: unknown) => void) | null,
    };
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: () => Promise.resolve(access),
      configurable: true,
    });
    const permissions = navigator.permissions;
    if (typeof permissions === 'object' && permissions !== null) {
      Object.defineProperty(permissions, 'query', {
        value: () => Promise.resolve({ state: 'prompt' }),
        configurable: true,
      });
    } else {
      Object.defineProperty(navigator, 'permissions', {
        value: { query: () => Promise.resolve({ state: 'prompt' }) },
        configurable: true,
      });
    }
    Object.defineProperty(window, '__midiInput', {
      value: input,
      configurable: true,
    });
  });
  await page.goto(BASE_URL);
}

async function enableMidiPanel(page: Page): Promise<void> {
  const enable = page.getByRole('button', {
    name: 'Enable MIDI input',
    exact: true,
  });
  await expect(enable).toHaveCount(1);
  await enable.click();
  await expect(page.locator('.fm1-midi')).toHaveAttribute(
    'data-midi',
    'enabled',
  );
  await expect(
    page.locator(`.fm1-midi [data-midi-input="${FAKE_INPUT_NAME}"]`),
  ).toHaveText(FAKE_INPUT_NAME);
}

async function sendMidi(page: Page, bytes: number[]): Promise<void> {
  const outcome = await page.evaluate((data) => {
    const input = window.__midiInput;
    if (input === undefined) return 'missing input';
    const handler = input.onmidimessage;
    if (typeof handler !== 'function') return 'no onmidimessage handler';
    handler({ data: new Uint8Array(data) });
    return 'sent';
  }, bytes);
  expect(outcome, `MIDI bytes ${bytes.join(' ')}`).toBe('sent');
}

test('enabling MIDI lists the input; note-on shows voices 1 and C4; note-off returns 0', async ({
  page,
}) => {
  await installFakeMidi(page);
  await expect(page.locator('.fm1-midi')).toHaveAttribute(
    'data-midi',
    'available',
  );
  await enableMidiPanel(page);

  const statusVoices = page.locator('[data-status="voices"]');
  const statusLastNote = page.locator('[data-status="last-note"]');
  const homeVoices = page.locator('.fm1-lcd [data-field="voices"]');
  const homeLastNote = page.locator('.fm1-lcd [data-field="lastNote"]');

  await expect(homeVoices).toHaveText('0');
  await expect(homeLastNote).toHaveText('--');

  await sendMidi(page, [0x90, 60, 100]);
  await expect(homeVoices).toHaveText('1');
  await expect(statusVoices).toHaveText('1');
  await expect(homeLastNote).toHaveText('C4');
  await expect(statusLastNote).toHaveText('C4');

  await sendMidi(page, [0x80, 60, 0]);
  await expect(homeVoices).toHaveText('0');
  await expect(statusVoices).toHaveText('0');
  await expect(homeLastNote).toHaveText('C4');
});

test('CC7 on effect channel 2 sets reverb mix to 64 on FX', async ({
  page,
}) => {
  await installFakeMidi(page);
  await enableMidiPanel(page);

  await page.locator('[data-control="FX"]').click();
  const lcd = page.locator('.fm1-lcd');
  await expect(lcd).toHaveAttribute('data-page', 'FX');
  const mix = page.locator(
    '.fm1-lcd [data-effect="reverb"] [data-field="reverb.mix"]',
  );
  await expect(mix).toHaveText('0');

  await sendMidi(page, [0xb1, 7, 64]);
  await expect(mix).toHaveText('64');
});

test('CC64 sustain holds the voice count after note-off until released', async ({
  page,
}) => {
  await installFakeMidi(page);
  await enableMidiPanel(page);
  const statusVoices = page.locator('[data-status="voices"]');

  await sendMidi(page, [0x90, 60, 100]);
  await expect(statusVoices).toHaveText('1');

  await sendMidi(page, [0xb0, 64, 127]);
  await sendMidi(page, [0x80, 60, 0]);
  await expect(statusVoices).toHaveText('1');

  await sendMidi(page, [0xb0, 64, 0]);
  await expect(statusVoices).toHaveText('0');
});

test('PC 0 selects preset slot 1 on PRESETS', async ({ page }) => {
  await installFakeMidi(page);
  await enableMidiPanel(page);

  await page.locator('[data-control="PRESETS"]').click();
  const lcd = page.locator('.fm1-lcd');
  await expect(lcd).toHaveAttribute('data-page', 'PRESETS');
  // The PRESETS encoder click also steps the slot, so the page starts on 2.
  await expect(page.locator('.fm1-lcd [data-field="slot"]')).toHaveText('2');

  await sendMidi(page, [0xc0, 0]);
  await expect(page.locator('.fm1-lcd [data-field="slot"]')).toHaveText('1');
  await expect(
    page.locator('.fm1-lcd [data-slot-index="1"]'),
  ).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.fm1-lcd .fm1-presets')).toHaveAttribute(
    'data-slot',
    '1',
  );
});

test('pitch bend moves the bend readout', async ({ page }) => {
  await installFakeMidi(page);
  await enableMidiPanel(page);
  const bend = page.locator('[data-status="bend"]');
  await expect(bend).toHaveText('+0.00 st');

  await sendMidi(page, [0xe0, 0x00, 0x40]);
  await expect(bend).toHaveText('+0.00 st');

  // Factory bend range is 12 semitones; raw 0x7f 0x7f is 8191/8192 * 12 =
  // about +11.9985 st, which formatBend renders as '+12.00 st'.
  await sendMidi(page, [0xe0, 0x7f, 0x7f]);
  await expect(bend).toHaveText('+12.00 st');
});

test('unsupported browser shows the honest panel and no Enable button', async ({
  browser,
}) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'requestMIDIAccess', {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto(BASE_URL);

    const panel = page.locator('.fm1-midi');
    await expect(panel).toHaveAttribute('data-midi', 'unsupported');
    await expect(panel.locator('[data-midi-unsupported="true"]')).toHaveText(
      'MIDI input is not supported in this browser',
    );
    await expect(
      page.getByRole('button', { name: 'Enable MIDI input', exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('[data-testid="midi-enable"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
