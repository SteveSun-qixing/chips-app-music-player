import type {
  BridgeFileExistsResult,
  BridgeFileReadResult,
  BridgeFileStatResult,
  BridgeInvokeError,
  BridgePluginSelfInfo,
  ChipsBridge,
} from '../types/bridge';

const BRIDGE_UNAVAILABLE_CODE = 'BRIDGE_UNAVAILABLE';
const FILE_TOO_LARGE_CODE = 'FILE_TOO_LARGE';
const BUFFER_READ_SOFT_LIMIT_BYTES = 16 * 1024 * 1024;

type FileReadEncoding = BridgeFileReadResult['encoding'];
type FileReadMode = 'buffer' | 'stream';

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

function isFileTooLargeError(error: BridgeInvokeError): boolean {
  return error.code === FILE_TOO_LARGE_CODE;
}

function normalizeFileSize(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

async function resolvePreferredReadMode(path: string): Promise<FileReadMode> {
  try {
    const stat = await invokeBridge<BridgeFileStatResult>('file', 'stat', { path });
    const fileSize = normalizeFileSize(stat?.size);
    if (fileSize !== null && fileSize > BUFFER_READ_SOFT_LIMIT_BYTES) {
      return 'stream';
    }
  } catch {
    // ignore stat failures and fallback to runtime retry strategy
  }

  return 'buffer';
}

async function readFileWithAdaptiveMode(path: string, encoding: FileReadEncoding): Promise<BridgeFileReadResult> {
  const preferredMode = await resolvePreferredReadMode(path);

  try {
    return await invokeBridge<BridgeFileReadResult>('file', 'read', {
      path,
      encoding,
      mode: preferredMode,
    });
  } catch (error: unknown) {
    const bridgeError = toBridgeError(error);

    if (preferredMode === 'buffer' && isFileTooLargeError(bridgeError)) {
      return invokeBridge<BridgeFileReadResult>('file', 'read', {
        path,
        encoding,
        mode: 'stream',
      });
    }

    throw bridgeError;
  }
}

export async function readFileAsBase64(path: string): Promise<BridgeFileReadResult> {
  return readFileWithAdaptiveMode(path, 'base64');
}

export async function readFileAsText(path: string): Promise<string> {
  const response = await readFileWithAdaptiveMode(path, 'utf8');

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
