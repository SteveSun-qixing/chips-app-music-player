export interface ParsedForwardPayload {
  paths: string[];
  requestedAt: string;
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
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
