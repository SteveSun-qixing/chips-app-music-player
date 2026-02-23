export interface LaunchFileParams {
  path?: string;
  extension?: string;
  kind?: string;
}

export interface PluginInitLaunchParams {
  reason?: string;
  source?: string;
  file?: LaunchFileParams;
  requestedAt?: string;
}

export interface PluginInitPayload {
  pluginId?: string;
  launchParams?: PluginInitLaunchParams;
  timestamp?: number;
}

export interface ForwardedFileIntent {
  path: string;
  extension: string;
  kind?: string;
  source?: string;
  reason?: string;
  requestedAt?: string;
}
