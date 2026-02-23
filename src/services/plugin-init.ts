import type { PluginInitPayload } from '../types/plugin-init';

const PLUGIN_INIT_EVENT = 'chips:plugin-init';

type PluginInitListener = (payload: PluginInitPayload) => void;

const listeners = new Set<PluginInitListener>();
let pendingPayload: PluginInitPayload | null = null;
let attached = false;

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

export function parsePluginInitPayload(payload: unknown): PluginInitPayload | null {
  const record = toRecord(payload);
  if (!record) {
    return null;
  }

  const launchParamsRecord = toRecord(record.launchParams);
  const fileRecord = toRecord(launchParamsRecord?.file);

  const parsedLaunchParams = launchParamsRecord
    ? {
        ...(typeof launchParamsRecord.reason === 'string' ? { reason: launchParamsRecord.reason } : {}),
        ...(typeof launchParamsRecord.source === 'string' ? { source: launchParamsRecord.source } : {}),
        ...(typeof launchParamsRecord.requestedAt === 'string'
          ? { requestedAt: launchParamsRecord.requestedAt }
          : {}),
        ...(fileRecord
          ? {
              file: {
                ...(typeof fileRecord.path === 'string' ? { path: fileRecord.path } : {}),
                ...(typeof fileRecord.extension === 'string' ? { extension: fileRecord.extension } : {}),
                ...(typeof fileRecord.kind === 'string' ? { kind: fileRecord.kind } : {}),
              },
            }
          : {}),
      }
    : undefined;

  const parsed: PluginInitPayload = {
    ...(typeof record.pluginId === 'string' ? { pluginId: record.pluginId } : {}),
    ...(parsedLaunchParams ? { launchParams: parsedLaunchParams } : {}),
    ...(typeof record.timestamp === 'number' ? { timestamp: record.timestamp } : {}),
  };

  return parsed;
}

function dispatchPluginInit(payload: PluginInitPayload): void {
  if (listeners.size === 0) {
    pendingPayload = payload;
    return;
  }

  for (const listener of listeners) {
    listener(payload);
  }
}

function handlePluginInitEvent(event: Event): void {
  const customEvent = event as CustomEvent<unknown>;
  const parsed = parsePluginInitPayload(customEvent.detail);
  if (!parsed) {
    return;
  }

  dispatchPluginInit(parsed);
}

export function ensurePluginInitListener(): void {
  if (attached || typeof window === 'undefined') {
    return;
  }

  window.addEventListener(PLUGIN_INIT_EVENT, handlePluginInitEvent as EventListener);
  attached = true;
}

export function subscribePluginInit(listener: PluginInitListener): () => void {
  ensurePluginInitListener();
  listeners.add(listener);

  if (pendingPayload) {
    const payload = pendingPayload;
    pendingPayload = null;
    listener(payload);
  }

  return () => {
    listeners.delete(listener);
  };
}

export function __resetPluginInitForTests(): void {
  listeners.clear();
  pendingPayload = null;

  if (attached && typeof window !== 'undefined') {
    window.removeEventListener(PLUGIN_INIT_EVENT, handlePluginInitEvent as EventListener);
  }

  attached = false;
}
