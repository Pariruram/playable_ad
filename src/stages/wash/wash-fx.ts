import {
  DynamicDrawUsage,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import type { Camera, Scene, WebGLRenderer } from "three";
import { createWasher } from "./washer";
import type { WasherState } from "./washer";

interface Drop {
  p: Vector3;
  v: Vector3;
  life: number;
  max: number;
  scale: number;
}

function requireElement<T extends Element>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element as unknown as T;
}

export interface WashFxState extends WasherState {
  visible: boolean;
}

export interface WashFx {
  frame(
    now: number,
    canWash: boolean,
    impact: Vector3 | null,
    active: boolean,
    screen: [number, number] | null,
    idle?: boolean,
  ): void;
  celebration(): void;
  render(renderer: WebGLRenderer): void;
  state(): WashFxState;
}

export function createWashFx(scene: Scene, camera: Camera): WashFx {
  const washer = createWasher(scene.environment);
  const jet = requireElement<SVGElement>("jet");
  const water = requireElement<SVGElement>("water");
  const spray = requireElement<SVGElement>("spray");
  const core = requireElement<SVGElement>("core");
  const flow = requireElement<SVGElement>("flow");
  const sparkHost = requireElement<HTMLElement>("sparks");
  const shine = requireElement<HTMLElement>("shine");

  const count = 84;
  const drops: Drop[] = Array.from({ length: count }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    life: 0,
    max: 0,
    scale: 0,
  }));
  const temp = new Object3D();
  const up = new Vector3(0, 1, 0);
  const pool = new InstancedMesh(
    new SphereGeometry(1, 7, 5),
    new MeshBasicMaterial({ color: "#a6efff", transparent: true, opacity: 0.83, depthWrite: false }),
    count,
  );
  pool.instanceMatrix.setUsage(DynamicDrawUsage);
  pool.count = 0;
  pool.renderOrder = 4;
  pool.frustumCulled = false;
  scene.add(pool);

  const point = new Vector3();
  const fly = new Vector3();
  const idleAim = new Vector3(0, 1.05, 0);
  let dropIndex = 0;
  let last = 0;
  let emit = 0;
  let visible = false;
  let shown = 0;
  let handleX = 0;
  let handleY = 0;
  let angle = 0;
  let pitch = 0.46;

  const project = (position: Vector3): [number, number] => {
    point.copy(position).project(camera);
    return [(point.x * 0.5 + 0.5) * innerWidth, (0.5 - point.y * 0.5) * innerHeight];
  };

  function burst(at: Vector3, toward: Vector3, density: number): void {
    for (let index = 0; index < density; index++) {
      const drop = drops[dropIndex++ % count];
      drop.max = drop.life = 0.2 + Math.random() * 0.33;
      drop.scale = 0.013 + Math.random() * 0.026;
      drop.p.copy(at).addScaledVector(toward, 0.045);
      drop.v
        .copy(toward)
        .multiplyScalar(0.38 + Math.random() * 1.25)
        .add(fly.set((Math.random() - 0.5) * 2.7, 0.48 + Math.random() * 1.93, (Math.random() - 0.5) * 2.5));
    }
  }

  function frame(
    now: number,
    canWash: boolean,
    impact: Vector3 | null,
    active: boolean,
    screen: [number, number] | null,
    idle = false,
  ): void {
    const width = innerWidth;
    const height = innerHeight;
    const dt = Math.min(0.045, Math.max(0, (now - (last || now)) / 1000));
    last = now;

    if (canWash) {
      const nozzleWidth = Math.min(126, Math.max(72, width * 0.2), height * 0.242);
      const scale = (2 * nozzleWidth) / 112;
      const aim = impact
        ? project(impact)
        : active && screen
          ? screen
          : project(idleAim);
      const [targetX, targetY] = aim;
      const sway = idle ? Math.sin(now * 0.0024) : 0;
      const bob = idle ? Math.cos(now * 0.0038) : 0;
      const baseX = active ? width * (0.824 + (targetX / width - 0.5) * 0.21) : width * (0.85 + 0.024 * sway);
      const baseY = height * (active ? 0.929 : 0.944 + 0.009 * bob);
      const targetAngle = Math.atan2(targetX - baseX, baseY - targetY);
      if (!visible) {
        handleX = baseX;
        handleY = baseY;
        angle = targetAngle;
        pitch = 0.5;
      }
      const k = 1 - Math.exp(-26 * Math.max(dt, 0.011));
      handleX += (baseX - handleX) * k;
      handleY += (baseY - handleY) * k;
      angle += (targetAngle - angle) * k;
      const maxBarrel = (Math.hypot(targetX - handleX, targetY - handleY) - 28) / (152 * scale);
      const wantPitch = Math.acos(
        Math.min(1, Math.max(0.27, Math.min(idle ? 0.77 : 0.87, maxBarrel))),
      );
      // Foreshorten when aiming low so the larger foreground prop cannot pass the target.
      pitch += (wantPitch - pitch) * k;
      const [tipX, tipY] = washer.place(width, height, handleX, handleY, angle, scale, pitch);
      visible = true;
      washer.drip(now, idle);

      if (active && aim) {
        const [x, y] = aim;
        const dx = x - tipX;
        const dy = y - tipY;
        const length = Math.hypot(dx, dy);
        if (length > 7) {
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
        } else {
          jet.setAttribute("hidden", "");
        }
      } else {
        jet.setAttribute("hidden", "");
      }

      if (impact && active) {
        emit += dt;
        if (emit > 0.022 || !shown) {
          emit = 0;
          const toward = camera.position.clone().sub(impact).normalize();
          burst(impact, toward, 7);
        }
        shown = 1;
      } else {
        shown = 0;
      }
    } else {
      washer.hide();
      jet.setAttribute("hidden", "");
      visible = false;
      shown = 0;
    }

    let rendered = 0;
    for (const drop of drops) {
      if (drop.life <= 0) {
        continue;
      }
      drop.life -= dt;
      if (drop.life <= 0) {
        continue;
      }
      drop.p.addScaledVector(drop.v, dt);
      drop.v.y -= dt * 6;
      const size = drop.scale * Math.min(1, (drop.life / drop.max) * 2.7);
      temp.position.copy(drop.p);
      temp.scale.set(size, size * 1.48, size);
      temp.quaternion.setFromUnitVectors(up, fly.copy(drop.v).normalize());
      temp.updateMatrix();
      pool.setMatrixAt(rendered++, temp.matrix);
    }
    pool.count = rendered;
    if (rendered) {
      pool.instanceMatrix.needsUpdate = true;
    }
  }

  function celebration(): void {
    shine.hidden = false;
    const places: Array<[number, number, number]> = [
      [-0.8, 1.24, 1.57],
      [0.62, 1.35, 1.74],
      [-0.48, 1.89, 0.13],
      [-1.12, 0.87, 0.53],
      [0.56, 1.81, 0.5],
      [-0.76, 1.11, -1.37],
      [0.36, 1.09, 1.96],
      [-0.68, 1.75, 0.62],
    ];
    places.forEach((position, index) => {
      const element = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      element.setAttribute("viewBox", "0 0 30 30");
      element.classList.add("glint");
      element.innerHTML =
        '<path fill="currentColor" d="M15 0Q17 12 30 15Q17 17 15 30Q12 17 0 15Q12 12 15 0Z"></path>';
      const [x, y] = project(new Vector3(...position));
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.setProperty("--s", `${index % 3 === 0 ? 56 : index % 3 === 1 ? 30 : 39}px`);
      element.style.setProperty("--d", `${0.06 + index * 0.11}s`);
      sparkHost.append(element);
    });
  }

  return {
    frame,
    celebration,
    render: (renderer) => washer.render(renderer),
    state: () => ({ ...washer.state(), visible }),
  };
}
