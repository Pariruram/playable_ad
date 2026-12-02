/** HUD elements used by the wash overlay (SVG jet/water + glints/shine). */
export interface WashFxElements {
  jet: SVGElement;
  water: SVGElement;
  spray: SVGElement;
  core: SVGElement;
  flow: SVGElement;
  sparks: HTMLElement;
  shine: HTMLElement;
}

/** Screen-space jet endpoints in CSS pixels. */
export interface JetFrame {
  width: number;
  height: number;
  tipX: number;
  tipY: number;
  x: number;
  y: number;
  now: number;
}

export interface WashOverlayView {
  /** Draw the jet/spray/flow to the target; hides when shorter than 7 px. */
  setJet(frame: JetFrame): void;
  /** Hide the jet (no target / not washing). */
  hideJet(): void;
  /** Show shine and append the 8 glints at already-projected CSS positions. */
  celebrate(projected: ReadonlyArray<[number, number]>): void;
  /** Hide jet, remove this view's glints, hide shine. */
  dispose(): void;
}

const GLINT_PATH =
  '<path fill="currentColor" d="M15 0Q17 12 30 15Q17 17 15 30Q12 17 0 15Q12 12 15 0Z"></path>';

/** DOM/SVG overlay for the wash jet, spray, flow and win glints. Owns no 3D or game state. */
export function createWashOverlayView(elements: WashFxElements): WashOverlayView {
  const { jet, water, spray, core, flow, sparks: sparkHost, shine } = elements;
  const glints: SVGElement[] = [];
  let disposed = false;

  function hideJet(): void {
    jet.setAttribute("hidden", "");
  }

  function setJet(frame: JetFrame): void {
    if (disposed) {
      return;
    }
    const { width, height, tipX, tipY, x, y, now } = frame;
    const dx = x - tipX;
    const dy = y - tipY;
    const length = Math.hypot(dx, dy);
    if (length <= 7) {
      hideJet();
      return;
    }
    const px = -dy / length;
    const py = dx / length;
    const spread = Math.min(17, 3.5 + length * 0.047);
    const spreadMid = spread * 0.35;
    const bend = Math.sin(now * 0.023) * 2.1;
    const midX = tipX + dx * 0.54;
    const midY = tipY + dy * 0.54;
    const center = `M ${tipX} ${tipY} Q ${midX + px * bend} ${midY + py * bend} ${x} ${y}`;
    jet.setAttribute("viewBox", `0 0 ${width} ${height}`);
    for (const [attribute, value] of [
      ["x1", tipX],
      ["x2", x],
      ["y1", tipY],
      ["y2", y],
    ] as const) {
      water.setAttribute(attribute, String(value));
    }
    core.setAttribute("d", center);
    flow.setAttribute("d", center);
    spray.setAttribute(
      "d",
      `M ${tipX} ${tipY} Q ${midX + px * spreadMid} ${midY + py * spreadMid} ${x + px * spread} ${y + py * spread} L ${x - px * spread} ${y - py * spread} Q ${midX - px * spreadMid} ${midY - py * spreadMid} ${tipX} ${tipY} Z`,
    );
    jet.removeAttribute("hidden");
  }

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
    hideJet();
    for (const glint of glints) {
      glint.remove();
    }
    glints.length = 0;
    shine.hidden = true;
  }

  return { setJet, hideJet, celebrate, dispose };
}
