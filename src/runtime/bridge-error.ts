interface BridgeErrorMeta {
  codes: string[];
  messages: string[];
}

export interface BridgeErrorSummary {
  code: string | null;
  message: string;
}

const NESTED_ERROR_KEYS = ['error', 'cause', 'details'] as const;
const PERMISSION_DENIED_CODES = new Set(['PERMISSION_DENIED', 'PERMISSION_NOT_DECLARED']);
const FALLBACK_MESSAGE = 'Unknown bridge error';
const PERMISSION_TOKEN_PATTERN = /\b[a-z][a-z0-9_-]*\.[a-z][a-z0-9_.-]*\b/gi;

function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function collectBridgeErrorMeta(error: unknown): BridgeErrorMeta {
  const queue: unknown[] = [error];
  const visited = new Set<object>();
  const codes: string[] = [];
  const messages: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }

    if (typeof current !== 'object') {
      const text = normalizeText(current);
      if (text) {
        messages.push(text);
      }
      continue;
    }

    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    const record = current as Record<string, unknown>;

    const codeText = normalizeText(record.code);
    if (codeText) {
      codes.push(codeText.toUpperCase());
    }

    const messageText = normalizeText(record.message);
    if (messageText) {
      messages.push(messageText);
    }

    for (const key of NESTED_ERROR_KEYS) {
      const nested = record[key];
      if (nested) {
        queue.push(nested);
      }
    }
  }

  return { codes, messages };
}

function extractPermissionTokens(messages: string[]): Set<string> {
  const tokens = new Set<string>();

  for (const message of messages) {
    const matches = message.toLowerCase().match(PERMISSION_TOKEN_PATTERN);
    if (!matches) {
      continue;
    }

    for (const token of matches) {
      tokens.add(token);
    }
  }

  return tokens;
}

function includesDialogKeyword(text: string): boolean {
  const normalized = text.toLowerCase();
  return (
    normalized.includes('dialog.open') ||
    normalized.includes('showopendialog') ||
    normalized.includes('open dialog') ||
    normalized.includes('file dialog') ||
    normalized.includes('对话框')
  );
}

function includesPermissionKeyword(text: string): boolean {
  const normalized = text.toLowerCase();
  return (
    normalized.includes('permission') ||
    normalized.includes('权限') ||
    normalized.includes('denied') ||
    normalized.includes('not declared')
  );
}

function pickPreferredMessage(messages: string[]): string {
  for (const message of messages) {
    if (includesDialogKeyword(message) || includesPermissionKeyword(message)) {
      return message;
    }
  }

  if (messages.length > 0) {
    return messages[0];
  }

  return FALLBACK_MESSAGE;
}

export function getBridgeErrorSummary(error: unknown): BridgeErrorSummary {
  const meta = collectBridgeErrorMeta(error);
  return {
    code: meta.codes[0] ?? null,
    message: pickPreferredMessage(meta.messages)
  };
}

export function isDialogOpenPermissionError(error: unknown): boolean {
  const meta = collectBridgeErrorMeta(error);
  const hasPermissionCode = meta.codes.some((code) => PERMISSION_DENIED_CODES.has(code));
  const permissionTokens = extractPermissionTokens(meta.messages);
  const combinedMessage = meta.messages.join(' ');

  if (hasPermissionCode) {
    if (permissionTokens.size > 0) {
      return permissionTokens.has('dialog.open');
    }

    return true;
  }

  if (!includesPermissionKeyword(combinedMessage)) {
    return false;
  }

  if (permissionTokens.size > 0) {
    return permissionTokens.has('dialog.open');
  }

  return includesDialogKeyword(combinedMessage);
}
