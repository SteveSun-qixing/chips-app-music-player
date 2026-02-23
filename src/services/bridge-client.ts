import type {
  BridgeFileExistsResult,
  BridgeFileReadResult,
  BridgeInvokeError,
  BridgePluginSelfInfo,
  ChipsBridge,
} from '../types/bridge';

const BRIDGE_UNAVAILABLE_CODE = 'BRIDGE_UNAVAILABLE';

function toBridgeError(error: unknown): BridgeInvokeError {
  if (error instanceof Error) {
    return error as BridgeInvokeError;
  }

  if (typeof error === 'object' && error !== null) {
    const candidate = error as Record<string, unknown>;
    const message = typeof candidate.message === 'string' ? candidate.message : 'Unknown bridge error';
    const bridgeError = new Error(message) as BridgeInvokeError;
    bridgeError.code = typeof candidate.code === 'string' ? candidate.code : undefined;
    bridgeError.details = candidate.details;
    bridgeError.cause = error;
    return bridgeError;
  }

  const fallback = new Error(String(error)) as BridgeInvokeError;
  fallback.cause = error;
  return fallback;
}

function requireBridge(): ChipsBridge {
  if (typeof window === 'undefined' || !window.chips || typeof window.chips.invoke !== 'function') {
    const error = new Error('window.chips.invoke is unavailable') as BridgeInvokeError;
    error.code = BRIDGE_UNAVAILABLE_CODE;
    throw error;
  }

  return window.chips as ChipsBridge;
}

export async function invokeBridge<T>(namespace: string, action: string, params?: unknown): Promise<T> {
  try {
    const bridge = requireBridge();
    return await bridge.invoke<T>(namespace, action, params);
  } catch (error: unknown) {
    throw toBridgeError(error);
  }
}

export async function readFileAsBase64(path: string): Promise<BridgeFileReadResult> {
  return invokeBridge<BridgeFileReadResult>('file', 'read', {
    path,
    encoding: 'base64',
    mode: 'buffer',
  });
}

export async function readFileAsText(path: string): Promise<string> {
  const response = await invokeBridge<BridgeFileReadResult>('file', 'read', {
    path,
    encoding: 'utf8',
  });

  if (response.encoding !== 'utf8') {
    throw new Error(`Unexpected text encoding: ${response.encoding}`);
  }

  return response.content;
}

export async function fileExists(path: string): Promise<boolean> {
  const response = await invokeBridge<BridgeFileExistsResult>('file', 'exists', { path });
  return response.exists;
}

export async function setWindowTitle(title: string): Promise<void> {
  const bridge = requireBridge();
  await bridge.window.setTitle(title);
}

export async function getPluginSelfInfo(): Promise<BridgePluginSelfInfo | null> {
  try {
    const bridge = requireBridge();
    return await bridge.plugin.getSelf();
  } catch {
    return null;
  }
}

export function subscribeBridgeEvent<TPayload>(eventName: string, handler: (payload: TPayload) => void): () => void {
  try {
    const bridge = requireBridge();
    return bridge.on(eventName, handler);
  } catch {
    return () => undefined;
  }
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
