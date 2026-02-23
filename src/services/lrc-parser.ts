export interface LyricLine {
  time: number;
  text: string;
}

const TIME_TAG_PATTERN = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

function parseTimeTag(match: RegExpExecArray): number {
  const minutes = Number.parseInt(match[1] ?? '0', 10);
  const seconds = Number.parseInt(match[2] ?? '0', 10);
  const fractionRaw = match[3] ?? '0';

  let milliseconds = 0;
  if (fractionRaw.length === 1) {
    milliseconds = Number.parseInt(fractionRaw, 10) * 100;
  } else if (fractionRaw.length === 2) {
    milliseconds = Number.parseInt(fractionRaw, 10) * 10;
  } else {
    milliseconds = Number.parseInt(fractionRaw.slice(0, 3), 10);
  }

  return minutes * 60 + seconds + milliseconds / 1000;
}

export function parseLrc(input: string): LyricLine[] {
  const normalized = input.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const entries: LyricLine[] = [];

  for (const line of lines) {
    const tags: number[] = [];
    TIME_TAG_PATTERN.lastIndex = 0;

    let match = TIME_TAG_PATTERN.exec(line);
    while (match) {
      tags.push(parseTimeTag(match));
      match = TIME_TAG_PATTERN.exec(line);
    }

    if (tags.length === 0) {
      continue;
    }

    const text = line.replace(TIME_TAG_PATTERN, '').trim();
    if (text.length === 0) {
      continue;
    }

    for (const time of tags) {
      entries.push({ time, text });
    }
  }

  entries.sort((left, right) => {
    if (left.time !== right.time) {
      return left.time - right.time;
    }

    return left.text.localeCompare(right.text);
  });

  const unique: LyricLine[] = [];
  for (const entry of entries) {
    const previous = unique[unique.length - 1];
    if (!previous || previous.time !== entry.time || previous.text !== entry.text) {
      unique.push(entry);
    }
  }

  return unique;
}

export function findActiveLyricIndex(lines: readonly LyricLine[], currentTime: number): number {
  if (lines.length === 0) {
    return -1;
  }

  let left = 0;
  let right = lines.length - 1;
  let answer = -1;

  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    const current = lines[middle];
    if (!current) {
      break;
    }

    if (current.time <= currentTime) {
      answer = middle;
      left = middle + 1;
    } else {
      right = middle - 1;
    }
  }

  return answer;
}
