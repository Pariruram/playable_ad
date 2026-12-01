import type { AdNetworkId, AdPort } from "../types";
import { createPreviewAdapter } from "./networks/preview";

export function createAdBridge(network: AdNetworkId, ctaUrl: string): AdPort {
  switch (network) {
    case "preview":
      return createPreviewAdapter(ctaUrl);
    default:
      // Adapters for the production networks are added in T3.2/T3.3.
      return createPreviewAdapter(ctaUrl);
  }
}
