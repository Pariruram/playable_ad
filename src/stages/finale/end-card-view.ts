import { gameBus } from "../../app/events";
import type { EventBus } from "../../app/events";
import { t } from "../../content";
import "./finale.css";

export interface EndCardView {
  /** Reveal `.end-card`. */
  show(): void;
  /** Hide `.end-card`. */
  hide(): void;
  /** Whether `.end-card` is currently shown. */
  readonly visible: boolean;
  /** Remove DOM + listener. CTA at most once per view. */
  dispose(): void;
}

/**
 * Finale end-card view. `.end-card` + `.store-cta` (`t("game.drive")`), `preventDefault`;
 * emits `finale:cta` **once** on the app bus. Appended to `host`.
 */
export function createEndCardView(host: HTMLElement, bus: EventBus = gameBus): EndCardView {
  const panel = document.createElement("section");
  panel.className = "end-card";
  panel.hidden = true;
  panel.innerHTML = `<button type="button" class="store-cta">${t("game.drive")}</button>`;
  const cta = panel.querySelector<HTMLButtonElement>(".store-cta");
  if (!cta) {
    throw new Error("Finale CTA is missing.");
  }

  let fired = false;
  let disposed = false;

  function onClick(event: Event): void {
    event.preventDefault();
    if (fired || disposed) {
      return;
    }
    fired = true;
    bus.emit("finale:cta", {});
  }

  cta.addEventListener("click", onClick);
  host.append(panel);

  return {
    show(): void {
      panel.hidden = false;
    },
    hide(): void {
      panel.hidden = true;
    },
    get visible() {
      return !panel.hidden;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      cta.removeEventListener("click", onClick);
      panel.remove();
    },
  };
}
