/// <reference types="vite/client" />

import type { ChipsBridge } from './types/bridge';

declare const __CHIPS_DEV_MODE__: boolean;
declare const __CHIPS_PLUGIN_ID__: string;
declare const __CHIPS_PLUGIN_TYPE__: string;

declare global {
  interface Window {
    chips?: ChipsBridge;
  }
}
