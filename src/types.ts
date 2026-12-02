export type AdNetworkId = "google" | "meta" | "tiktok" | "mraid" | "unity" | "applovin" | "preview";

export interface Stage {
  enter(): void | Promise<void>;
  update(dt: number, now: number): void;
  exit(): void;
  reset(): void;
  dispose(): void;
}

export interface AdPort {
  readonly id: AdNetworkId;
  readonly ready: Promise<void>;
  isViewable(): boolean;
  openStore(): void;
  onPause(listener: () => void): () => void;
  onResume(listener: () => void): () => void;
  dispose(): void;
}

export interface Disposable {
  dispose(): void;
}
