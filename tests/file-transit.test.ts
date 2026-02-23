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
        requestedAt: '2026-02-23T12:00:00.000Z',
        file: {
          path: '/tmp/demo.mp3'
        }
      }
    });

    expect(parsed).toEqual({
      paths: ['/tmp/demo.mp3'],
      requestedAt: '2026-02-23T12:00:00.000Z'
    });
  });

  it('accepts forwarded path arrays and file records', () => {
    const parsed = parseForwardPayload({
      paths: ['/tmp/a.mp3', '/tmp/a.mp3', ''],
      files: [{ path: '/tmp/b.lrc' }, '/tmp/c.jpg']
    });

    expect(parsed).toEqual({
      paths: ['/tmp/a.mp3', '/tmp/b.lrc', '/tmp/c.jpg'],
      requestedAt: ''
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
        requestedAt: '2026-02-23T12:00:00.000Z'
      })
    ).toBe('/tmp/demo.mp3|2026-02-23T12:00:00.000Z');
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
});
