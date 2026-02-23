export interface ParsedForwardPayload {
  paths: string[];
  requestedAt: string;
}

interface DropDataPayload {
  files?: ArrayLike<unknown> | null;
  uriList?: string;
  plainText?: string;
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

function decodeFileUri(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol !== 'file:') {
      return null;
    }

    const pathname = decodeURIComponent(parsed.pathname);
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

  if (line.startsWith('/') || /^[A-Za-z]:[\\/]/.test(line)) {
    return line;
  }

  return null;
}

export function parseForwardPayload(payload: unknown): ParsedForwardPayload | null {
  const root = toRecord(payload);
  if (!root) {
    return null;
  }

  const launchParams = toRecord(root.launchParams);
  const nestedFile = toRecord(launchParams?.file) ?? toRecord(root.file);
  const paths: string[] = [];

  if (nestedFile?.path && typeof nestedFile.path === 'string' && nestedFile.path.trim()) {
    paths.push(nestedFile.path.trim());
  }

  if (typeof root.path === 'string' && root.path.trim()) {
    paths.push(root.path.trim());
  }

  if (Array.isArray(root.paths)) {
    for (const entry of root.paths) {
      if (typeof entry === 'string' && entry.trim()) {
        paths.push(entry.trim());
      }
    }
  }

  if (Array.isArray(root.files)) {
    for (const entry of root.files) {
      if (typeof entry === 'string' && entry.trim()) {
        paths.push(entry.trim());
        continue;
      }

      const record = toRecord(entry);
      if (record?.path && typeof record.path === 'string' && record.path.trim()) {
        paths.push(record.path.trim());
      }
    }
  }

  const requestedAt =
    typeof launchParams?.requestedAt === 'string' && launchParams.requestedAt.trim()
      ? launchParams.requestedAt.trim()
      : typeof root.requestedAt === 'string' && root.requestedAt.trim()
        ? root.requestedAt.trim()
        : '';

  const uniquePaths = [...new Set(paths)];
  if (uniquePaths.length === 0) {
    return null;
  }

  return {
    paths: uniquePaths,
    requestedAt
  };
}

export function buildForwardFingerprint(payload: ParsedForwardPayload): string {
  return `${payload.paths.join('|')}|${payload.requestedAt}`;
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

  const uriSources = [payload.uriList, payload.plainText];
  for (const source of uriSources) {
    if (typeof source !== 'string' || source.trim().length === 0) {
      continue;
    }

    const lines = source.split(/\r?\n/);
    for (const line of lines) {
      const uri = line.trim();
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
      }
    }
  }

  return [...new Set(paths)];
}
