import { describe, expect, it } from 'vitest';

import {
  buildForwardFingerprint,
  extractPathsFromDropData,
  parseForwardPayload
} from '../src/runtime/file-transit';

describe('parseForwardPayload', () => {
  it('parses plugin-init launch payload', () => {
    const parsed = parseForwardPayload({
      launchParams: {
        source: 'kernel',
        reason: 'file-open',
        requestedAt: '2026-02-23T12:00:00.000Z',
        file: {
          path: '/tmp/demo.mp3',
          extension: '.mp3',
          kind: 'media'
        }
      }
    });

    expect(parsed).toEqual({
      paths: ['/tmp/demo.mp3'],
      source: 'kernel',
      reason: 'file-open',
      requestedAt: '2026-02-23T12:00:00.000Z',
      extension: '.mp3',
      kind: 'media'
    });
  });

  it('accepts forwarded path arrays and file records', () => {
    const parsed = parseForwardPayload({
      source: 'bridge-event',
      paths: ['/tmp/a.mp3', '/tmp/a.mp3', ''],
      files: [{ path: '/tmp/b.lrc' }, '/tmp/c.jpg']
    });

    expect(parsed).toEqual({
      paths: ['/tmp/a.mp3', '/tmp/b.lrc', '/tmp/c.jpg'],
      source: 'bridge-event',
      reason: '',
      requestedAt: '',
      extension: '',
      kind: ''
    });
  });

  it('normalizes timestamp aliases as requestedAt', () => {
    const parsed = parseForwardPayload({
      path: '/tmp/demo.mp3',
      timestamp: 1708689600000
    });

    expect(parsed).toEqual({
      paths: ['/tmp/demo.mp3'],
      source: '',
      reason: '',
      requestedAt: '2024-02-23T12:00:00.000Z',
      extension: '',
      kind: ''
    });
  });

  it('returns null when no usable path exists', () => {
    expect(parseForwardPayload({})).toBeNull();
    expect(parseForwardPayload({ file: { path: '' } })).toBeNull();
  });
});

describe('buildForwardFingerprint', () => {
  it('builds deterministic fingerprint for dedupe', () => {
    expect(
      buildForwardFingerprint({
        paths: ['/tmp/demo.mp3'],
        source: '',
        reason: '',
        requestedAt: '2026-02-23T12:00:00.000Z'
      })
    ).toBe('/tmp/demo.mp3|2026-02-23T12:00:00.000Z');
  });

  it('normalizes path order before generating fingerprint', () => {
    expect(
      buildForwardFingerprint({
        paths: ['/tmp/b.lrc', '/tmp/a.mp3', '/tmp/a.mp3'],
        source: '',
        reason: '',
        requestedAt: '2026-02-23T12:00:00.000Z'
      })
    ).toBe('/tmp/a.mp3|/tmp/b.lrc|2026-02-23T12:00:00.000Z');
  });
});

describe('extractPathsFromDropData', () => {
  it('extracts file paths from dropped file list', () => {
    const paths = extractPathsFromDropData({
      files: [{ path: '/tmp/a.mp3' }, { path: '/tmp/a.mp3' }, { path: '/tmp/b.lrc' }]
    });

    expect(paths).toEqual(['/tmp/a.mp3', '/tmp/b.lrc']);
  });

  it('extracts file paths from uri list', () => {
    const paths = extractPathsFromDropData({
      uriList: '# comment\nfile:///tmp/a.mp3\nfile:///tmp/b%20space.lrc',
      plainText: 'file:///tmp/c.jpg'
    });

    expect(paths).toEqual(['/tmp/a.mp3', '/tmp/b space.lrc', '/tmp/c.jpg']);
  });

  it('ignores unsupported uri format', () => {
    const paths = extractPathsFromDropData({
      uriList: 'https://example.com/file.mp3\nnot-a-uri'
    });

    expect(paths).toEqual([]);
  });

  it('accepts raw local paths from plain text payload', () => {
    const paths = extractPathsFromDropData({
      plainText: '/tmp/raw-a.mp3\nC:\\music\\raw-b.lrc'
    });

    expect(paths).toEqual(['/tmp/raw-a.mp3', 'C:\\music\\raw-b.lrc']);
  });

  it('extracts paths from drag items when files list is empty', () => {
    const paths = extractPathsFromDropData({
      items: [
        {
          kind: 'file',
          getAsFile: () => ({ path: '/tmp/from-item.mp3' })
        },
        {
          kind: 'file',
          path: '/tmp/from-item-cover.jpg'
        }
      ]
    });

    expect(paths).toEqual(['/tmp/from-item.mp3', '/tmp/from-item-cover.jpg']);
  });

  it('supports quoted text payload and DownloadURL format', () => {
    const paths = extractPathsFromDropData({
      text: '"file:///tmp/quoted.mp3"\0audio/mpeg:demo:file:///tmp/from-download-url.lrc',
      downloadUrl: 'audio/mpeg:song:file:///tmp/drop-data.png'
    });

    expect(paths).toEqual(['/tmp/quoted.mp3', '/tmp/from-download-url.lrc', '/tmp/drop-data.png']);
  });

  it('preserves host information for file uri with network share', () => {
    const paths = extractPathsFromDropData({
      uriList: 'file://server/share/music.mp3'
    });

    expect(paths).toEqual(['//server/share/music.mp3']);
  });
});
