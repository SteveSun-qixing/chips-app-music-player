export interface ParsedForwardPayload {
  paths: string[];
  source: string;
  reason: string;
  requestedAt: string;
  extension?: string;
  kind?: string;
}

interface DropDataPayload {
  files?: ArrayLike<unknown> | null;
  items?: ArrayLike<unknown> | null;
  uriList?: string;
  plainText?: string;
  text?: string;
  downloadUrl?: string;
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function normalizePath(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const path = value.trim();
  return path.length > 0 ? path : null;
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value === 'string') {
    const timestamp = value.trim();
    return timestamp.length > 0 ? timestamp : null;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  return new Date(value).toISOString();
}

function normalizeOptionalText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function decodeFileUri(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'file:') {
      return null;
    }

    const pathname = decodeURIComponent(parsed.pathname);
    if (parsed.host && parsed.host !== 'localhost') {
      const normalizedPath = pathname.replace(/^\/+/, '/');
      return `//${parsed.host}${normalizedPath}`;
    }

    if (!pathname) {
      return null;
    }

    if (/^\/[A-Za-z]:\//.test(pathname)) {
      return pathname.slice(1);
    }

    return pathname;
  } catch {
    return null;
  }
}

function parsePossibleLocalPath(value: string): string | null {
  const line = value.trim();
  if (!line) {
    return null;
  }

  if (
    line.startsWith('/') ||
    line.startsWith('\\\\') ||
    line.startsWith('//') ||
    /^[A-Za-z]:[\\/]/.test(line)
  ) {
    return line;
  }

  return null;
}

function normalizeDropLine(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }

  return trimmed;
}

function parseDownloadUrlEntry(value: string): string | null {
  const segments = value.split(':');
  if (segments.length < 3) {
    return null;
  }

  const candidate = normalizeDropLine(segments.slice(2).join(':'));
  if (!candidate) {
    return null;
  }

  return decodeFileUri(candidate) || parsePossibleLocalPath(candidate);
}

function appendPath(target: string[], value: unknown): void {
  const normalized = normalizePath(value);
  if (normalized) {
    target.push(normalized);
  }
}

function appendPathArray(target: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    return;
  }

  for (const entry of value) {
    appendPath(target, entry);
  }
}

function appendFilePath(target: string[], value: unknown): void {
  const record = toRecord(value);
  appendPath(target, record?.path);
}

function appendFilePathFromDropItem(target: string[], value: unknown): void {
  const record = toRecord(value);
  if (!record) {
    return;
  }

  appendPath(target, record.path);
  appendFilePath(target, record.file);

  const getAsFile = record.getAsFile;
  if (typeof getAsFile !== 'function') {
    return;
  }

  try {
    const file = getAsFile.call(value);
    appendFilePath(target, file);
  } catch {
    // ignore malformed drag item
  }
}

function appendFileEntries(target: string[], value: unknown): void {
  if (!Array.isArray(value)) {
    return;
  }

  for (const entry of value) {
    appendPath(target, entry);
    appendFilePath(target, entry);
  }
}

function appendPathsFromRecord(target: string[], record: Record<string, unknown> | null): void {
  if (!record) {
    return;
  }

  appendPath(target, record.path);
  appendPathArray(target, record.paths);
  appendFilePath(target, record.file);
  appendFileEntries(target, record.files);
}

function pickRequestedAt(
  launchParams: Record<string, unknown> | null,
  root: Record<string, unknown>
): string {
  const candidates = [
    normalizeTimestamp(launchParams?.requestedAt),
    normalizeTimestamp(root.requestedAt),
    normalizeTimestamp(launchParams?.timestamp),
    normalizeTimestamp(root.timestamp),
    normalizeTimestamp(launchParams?.time),
    normalizeTimestamp(root.time),
  ];

  for (const candidate of candidates) {
    if (candidate) {
      return candidate;
    }
  }

  return '';
}

function pickOptionalText(
  launchParams: Record<string, unknown> | null,
  root: Record<string, unknown>,
  launchKey: string,
  rootKey: string,
  launchFallbackKey?: string,
  rootFallbackKey?: string
): string {
  const candidates = [
    normalizeOptionalText(launchParams?.[launchKey]),
    normalizeOptionalText(root[rootKey]),
  ];

  if (launchFallbackKey) {
    candidates.push(normalizeOptionalText(launchParams?.[launchFallbackKey]));
  }

  if (rootFallbackKey) {
    candidates.push(normalizeOptionalText(root[rootFallbackKey]));
  }

  for (const candidate of candidates) {
    if (candidate) {
      return candidate;
    }
  }

  return '';
}

export function parseForwardPayload(payload: unknown): ParsedForwardPayload | null {
  const root = toRecord(payload);
  if (!root) {
    return null;
  }

  const launchParams = toRecord(root.launchParams);
  const paths: string[] = [];
  appendPathsFromRecord(paths, launchParams);
  appendPathsFromRecord(paths, root);

  const uniquePaths = [...new Set(paths)];
  if (uniquePaths.length === 0) {
    return null;
  }

  const launchFile = toRecord(launchParams?.file);
  const rootFile = toRecord(root.file);
  const extension =
    normalizeOptionalText(launchFile?.extension) ||
    normalizeOptionalText(rootFile?.extension) ||
    normalizeOptionalText(root.extension);
  const kind =
    normalizeOptionalText(launchFile?.kind) ||
    normalizeOptionalText(rootFile?.kind) ||
    normalizeOptionalText(root.kind);

  return {
    paths: uniquePaths,
    source: pickOptionalText(launchParams, root, 'source', 'source', 'from', 'from'),
    reason: pickOptionalText(launchParams, root, 'reason', 'reason', 'trigger', 'trigger'),
    requestedAt: pickRequestedAt(launchParams, root),
    extension,
    kind
  };
}

export function buildForwardFingerprint(payload: ParsedForwardPayload): string {
  const normalizedPaths = [...new Set(payload.paths.map((path) => path.trim()).filter(Boolean))].sort();
  return `${normalizedPaths.join('|')}|${payload.requestedAt}`;
}

export function extractPathsFromDropData(payload: DropDataPayload): string[] {
  const paths: string[] = [];

  if (payload.files) {
    for (let index = 0; index < payload.files.length; index += 1) {
      const entry = payload.files[index];
      const record = toRecord(entry);
      const path = normalizePath(record?.path);
      if (path) {
        paths.push(path);
      }
    }
  }

  if (payload.items) {
    for (let index = 0; index < payload.items.length; index += 1) {
      appendFilePathFromDropItem(paths, payload.items[index]);
    }
  }

  const textSources = [payload.uriList, payload.plainText, payload.text, payload.downloadUrl];
  for (const source of textSources) {
    if (typeof source !== 'string' || source.trim().length === 0) {
      continue;
    }

    const lines = source.split(/[\r\n\0]+/);
    for (const line of lines) {
      const uri = normalizeDropLine(line);
      if (!uri || uri.startsWith('#')) {
        continue;
      }

      const decodedUriPath = decodeFileUri(uri);
      if (decodedUriPath) {
        paths.push(decodedUriPath);
        continue;
      }

      const rawPath = parsePossibleLocalPath(uri);
      if (rawPath) {
        paths.push(rawPath);
        continue;
      }

      const downloadUrlPath = parseDownloadUrlEntry(uri);
      if (downloadUrlPath) {
        paths.push(downloadUrlPath);
      }
    }
  }

  return [...new Set(paths)];
}
