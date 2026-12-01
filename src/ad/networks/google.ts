import type { AdPort } from "../../types";
import { createApiAdapter } from "./simple";

export function createGoogleAdapter(): AdPort {
  return createApiAdapter("google", () => {
    const exit = globalThis.window?.ExitApi;
    if (exit) {
      exit.exit();
    } else {
      console.warn("[ad] ExitApi is unavailable");
    }
  });
}
