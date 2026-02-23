import { describe, expect, it } from 'vitest';

import { findActiveLyricIndex, parseLrc } from '../src/services/lrc-parser';

describe('parseLrc', () => {
  it('parses time tags and keeps sorted lyric lines', () => {
    const lines = parseLrc('[00:10.00]Line B\n[00:05.50]Line A\n[00:10.00][00:12.00]Line B');

    expect(lines).toEqual([
      { time: 5.5, text: 'Line A' },
      { time: 10, text: 'Line B' },
      { time: 12, text: 'Line B' },
    ]);
  });

  it('ignores empty lyric text', () => {
    const lines = parseLrc('[00:01.00] \n[00:02.00]Valid');
    expect(lines).toEqual([{ time: 2, text: 'Valid' }]);
  });
});

describe('findActiveLyricIndex', () => {
  const lines = [
    { time: 1, text: 'A' },
    { time: 3, text: 'B' },
    { time: 5, text: 'C' },
  ];

  it('returns active lyric index for current time', () => {
    expect(findActiveLyricIndex(lines, 0.5)).toBe(-1);
    expect(findActiveLyricIndex(lines, 1.2)).toBe(0);
    expect(findActiveLyricIndex(lines, 3.8)).toBe(1);
    expect(findActiveLyricIndex(lines, 5.2)).toBe(2);
  });
});
