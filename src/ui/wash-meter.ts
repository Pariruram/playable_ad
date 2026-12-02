import "./wash-meter.css";
import meterCss from "./wash-meter.css?raw";

const point = (radius: number, angle: number): [number, number] => [
  60 + radius * Math.sin(angle),
  60 - radius * Math.cos(angle),
];
const arc = (radius: number, angle: number, length: number): string => {
  const start = point(radius, angle);
  const end = point(radius, angle + length);
  return `M${start.join(" ")}A${radius} ${radius} 0 ${length > Math.PI ? 1 : 0} 1 ${end.join(" ")}`;
};
const rand = (index: number): number => {
  const value = Math.sin(index * 93.719 + 21.4) * 41815.43;
  return value - Math.floor(value);
};
const sparkle = (x: number, y: number, scale: number, opacity = 1): string =>
  `<use href="#wm-star" x="${x}" y="${y}" transform="translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})" opacity="${opacity}"></use>`;

export interface WashMeter {
  set(value: number, motion?: boolean): void;
  update(now: number): void;
  dispose(): void;
}

export function createWashMeter(root: HTMLElement): WashMeter {
  const marks = Array.from({ length: 52 }, (_, index) => {
    const angle = (index * Math.PI) / 26;
    const start = point(34.6, angle);
    const end = point(index % 4 === 0 ? 32.1 : 33.6, angle);
    return `M${start.join(" ")}L${end.join(" ")}`;
  }).join("");
  const traces = Array.from({ length: 13 }, (_, index) => {
    const path = arc(24 + (index % 4) * 3.05, index * 0.89, 0.29 + rand(index) * 1.14);
    return `<path d="${path}" stroke-width="${index % 3 === 0 ? 1.35 : 0.44}" opacity="${0.31 + rand(index + 120) * 0.62}"></path>`;
  }).join("");
  const bubbles = Array.from({ length: 55 }, (_, index) => {
    const angle = ((index + 0.33) * Math.PI * 2) / 55;
    const [x, y] = point(41.7 + rand(index) * 8, angle);
    const radius = 0.32 + rand(index + 31) ** 2 * 1.24;
    return `<circle cx="${x}" cy="${y}" r="${radius}" opacity="${0.18 + rand(index + 50) * 0.69}"></circle>`;
  }).join("");

  function bubble(index: number, x: number, y: number, radius: number, crest = false): string {
    const life = (crest ? 1.07 : 0.87) + rand(index + 34) * 0.65;
    return `<g transform="translate(${x} ${y})"><g class="wm-bubble${crest ? " wm-crest-bubble" : ""}" style="--drift:${(rand(index + 45) - 0.48) * (crest ? 9 : 7)}px;--life:${life}s;--wait:${-rand(index + 54) * life}s"><circle r="${radius}"></circle><circle cx="${-radius * 0.25}" cy="${-radius * 0.3}" r="${radius * 0.28}" fill="#f2ffff" stroke="none"></circle></g></g>`;
  }

  const swimmers = Array.from({ length: 27 }, (_, index) => {
    const angle = ((index + 0.51) * Math.PI * 2) / 27;
    const [x, y] = point(43 + rand(index + 92) * 5.2, angle);
    return bubble(index, x, y, 1.08 + rand(index + 212) * 1.22);
  }).join("");
  const crest = Array.from({ length: 7 }, (_, index) => {
    const angle = -0.54 + index * 0.176;
    const [x, y] = point(47.1 + rand(index + 425) * 2.6, angle);
    return bubble(index + 90, x, y, 1.28 + rand(index + 260) * 1.4, true);
  }).join("");
  const droplets = Array.from({ length: 8 }, () => {
    return '<g class="wm-drop" opacity="0"><path d="M0-3.05C.7-1.9 1.54-.94 1.54.18A1.54 1.54 0 0 1-1.54.18C-1.54-.94-.66-1.9 0-3.05Z" fill="url(#wm-drops)" stroke="#b8fcff" stroke-width=".22"></path><circle cx="-.44" cy="-.36" r=".35" fill="#e6ffff"></circle></g>';
  }).join("");
  const mist = Array.from({ length: 23 }, (_, index) => {
    const [x, y] = point(52 + rand(index + 44) * 6, rand(index + 78) * Math.PI * 2);
    return `<circle cx="${x}" cy="${y}" r="${0.19 + rand(index + 101) ** 3 * 0.69}" opacity="${0.13 + rand(index + 360) * 0.55}"></circle>`;
  }).join("");

  root.innerHTML = `<div class="wm-scale"><svg viewBox="0 0 120 120" aria-hidden="true"><defs>
  <radialGradient id="wm-face" cx="30%" cy="22%" r="83%"><stop stop-color="#42677d"></stop><stop offset=".47" stop-color="#243e50"></stop><stop offset=".79" stop-color="#142738"></stop><stop offset="1" stop-color="#0e1c2d"></stop></radialGradient>
  <linearGradient id="wm-edge" x1="0%" y1="0%" x2="90%" y2="100%"><stop stop-color="#e0fbff"></stop><stop offset=".21" stop-color="#53798b"></stop><stop offset=".52" stop-color="#142d45"></stop><stop offset=".78" stop-color="#83bcca"></stop><stop offset="1" stop-color="#24394e"></stop></linearGradient>
  <linearGradient id="wm-glass" x2="16%" y2="100%"><stop stop-color="#bafaff" stop-opacity=".69"></stop><stop offset=".19" stop-color="#4ee1f6" stop-opacity=".3"></stop><stop offset=".45" stop-color="#113b50" stop-opacity=".86"></stop><stop offset=".74" stop-color="#29d8ef" stop-opacity=".34"></stop><stop offset="1" stop-color="#7dffff" stop-opacity=".71"></stop></linearGradient>
  <radialGradient id="wm-blue"><stop offset=".57" stop-color="#0079ac"></stop><stop offset=".73" stop-color="#3eedff"></stop><stop offset=".84" stop-color="#12bacf"></stop><stop offset=".94" stop-color="#7df4ff"></stop><stop offset="1" stop-color="#e5ffff"></stop></radialGradient>
  <linearGradient id="wm-wave" x2="0%" y2="100%"><stop stop-color="#f1ffff"></stop><stop offset=".39" stop-color="#87faff"></stop><stop offset="1" stop-color="#00aad3" stop-opacity=".2"></stop></linearGradient>
  <linearGradient id="wm-reflection" x2="95%" y2="100%"><stop stop-color="#cffaff" stop-opacity=".38"></stop><stop offset=".74" stop-color="#8ffaff" stop-opacity=".03"></stop><stop offset="1" stop-color="#8ffaff" stop-opacity="0"></stop></linearGradient>
  <radialGradient id="wm-drops" cx="32%" cy="27%" r="77%"><stop stop-color="#e7ffff" stop-opacity=".65"></stop><stop offset=".45" stop-color="#64eeff" stop-opacity=".09"></stop><stop offset=".82" stop-color="#27ccef" stop-opacity=".38"></stop><stop offset="1" stop-color="#c0ffff" stop-opacity=".85"></stop></radialGradient>
  <radialGradient id="wm-lively" cx="31%" cy="25%" r="76%"><stop stop-color="#eaffff" stop-opacity=".92"></stop><stop offset=".43" stop-color="#61e7ff" stop-opacity=".4"></stop><stop offset=".81" stop-color="#06c9e8" stop-opacity=".52"></stop><stop offset="1" stop-color="#b8ffff" stop-opacity=".96"></stop></radialGradient>
  <clipPath id="wm-water-track"><path fill-rule="evenodd" clip-rule="evenodd" d="M60 10a50 50 0 1 1 0 100a50 50 0 1 1 0-100ZM60 20a40 40 0 1 1 0 80a40 40 0 1 1 0-80Z"></path></clipPath>
  <path id="wm-star" d="M0-5Q.9-.85 4.6 0Q.85.73 0 5Q-.85.8-4.6 0Q-.8-.75 0-5Z" fill="#e7ffff"></path>
  </defs>
  <circle cx="60" cy="61.5" r="49.7" fill="#071993" fill-opacity=".1" class="wm-shadow"></circle>
  <circle cx="60" cy="60" r="54.25" fill="none" stroke="#60f1ff" opacity=".45" stroke-width=".66" class="wm-halo"></circle>
  <circle cx="60" cy="60" r="49.45" fill="#13374a" stroke="#95faff" stroke-opacity=".7" stroke-width=".88"></circle>
  <circle cx="60" cy="60" r="45.2" fill="none" stroke="url(#wm-glass)" stroke-width="8.2"></circle>
  <circle cx="60" cy="60" r="47.9" fill="none" stroke="#59ddeb" opacity=".52" stroke-width=".46"></circle>
  <path d="${arc(48.6, 4.76, 1.25)}" stroke="#c9ffff" opacity=".84" stroke-width=".75" fill="none" stroke-linecap="round"></path><path d="${arc(48.7, 1.61, 2.25)}" stroke="#37f1ff" opacity=".44" stroke-width=".79" fill="none"></path>
  <g class="wm-fill" id="wm-fill" fill="none" stroke-linecap="butt" transform="rotate(-90 60 60)">
  <circle cx="60" cy="60" r="45.15" stroke="#1df1ff" stroke-width="8.7" opacity=".78" pathLength="100" class="wm-dash wm-aura"></circle>
  <circle cx="60" cy="60" r="45.15" stroke="url(#wm-blue)" stroke-width="8.5" pathLength="100" class="wm-dash"></circle>
  <circle cx="60" cy="60" r="47.9" stroke="#d2ffff" stroke-width=".68" opacity=".91" pathLength="100" class="wm-dash"></circle>
  <circle cx="60" cy="60" r="43" stroke="#69f8ff" stroke-width=".63" opacity=".78" pathLength="100" class="wm-dash"></circle></g>
  <g fill="url(#wm-drops)" stroke="#a4f7ff" stroke-width=".22">${bubbles}</g>
  <g clip-path="url(#wm-water-track)" fill="url(#wm-lively)" stroke="#bafaff" stroke-width=".43">${swimmers}</g>
  <g class="wm-crest" fill="url(#wm-lively)" stroke="#c9ffff" stroke-width=".49">${crest}</g>
  <g fill="#b2ffff" class="wm-mist">${mist}${sparkle(10, 51, 0.65, 0.86)}${sparkle(113, 81, 0.72, 0.92)}${sparkle(89, 104, 0.48, 0.68)}${sparkle(28, 19, 0.45, 0.78)}</g>
  <circle cx="60" cy="60" r="40.05" fill="#0a222e" stroke="#8cefff" stroke-opacity=".68" stroke-width=".9"></circle>
  <circle cx="60" cy="60" r="37.85" fill="url(#wm-face)" stroke="url(#wm-edge)" stroke-width="1.35"></circle>
  <circle cx="60" cy="60" r="35.4" fill="none" stroke="#536e83" stroke-width=".33" opacity=".88"></circle>
  <path d="${marks}" stroke="#78a3b4" opacity=".3" stroke-width=".49"></path>
  <g fill="none" stroke="#7f9fae" opacity=".53">${traces}</g>
  <path d="M26.5 43.4A37.2 37.2 0 0 1 85.2 32.5L46 80.5Z" fill="url(#wm-reflection)" opacity=".63"></path>
  <g id="wm-splash" visibility="hidden"><g fill="url(#wm-wave)" class="wm-wave">
  <path d="M50 14C54 13 53 10 55 9C58 5.6 59 11.7 61 12.1C63 12.6 62.7 8.4 65 9.2C68 9.5 67.6 13.4 66.2 15.7C64.9 18 63.2 19 61 19.7L55 17.2Z" stroke="#c1ffff" stroke-width=".48"></path>
  <path d="M65 8.6Q69.7 3.3 70.4 4.5Q70.6 5.5 65 8.6ZM60 7Q61.5 .3 62.6 .9Q63.6 1.6 60 7ZM70 12.5Q76.1 10.6 76.1 11.7Q76 12.9 70 12.5Z"></path>
  <circle cx="55" cy="5.8" r="1.13" stroke="#bfffff" stroke-width=".23" fill="url(#wm-drops)"></circle><circle cx="72.4" cy="7.9" r=".76"></circle><circle cx="58.7" cy="14.2" r="1" fill="url(#wm-drops)"></circle><circle cx="64.6" cy="14" r=".75" fill="url(#wm-drops)"></circle>
  </g></g><g id="wm-droplets">${droplets}</g></svg>
  <output aria-hidden="true"><span id="percent">0</span><small>%</small></output></div>`;

  const scale = root.querySelector<HTMLElement>(".wm-scale");
  const text = root.querySelector<HTMLElement>("#percent");
  if (!scale || !text) {
    throw new Error("Wash meter markup is incomplete.");
  }
  const scaleElement = scale;
  const textElement = text;

  // Keep the exact SVG artwork as a static image (no DOM style recalcs), and draw only the
  // progress arc on a small canvas. The SVG itself is removed from the DOM after serialization.
  const source = root.querySelector("svg");
  if (!source) {
    throw new Error("Wash meter SVG is missing.");
  }
  const snapshot = source.cloneNode(true) as SVGSVGElement;
  snapshot.querySelector("#wm-fill")?.remove();
  snapshot.querySelector("#wm-splash")?.remove();
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `${meterCss}\n*{animation:none!important}`;
  snapshot.prepend(style);
  const sourceMarkup = new XMLSerializer().serializeToString(snapshot);
  scaleElement.style.backgroundImage = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(sourceMarkup)}")`;
  scaleElement.style.backgroundSize = "100% 100%";
  source.remove();

  const arcCanvas = document.createElement("canvas");
  arcCanvas.className = "wm-arc";
  scaleElement.prepend(arcCanvas);
  const arcContext = arcCanvas.getContext("2d");
  if (!arcContext) {
    throw new Error("Wash meter canvas is unavailable.");
  }
  let arcSize = 0;
  let lastTextAt = 0;
  let shown = 0;
  let value = 0;
  let pop: Animation | undefined;
  let tween: { from: number; to: number; start: number; gain: number } | null = null;
  let arcDirty = true;

  const markDirty = () => {
    arcDirty = true;
  };
  globalThis.addEventListener("resize", markDirty);

  function ensureCanvas(): void {
    if (!arcDirty && arcSize > 0) {
      return;
    }
    const rect = scaleElement.getBoundingClientRect();
    if (!rect.width) {
      return;
    }
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    arcSize = rect.width;
    const size = Math.round(rect.width * dpr);
    if (arcCanvas.width !== size) {
      arcCanvas.width = size;
      arcCanvas.height = size;
    }
    arcDirty = false;
  }

  function writeText(): void {
    const text = String(Math.round(shown));
    if (textElement.textContent !== text) {
      textElement.textContent = text;
    }
  }

  function drawArc(progress: number): void {
    ensureCanvas();
    if (!arcSize) {
      return;
    }
    const dpr = arcCanvas.width / arcSize;
    const context = arcContext!;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, arcSize, arcSize);
    const scale = arcSize / 120;
    const start = -Math.PI / 2;
    const end = start + (Math.min(progress, 100) / 100) * Math.PI * 2;
    if (end <= start) {
      return;
    }
    const stroke = (radius: number, width: number, color: string | CanvasGradient) => {
      context.beginPath();
      context.arc(60 * scale, 60 * scale, radius * scale, start, end);
      context.lineWidth = width * scale;
      context.strokeStyle = color;
      context.stroke();
    };
    stroke(45.15, 8.7, "rgba(29,241,255,.78)");
    const gradient = context.createLinearGradient(0, 0, arcSize, arcSize);
    gradient.addColorStop(0, "#0079ac");
    gradient.addColorStop(0.55, "#3eedff");
    gradient.addColorStop(1, "#7df4ff");
    stroke(45.15, 8.5, gradient);
    stroke(47.9, 0.68, "rgba(210,255,255,.91)");
    stroke(43, 0.63, "rgba(105,248,255,.78)");
  }

  function render(next: number): void {
    shown = next;
    drawArc(next);
    const now = performance.now();
    if (now - lastTextAt >= 100 || !tween) {
      lastTextAt = now;
      writeText();
    }
  }

  function set(next: number, motion = true): void {
    if (next === value) {
      return;
    }
    const gain = next - value;
    value = next;
    root.setAttribute("aria-valuenow", String(next));
    root.dataset.full = String(next === 100);
    root.dataset.three = String(next >= 100);
    tween = motion ? { from: shown, to: next, start: performance.now(), gain } : null;
    if (!motion) {
      shown = next;
      drawArc(next);
      writeText();
    }
    if (gain > 0) {
      pop?.cancel();
      pop = scaleElement.animate(
        [
          { transform: "scale(1)" },
          { transform: `scale(${1 + Math.min(0.104, 0.043 + gain * 0.004)})`, offset: 0.25 },
          { transform: "scale(.991)", offset: 0.69 },
          { transform: "scale(1)" },
        ],
        { duration: 350, easing: "cubic-bezier(.22,.72,.4,1)" },
      );
    }
  }

  function update(now: number): void {
    void now;
    if (!tween) {
      return;
    }
    const current = performance.now();
    const t = Math.min(1, Math.max(0, (current - tween.start) / 420));
    shown = tween.from + (tween.to - tween.from) * (1 - (1 - t) ** 3);
    drawArc(shown);
    if (t >= 1) {
      shown = tween.to;
      tween = null;
      writeText();
    } else if (current - lastTextAt >= 100) {
      lastTextAt = current;
      writeText();
    }
  }

  function dispose(): void {
    globalThis.removeEventListener("resize", markDirty);
    pop?.cancel();
    pop = undefined;
  }

  render(0);
  return { set, update, dispose };
}
