import { t } from "../../content";
import { CHOICES, FLASH_MS, TUNE_STAGE_COUNT, partArt, variantFromKeyCode } from "./parts";
import "./tune-panel.css";

export interface TunePanelViewState {
  /** Currently chosen variant, or `-1` when none. */
  chosen: number;
  /** Whether variant buttons are disabled. */
  disabled: boolean;
}

export interface TunePanelView {
  mount(host: HTMLElement): void;
  setVisible(visible: boolean): void;
  render(stage: number, state: TunePanelViewState): void;
  setDisabled(disabled: boolean): void;
  flash(): void;
  counter(stage: number): void;
  dispose(): void;
}

export interface TunePanelViewOptions {
  onPick(variant: number): void;
}

/** DOM + keyboard view for the tune panel; owns no game logic. */
export function createTuneView(options: TunePanelViewOptions): TunePanelView {
  const section = document.createElement("section");
  section.className = "ad-tune";
  section.hidden = true;
  section.innerHTML =
    '<div class="ad-tune-counter" aria-hidden="true"></div><h2 class="ad-tune-title"></h2><div class="ad-tune-choices"></div>';
  const title = section.querySelector<HTMLElement>(".ad-tune-title");
  const cards = section.querySelector<HTMLElement>(".ad-tune-choices");
  const counter = section.querySelector<HTMLElement>(".ad-tune-counter");
  if (!title || !cards || !counter) {
    throw new Error("Tune panel markup is incomplete.");
  }
  const titleElement = title;
  const cardsElement = cards;
  const counterElement = counter;
  counterElement.innerHTML = Array.from({ length: TUNE_STAGE_COUNT }, (_, index) => index)
    .map((index) => `<i class="ad-step">${partArt(index, 1)}</i>`)
    .join("<b></b>");

  const flashElement = document.createElement("i");
  flashElement.className = "ad-tune-flash";
  flashElement.setAttribute("aria-hidden", "true");

  let mounted = false;

  function updateCounter(stage: number): void {
    counterElement.querySelectorAll("i").forEach((element, index) => {
      element.classList.toggle("active", index <= stage);
      element.classList.toggle("current", index === stage);
    });
    counterElement.querySelectorAll("b").forEach((element, index) => {
      element.classList.toggle("active", index < stage);
    });
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    const variant = variantFromKeyCode(event.code);
    if (variant === null) {
      return;
    }
    options.onPick(variant);
  };

  return {
    mount(host) {
      if (mounted) {
        return;
      }
      mounted = true;
      host.append(section, flashElement);
      window.addEventListener("keydown", onKeyDown);
    },

    setVisible(visible) {
      section.hidden = !visible;
    },

    render(stage, state) {
      const choice = CHOICES[stage];
      titleElement.textContent = t(choice.title);
      updateCounter(stage);
      cardsElement.replaceChildren();
      choice.labels.forEach((label, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.disabled = state.disabled;
        button.dataset.variant = String(index);
        button.innerHTML = partArt(stage, index);
        const name = document.createElement("span");
        name.textContent = t(label);
        button.append(name);
        if (state.chosen === index) {
          button.classList.add("chosen");
        }
        button.addEventListener("click", () => options.onPick(index));
        cardsElement.append(button);
      });
    },

    setDisabled(disabled) {
      cardsElement.querySelectorAll("button").forEach((button) => {
        button.disabled = disabled;
      });
    },

    flash() {
      flashElement.animate([{ opacity: 0.6 }, { opacity: 0 }], {
        duration: FLASH_MS,
        easing: "ease-out",
      });
    },

    counter: updateCounter,

    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      section.remove();
      flashElement.remove();
    },
  };
}
