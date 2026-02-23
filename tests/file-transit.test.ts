import { describe, expect, it } from 'vitest';

import { buildForwardFingerprint, parseForwardPayload } from '../src/runtime/file-transit';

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
