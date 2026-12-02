import type { Group } from "three";
import { t } from "../../content";
import type { ContentKey } from "../../content";
import { partArt } from "../../ui/part-art";
import "./tune-panel.css";

interface Choice {
  title: ContentKey;
  labels: ContentKey[];
}

const CHOICES: Choice[] = [
  { title: "game.kit", labels: ["game.k1", "game.k2", "game.k3"] },
  { title: "game.wheels", labels: ["game.w1", "game.w2", "game.w3"] },
  { title: "game.wing", labels: ["game.s1", "game.s2", "game.s3"] },
];

export interface TunePanelOptions {
  install(stage: number, variant: number): Group | null;
  onFinished(): void;
  onMount?(stage: number): void;
  onStage?(stage: number): void;
  onChoose?(stage: number, variant: number): void;
}

export interface TunePanel {
  start(): void;
  update(now: number): void;
  readonly stage: number;
  readonly active: boolean;
  dispose(): void;
}

export function createTunePanel(host: HTMLElement, options: TunePanelOptions): TunePanel {
  let stage = 0;
  let animation: { part: Group; original: number; start: number; lift: number } | null = null;
  let enabled = false;
  let done = false;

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
  counterElement.innerHTML = [0, 1, 2]
    .map((index) => `<i class="ad-step">${partArt(index, 1)}</i>`)
    .join("<b></b>");

  const flash = document.createElement("i");
  flash.className = "ad-tune-flash";
  flash.setAttribute("aria-hidden", "true");
  host.append(section, flash);

  function redraw(chosen = -1): void {
    const choice = CHOICES[stage];
    titleElement.textContent = t(choice.title);
    counterElement.querySelectorAll("i").forEach((element, index) => {
      element.classList.toggle("active", index <= stage);
      element.classList.toggle("current", index === stage);
    });
    counterElement.querySelectorAll("b").forEach((element, index) => {
      element.classList.toggle("active", index < stage);
    });
    cardsElement.replaceChildren();
    choice.labels.forEach((label, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.disabled = Boolean(animation);
      button.dataset.variant = String(index);
      button.innerHTML = partArt(stage, index);
      const name = document.createElement("span");
      name.textContent = t(label);
      button.append(name);
      if (chosen === index) {
        button.classList.add("chosen");
      }
      button.addEventListener("click", () => pick(index));
      cardsElement.append(button);
    });
  }

  function pick(index: number): void {
    if (!enabled || done || animation || index < 0 || index > 2) {
      return;
    }
    const part = options.install(stage, index);
    if (!part) {
      return;
    }
    options.onChoose?.(stage, index);
    const lift = 1.55;
    part.position.y += lift;
    animation = { part, original: part.position.y - lift, start: performance.now(), lift };
    redraw(index);
  }

  function start(): void {
    if (enabled || done) {
      return;
    }
    enabled = true;
    section.hidden = false;
    options.onStage?.(stage);
    redraw();
  }

  function update(now: number): void {
    if (!animation) {
      return;
    }
    const progress = Math.min(1, (now - animation.start) / 690);
    const spring =
      progress < 0.77
        ? 1 - (progress / 0.77) ** 2.3
        : -0.1 * Math.sin((Math.PI * (progress - 0.77)) / 0.23);
    animation.part.position.y = animation.original + animation.lift * spring;
    if (progress === 1) {
      animation.part.position.y = animation.original;
      animation = null;
      options.onMount?.(stage);
      flash.animate([{ opacity: 0.6 }, { opacity: 0 }], { duration: 390, easing: "ease-out" });
      stage++;
      if (stage === CHOICES.length) {
        done = true;
        enabled = false;
        section.hidden = true;
        options.onFinished();
      } else {
        options.onStage?.(stage);
        redraw();
      }
    }
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!event.repeat && /^Digit[123]$/.test(event.code)) {
      pick(Number(event.code.slice(-1)) - 1);
    }
  };
  window.addEventListener("keydown", onKeyDown);

  return {
    start,
    update,
    get stage() {
      return stage;
    },
    get active() {
      return enabled;
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      section.remove();
      flash.remove();
    },
  };
}
