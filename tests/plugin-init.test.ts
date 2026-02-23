import { describe, expect, it } from 'vitest';

import { parsePluginInitPayload } from '../src/services/plugin-init';

describe('parsePluginInitPayload', () => {
  it('parses plugin-init payload with launch file details', () => {
    const parsed = parsePluginInitPayload({
      pluginId: 'chips-official.music-player',
      launchParams: {
        reason: 'file-open',
        source: 'kernel',
        requestedAt: '2026-02-23T10:00:00.000Z',
        file: {
          path: '/tmp/demo.mp3',
          extension: '.mp3',
          kind: 'media',
        },
      },
      timestamp: 100,
    });

    expect(parsed).toEqual({
      pluginId: 'chips-official.music-player',
      launchParams: {
        reason: 'file-open',
        source: 'kernel',
        requestedAt: '2026-02-23T10:00:00.000Z',
        file: {
          path: '/tmp/demo.mp3',
          extension: '.mp3',
          kind: 'media',
        },
      },
      timestamp: 100,
    });
  });

  it('returns null for invalid payload', () => {
    expect(parsePluginInitPayload(null)).toBeNull();
    expect(parsePluginInitPayload('invalid')).toBeNull();
  });
});
