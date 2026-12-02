/** HUD elements used by the DOM wash overlay (win glints + flash). */
export interface WashFxElements {
  sparks: HTMLElement;
  shine: HTMLElement;
}

export interface WashOverlayView {
  /** Show shine and append the 8 glints at already-projected CSS positions. */
  celebrate(projected: ReadonlyArray<[number, number]>): void;
  /** Remove this view's glints and hide shine. */
  dispose(): void;
}

const GLINT_PATH =
  '<path fill="currentColor" d="M15 0Q17 12 30 15Q17 17 15 30Q12 17 0 15Q12 12 15 0Z"></path>';

/** DOM overlay for win glints/flash only; the jet/spray/flow is WebGL. */
export function createWashOverlayView(elements: WashFxElements): WashOverlayView {
  const { sparks: sparkHost, shine } = elements;
  const glints: SVGElement[] = [];
  let disposed = false;

  function celebrate(projected: ReadonlyArray<[number, number]>): void {
    if (disposed) {
      return;
    }
    shine.hidden = false;
    projected.forEach(([x, y], index) => {
      const element = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      element.setAttribute("viewBox", "0 0 30 30");
      element.classList.add("glint");
      element.innerHTML = GLINT_PATH;
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty("--s", `${index % 3 === 0 ? 56 : index % 3 === 1 ? 30 : 39}px`);
      element.style.setProperty("--d", `${0.06 + index * 0.11}s`);
      sparkHost.append(element);
      glints.push(element);
    });
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    for (const glint of glints) {
      glint.remove();
    }
    glints.length = 0;
    shine.hidden = true;
  }

  return { celebrate, dispose };
}
