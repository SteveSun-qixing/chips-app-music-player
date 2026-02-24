import { subscribeBridgeEvent } from './bridge-client';
import { parsePluginInitPayload, subscribePluginInit } from './plugin-init';
import { getFileExtension } from './path-utils';
import { buildForwardFingerprint, parseForwardPayload } from '../runtime/file-transit';
import type { ForwardedFileIntent, PluginInitPayload } from '../types/plugin-init';

function normalizeIntent(
  path: string,
  source: string,
  reason: string,
  requestedAt: string,
  extensionHint: string,
  kind: string
): ForwardedFileIntent | null {
  const normalizedPath = path.trim();
  if (normalizedPath.length === 0) {
    return null;
  }

  const extension =
    (extensionHint && extensionHint.trim().toLowerCase()) || getFileExtension(normalizedPath).toLowerCase();
  if (extension.length === 0) {
    return null;
  }

  return {
    path: normalizedPath,
    extension,
    ...(kind ? { kind } : {}),
    ...(source ? { source } : {}),
    ...(reason ? { reason } : {}),
    ...(requestedAt ? { requestedAt } : {}),
  };
}

export function extractIntentsFromForwardedPayload(payload: unknown): ForwardedFileIntent[] {
  const parsed = parseForwardPayload(payload);
  if (!parsed) {
    return [];
  }

  const intents: ForwardedFileIntent[] = [];
  const extensionHint = parsed.paths.length === 1 ? (parsed.extension ?? '') : '';
  for (const path of parsed.paths) {
    const intent = normalizeIntent(
      path,
      parsed.source,
      parsed.reason,
      parsed.requestedAt,
      extensionHint,
      parsed.kind ?? ''
    );
    if (intent) {
      intents.push(intent);
    }
  }

  return intents;
}

export function extractIntentFromPluginInit(payload: PluginInitPayload): ForwardedFileIntent | null {
  return extractIntentsFromForwardedPayload(payload)[0] ?? null;
}

export function extractIntentFromForwardedPayload(payload: unknown): ForwardedFileIntent | null {
  return extractIntentsFromForwardedPayload(payload)[0] ?? null;
}

export class KernelFileRelay {
  private lastFingerprint = '';

  public start(handler: (intent: ForwardedFileIntent) => void): () => void {
    const stopPluginInit = subscribePluginInit((payload) => {
      this.dispatchPayload(payload, handler);
    });

    const stopForwardedEvent = subscribeBridgeEvent('file.forwarded', (payload: unknown) => {
      this.dispatchPayload(payload, handler);
    });

    const stopLegacyEvent = subscribeBridgeEvent('music-player.file-forwarded', (payload: unknown) => {
      this.dispatchPayload(payload, handler);
    });

    return () => {
      stopPluginInit();
      stopForwardedEvent();
      stopLegacyEvent();
    };
  }

  public dispatchRawPluginInit(payload: unknown, handler: (intent: ForwardedFileIntent) => void): void {
    const parsed = parsePluginInitPayload(payload);
    if (!parsed) {
      return;
    }

    this.dispatchPayload(parsed, handler);
  }

  public dispatchRawForwardedPayload(payload: unknown, handler: (intent: ForwardedFileIntent) => void): void {
    this.dispatchPayload(payload, handler);
  }

  private dispatchPayload(payload: unknown, handler: (intent: ForwardedFileIntent) => void): void {
    const intents = extractIntentsFromForwardedPayload(payload);
    if (intents.length === 0) {
      return;
    }

    const requestedAt = intents[0]?.requestedAt ?? '';
    const fingerprint = buildForwardFingerprint({
      paths: intents.map((intent) => intent.path),
      source: intents[0]?.source ?? '',
      reason: intents[0]?.reason ?? '',
      requestedAt,
    });
    if (fingerprint === this.lastFingerprint) {
      return;
    }

    this.lastFingerprint = fingerprint;
    intents.forEach((intent) => {
      handler(intent);
    });
  }
}
