import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readFileAsBase64, readFileAsText } from '../src/services/bridge-client';
import type { ChipsBridge } from '../src/types/bridge';

function createBridgeMock(): ChipsBridge {
  return {
    invoke: vi.fn(),
    on: vi.fn(() => () => undefined),
    window: {
      setTitle: vi.fn(),
    },
    plugin: {
      getSelf: vi.fn(),
    },
  };
}

describe('bridge-client file.read adaptive mode', () => {
  beforeEach(() => {
    (globalThis as { window?: { chips?: ChipsBridge } }).window = {
      chips: createBridgeMock(),
    };
  });

  it('uses stream mode when file.stat reports oversized payload', async () => {
    const chips = (globalThis as { window: { chips: ChipsBridge } }).window.chips;
    vi.mocked(chips.invoke).mockImplementation(async (_namespace, action) => {
      if (action === 'stat') {
        return { size: 20 * 1024 * 1024 };
      }

      return {
        content: 'QUJD',
        encoding: 'base64',
        size: 3,
      };
    });

    const response = await readFileAsBase64('/tmp/huge.flac');

    expect(response.content).toBe('QUJD');
    expect(chips.invoke).toHaveBeenNthCalledWith(1, 'file', 'stat', { path: '/tmp/huge.flac' });
    expect(chips.invoke).toHaveBeenNthCalledWith(2, 'file', 'read', {
      path: '/tmp/huge.flac',
      encoding: 'base64',
      mode: 'stream',
    });
  });

  it('retries with stream mode when buffer read returns FILE_TOO_LARGE', async () => {
    const chips = (globalThis as { window: { chips: ChipsBridge } }).window.chips;
    let readAttempts = 0;

    vi.mocked(chips.invoke).mockImplementation(async (_namespace, action) => {
      if (action === 'stat') {
        return { size: 8 * 1024 };
      }

      readAttempts += 1;
      if (readAttempts === 1) {
        const error = new Error('too large');
        (error as { code?: string }).code = 'FILE_TOO_LARGE';
        throw error;
      }

      return {
        content: 'RkFMTEJBQ0s=',
        encoding: 'base64',
        size: 8,
      };
    });

    const response = await readFileAsBase64('/tmp/large.mp3');

    expect(response.encoding).toBe('base64');
    expect(readAttempts).toBe(2);
    expect(chips.invoke).toHaveBeenNthCalledWith(2, 'file', 'read', {
      path: '/tmp/large.mp3',
      encoding: 'base64',
      mode: 'buffer',
    });
    expect(chips.invoke).toHaveBeenNthCalledWith(3, 'file', 'read', {
      path: '/tmp/large.mp3',
      encoding: 'base64',
      mode: 'stream',
    });
  });

  it('falls back to buffer mode when file.stat is unavailable', async () => {
    const chips = (globalThis as { window: { chips: ChipsBridge } }).window.chips;
    vi.mocked(chips.invoke).mockImplementation(async (_namespace, action) => {
      if (action === 'stat') {
        throw new Error('route not found');
      }

      return {
        content: 'hello',
        encoding: 'utf8',
        size: 5,
      };
    });

    const text = await readFileAsText('/tmp/lyrics.lrc');

    expect(text).toBe('hello');
    expect(chips.invoke).toHaveBeenNthCalledWith(1, 'file', 'stat', { path: '/tmp/lyrics.lrc' });
    expect(chips.invoke).toHaveBeenNthCalledWith(2, 'file', 'read', {
      path: '/tmp/lyrics.lrc',
      encoding: 'utf8',
      mode: 'buffer',
    });
  });
});
