export interface BridgeInvokeError extends Error {
  code?: string;
  details?: unknown;
  cause?: unknown;
}

export interface BridgeFileReadResult {
  content: string;
  encoding: 'utf8' | 'base64' | 'binary';
  size: number;
}

export interface BridgeFileStatResult {
  size: number;
}

export interface BridgeFileExistsResult {
  exists: boolean;
}

export interface BridgePluginSelfInfo {
  id: string;
  version: string;
  type: string;
  installPath: string;
}

export interface ChipsBridge {
  invoke<TResponse = unknown>(namespace: string, action: string, params?: unknown): Promise<TResponse>;
  on<TPayload = unknown>(eventName: string, handler: (payload: TPayload) => void): () => void;
  window: {
    setTitle(title: string): Promise<void>;
  };
  plugin: {
    getSelf(): Promise<BridgePluginSelfInfo>;
  };
}
