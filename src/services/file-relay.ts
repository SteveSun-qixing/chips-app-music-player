import { subscribeBridgeEvent } from './bridge-client';
import { parsePluginInitPayload, subscribePluginInit } from './plugin-init';
import { getFileExtension } from './path-utils';
import type { ForwardedFileIntent, PluginInitPayload } from '../types/plugin-init';

interface ForwardedFilePayload {
  file?: {
    path?: string;
    extension?: string;
    kind?: string;
  };
  path?: string;
  extension?: string;
  kind?: string;
  source?: string;
  reason?: string;
  requestedAt?: string;
}

function normalizeIntent(raw: ForwardedFilePayload): ForwardedFileIntent | null {
  const pathCandidate = (raw.file?.path ?? raw.path ?? '').trim();
  if (pathCandidate.length === 0) {
    return null;
  }

  const normalizedExtension = (raw.file?.extension ?? raw.extension ?? getFileExtension(pathCandidate)).toLowerCase();
  if (normalizedExtension.length === 0) {
    return null;
  }

  return {
    path: pathCandidate,
    extension: normalizedExtension,
    ...(raw.file?.kind ? { kind: raw.file.kind } : {}),
    ...(raw.source ? { source: raw.source } : {}),
    ...(raw.reason ? { reason: raw.reason } : {}),
    ...(raw.requestedAt ? { requestedAt: raw.requestedAt } : {}),
  };
}

function toPayloadRecord(value: unknown): ForwardedFilePayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const fileCandidate = candidate.file;
  const file =
    fileCandidate && typeof fileCandidate === 'object' && !Array.isArray(fileCandidate)
      ? {
          ...(typeof (fileCandidate as Record<string, unknown>).path === 'string'
            ? { path: (fileCandidate as Record<string, unknown>).path as string }
            : {}),
          ...(typeof (fileCandidate as Record<string, unknown>).extension === 'string'
            ? { extension: (fileCandidate as Record<string, unknown>).extension as string }
            : {}),
          ...(typeof (fileCandidate as Record<string, unknown>).kind === 'string'
            ? { kind: (fileCandidate as Record<string, unknown>).kind as string }
            : {}),
        }
      : undefined;

  return {
    ...(typeof candidate.path === 'string' ? { path: candidate.path } : {}),
    ...(typeof candidate.extension === 'string' ? { extension: candidate.extension } : {}),
    ...(typeof candidate.kind === 'string' ? { kind: candidate.kind } : {}),
    ...(typeof candidate.source === 'string' ? { source: candidate.source } : {}),
    ...(typeof candidate.reason === 'string' ? { reason: candidate.reason } : {}),
    ...(typeof candidate.requestedAt === 'string' ? { requestedAt: candidate.requestedAt } : {}),
    ...(file ? { file } : {}),
  };
}

export function extractIntentFromPluginInit(payload: PluginInitPayload): ForwardedFileIntent | null {
  return normalizeIntent({
    file: {
      path: payload.launchParams?.file?.path,
      extension: payload.launchParams?.file?.extension,
      kind: payload.launchParams?.file?.kind,
    },
    source: payload.launchParams?.source,
    reason: payload.launchParams?.reason,
    requestedAt: payload.launchParams?.requestedAt,
  });
}

export function extractIntentFromForwardedPayload(payload: unknown): ForwardedFileIntent | null {
  const record = toPayloadRecord(payload);
  if (!record) {
    return null;
  }

  return normalizeIntent(record);
}

export class KernelFileRelay {
  private lastFingerprint = '';

  public start(handler: (intent: ForwardedFileIntent) => void): () => void {
    const stopPluginInit = subscribePluginInit((payload) => {
      const intent = extractIntentFromPluginInit(payload);
      if (intent) {
        this.dispatchIntent(intent, handler);
      }
    });

    const stopForwardedEvent = subscribeBridgeEvent('file.forwarded', (payload: unknown) => {
      const intent = extractIntentFromForwardedPayload(payload);
      if (intent) {
        this.dispatchIntent(intent, handler);
      }
    });

    const stopLegacyEvent = subscribeBridgeEvent('music-player.file-forwarded', (payload: unknown) => {
      const intent = extractIntentFromForwardedPayload(payload);
      if (intent) {
        this.dispatchIntent(intent, handler);
      }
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

    const intent = extractIntentFromPluginInit(parsed);
    if (intent) {
      this.dispatchIntent(intent, handler);
    }
  }

  private dispatchIntent(intent: ForwardedFileIntent, handler: (intent: ForwardedFileIntent) => void): void {
    const fingerprint = `${intent.path}|${intent.extension}|${intent.requestedAt ?? ''}`;
    if (fingerprint === this.lastFingerprint) {
      return;
    }

    this.lastFingerprint = fingerprint;
    handler(intent);
  }
}
