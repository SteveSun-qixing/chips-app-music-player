import { describe, expect, it, vi } from 'vitest';

import {
  extractIntentFromForwardedPayload,
  extractIntentFromPluginInit,
  KernelFileRelay,
} from '../src/services/file-relay';

describe('file relay intent extraction', () => {
  it('extracts forwarded intent from plugin init payload', () => {
    const intent = extractIntentFromPluginInit({
      launchParams: {
        reason: 'file-open',
        source: 'kernel',
        requestedAt: '2026-02-23T10:00:00.000Z',
        file: {
          path: '/tmp/demo.flac',
          extension: '.flac',
          kind: 'media',
        },
      },
    });

    expect(intent).toEqual({
      path: '/tmp/demo.flac',
      extension: '.flac',
      kind: 'media',
      source: 'kernel',
      reason: 'file-open',
      requestedAt: '2026-02-23T10:00:00.000Z',
    });
  });

  it('extracts forwarded intent from generic forwarded payload', () => {
    const intent = extractIntentFromForwardedPayload({
      path: '/tmp/demo.lrc',
      source: 'bridge-event',
    });

    expect(intent).toEqual({
      path: '/tmp/demo.lrc',
      extension: '.lrc',
      source: 'bridge-event',
    });
  });
});

describe('KernelFileRelay dedupe', () => {
  it('ignores duplicated plugin-init payload', () => {
    const relay = new KernelFileRelay();
    const handler = vi.fn();

    relay.dispatchRawPluginInit(
      {
        launchParams: {
          file: {
            path: '/tmp/demo.mp3',
            extension: '.mp3',
          },
          requestedAt: '2026-02-23T10:00:00.000Z',
        },
      },
      handler,
    );

    relay.dispatchRawPluginInit(
      {
        launchParams: {
          file: {
            path: '/tmp/demo.mp3',
            extension: '.mp3',
          },
          requestedAt: '2026-02-23T10:00:00.000Z',
        },
      },
      handler,
    );

    expect(handler).toHaveBeenCalledTimes(1);
  });
});
