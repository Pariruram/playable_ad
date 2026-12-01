export type MraidState = "loading" | "default" | "expanded" | "hidden" | "resized";

export interface MraidApi {
  getState(): MraidState;
  isViewable(): boolean;
  open(url: string): void;
  addEventListener(event: string, listener: (value?: unknown) => void): void;
  removeEventListener(event: string, listener: (value?: unknown) => void): void;
}

declare global {
  interface Window {
    ExitApi?: { exit(): void };
    FbPlayableAd?: { onCTAClick(): void };
    mraid?: MraidApi;
    openAppStore?: () => void;
  }
}

export {};
