import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MicPanel, MicPanelView } from './MicPanel.tsx';
import type { MicPanelViewProps } from './MicPanel.tsx';

const noop = (): void => {};

function view(overrides: Partial<MicPanelViewProps> = {}): string {
  const props: MicPanelViewProps = {
    support: true,
    status: 'idle',
    message: '',
    take: null,
    padIndex: 0,
    persistent: true,
    onRecord: noop,
    onStop: noop,
    onAssign: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<MicPanelView {...props} />);
}

describe('MicPanel support', () => {
  it('shows the honest unsupported message and no button when navigator has no getUserMedia', () => {
    const html = renderToStaticMarkup(
      <MicPanel
        nav={{}}
        padIndex={0}
        onRecorded={noop}
        onAssign={noop}
      />,
    );
    expect(html).toContain('data-mic="unsupported"');
    expect(html).toContain(
      'Microphone recording is not supported in this browser',
    );
    expect(html).toContain('data-mic-unsupported="true"');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('data-testid="mic-record"');
  });

  it('shows the Record sample button when supported', () => {
    const nav = {
      mediaDevices: {
        getUserMedia: async () => ({
          getTracks: () => [],
        }),
      },
    };
    const html = renderToStaticMarkup(
      <MicPanel
        nav={nav}
        padIndex={0}
        onRecorded={noop}
        onAssign={noop}
      />,
    );
    expect(html).toContain('data-mic="idle"');
    expect(html).toContain('data-testid="mic-record"');
    expect(html).toContain('>Record sample</button>');
    expect(html).not.toMatch(/data-testid="mic-record"[^>]*disabled/);
    expect(html).toContain('data-mic-status="idle"');
    expect(html).not.toContain('data-testid="mic-assign"');
  });
});

describe('MicPanelView states', () => {
  it('shows Recording… with Stop enabled and Record disabled while recording', () => {
    const html = view({ status: 'recording' });
    expect(html).toContain('data-mic="recording"');
    expect(html).toContain('data-mic-status="recording"');
    expect(html).toContain('Recording…');
    expect(html).toMatch(/data-testid="mic-stop"/);
    expect(html).not.toMatch(/data-testid="mic-stop"[^>]*disabled/);
    expect(html).toMatch(/data-testid="mic-record"[^>]*disabled/);
    expect(html).not.toContain('data-testid="mic-assign"');
  });

  it('shows the recorded name, saved confirmation and Assign to pad N when ready', () => {
    const html = view({
      status: 'ready',
      take: { name: 'Take 1', durationMs: 500 },
      padIndex: 2,
    });
    expect(html).toContain('data-mic="ready"');
    expect(html).toContain('data-mic-saved="true"');
    expect(html).toContain('>Saved<');
    expect(html).toContain('data-mic-take="Take 1"');
    expect(html).toContain('Take 1 (0.50 s)');
    expect(html).toContain('data-testid="mic-assign"');
    expect(html).toContain('Assign to pad 3');
  });

  it('shows the error message in an alert when recording fails', () => {
    const html = view({
      status: 'error',
      message: 'Microphone permission was denied. Allow microphone access and try again.',
    });
    expect(html).toContain('data-mic="error"');
    expect(html).toContain('data-mic-error="true"');
    expect(html).toContain('role="alert"');
    expect(html).toContain(
      'Microphone permission was denied. Allow microphone access and try again.',
    );
    expect(html).not.toContain('data-testid="mic-assign"');
  });

  it('shows a memory-only notice when the PCM store is not persistent', () => {
    const html = view({ persistent: false });
    expect(html).toContain('data-mic-notice="memory"');
    expect(html).toContain('Recordings are kept in memory only');
    expect(view({ persistent: true })).not.toContain('data-mic-notice');
  });

  it('renders the unsupported message with no dead button when support is false', () => {
    const html = view({ support: false, status: 'idle' });
    expect(html).toContain('data-mic="unsupported"');
    expect(html).not.toContain('<button');
  });
});
