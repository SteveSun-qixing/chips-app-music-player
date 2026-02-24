import { describe, expect, it, vi } from 'vitest';

import {
  extractIntentsFromForwardedPayload,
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

  it('extracts multiple intents from normalized paths payload', () => {
    const intents = extractIntentsFromForwardedPayload({
      source: 'dialog',
      requestedAt: '2026-02-23T10:10:00.000Z',
      paths: ['/tmp/a.mp3', '/tmp/b.lrc'],
    });

    expect(intents).toEqual([
      {
        path: '/tmp/a.mp3',
        extension: '.mp3',
        source: 'dialog',
        requestedAt: '2026-02-23T10:10:00.000Z',
      },
      {
        path: '/tmp/b.lrc',
        extension: '.lrc',
        source: 'dialog',
        requestedAt: '2026-02-23T10:10:00.000Z',
      },
    ]);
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

  it('dispatches all paths once and dedupes different path orders', () => {
    const relay = new KernelFileRelay();
    const handler = vi.fn();

    relay.dispatchRawForwardedPayload(
      {
        paths: ['/tmp/a.mp3', '/tmp/b.lrc'],
        requestedAt: '2026-02-23T10:12:00.000Z',
      },
      handler,
    );

    relay.dispatchRawForwardedPayload(
      {
        paths: ['/tmp/b.lrc', '/tmp/a.mp3'],
        requestedAt: '2026-02-23T10:12:00.000Z',
      },
      handler,
    );

    expect(handler).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ path: '/tmp/a.mp3', extension: '.mp3' }),
    );
    expect(handler).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ path: '/tmp/b.lrc', extension: '.lrc' }),
    );
  });
});
