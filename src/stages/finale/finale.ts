import {
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  FogExp2,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from "three";
import type { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene } from "three";
import type { AudioPort } from "../../audio/audio";
import { t } from "../../content";
import type { Garage } from "../../entities/garage";
import { nightRoad } from "./night-road";
import "./finale.css";

const clamp = (value: number) => MathUtils.clamp(value, 0, 1);
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

interface Puff {
  p: Vector3;
  v: Vector3;
  life: number;
  max: number;
  scale: number;
  rot: number;
}

export interface FinaleOptions {
  scene: Scene;
  camera: PerspectiveCamera;
  car: Group;
  roll(distance: number): void;
  garage: Garage;
  key: DirectionalLight;
  rim: DirectionalLight;
  hemi: HemisphereLight;
  audio: AudioPort;
  host: HTMLElement;
  onEnd?(): void;
  onCta?(): void;
}

export interface Finale {
  start(time: number, look?: Vector3): void;
  update(now: number): void;
  state(): {
    running: boolean;
    done: boolean;
    gate: number;
    position: number;
    distance: number;
    lap: number;
    smoke: number;
    ctaVisible: boolean;
  };
}

export function createFinale({
  scene,
  camera,
  car,
  roll,
  garage,
  key,
  rim,
  hemi,
  audio,
  host,
  onEnd,
  onCta,
}: FinaleOptions): Finale {
  const road = nightRoad(scene);
  road.setVisible(false);
  const panel = document.createElement("section");
  panel.className = "end-card";
  panel.hidden = true;
  panel.innerHTML = `<button type="button" class="store-cta">${t("game.drive")}</button>`;
  const cta = panel.querySelector<HTMLButtonElement>(".store-cta");
  if (!cta) {
    throw new Error("Finale CTA is missing.");
  }
  cta.addEventListener("click", (event) => {
    event.preventDefault();
    onCta?.();
  });
  host.append(panel);

  const smokeTexture = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D is unavailable.");
    }
    for (let index = 0; index < 12; index++) {
      const angle = index * 3.883;
      const radius = index ? 15 + (index % 3) * 5 : 0;
      const size = 22 + (index % 5) * 4;
      const x = 64 + Math.cos(angle) * radius;
      const y = 64 + Math.sin(angle) * radius;
      const gradient = context.createRadialGradient(x, y, 1, x, y, size);
      gradient.addColorStop(0, "#ffffff60");
      gradient.addColorStop(0.55, "#ffffff34");
      gradient.addColorStop(1, "#ffffff00");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  })();

  const count = 92;
  const smoke = new InstancedMesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      color: "#b9dcf8",
      map: smokeTexture,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: DoubleSide,
    }),
    count,
  );
  smoke.instanceMatrix.setUsage(DynamicDrawUsage);
  smoke.frustumCulled = false;
  smoke.count = 0;
  smoke.renderOrder = 6;
  scene.add(smoke);

  const puffs: Puff[] = Array.from({ length: count }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    life: 0,
    max: 0,
    scale: 1,
    rot: 0,
  }));
  let cursor = 0;
  let emission = 0;
  let begin = 0;
  let last = 0;
  let done = false;
  let screeched = false;
  let distance = 0;
  const from = new Vector3();
  const aimFrom = new Vector3(0, 0.86, 0);
  const camTarget = new Vector3();
  const desired = new Vector3();
  const day = new Color("#263747");
  const night = new Color("#08182f");

  function start(time: number, look?: Vector3): void {
    if (begin) {
      return;
    }
    road.setVisible(true);
    begin = time;
    last = time;
    from.copy(camera.position);
    if (look) {
      aimFrom.copy(look);
    }
    camera.far = 205;
    camera.updateProjectionMatrix();
    audio.unlock();
    audio.garage(true);
  }

  const temp = new Object3D();

  function update(now: number): void {
    if (!begin) {
      return;
    }
    const time = (now - begin) / 1000;
    const dt = Math.min(0.055, (now - last) / 1000);
    last = now;
    const u = Math.max(0, time - 1.13);
    const v = Math.min(u, 2.8);
    distance = 5.55 * v * v + Math.max(0, u - 2.8) * 25;
    const z = -(distance % 234);
    const speed = Math.min(v * 11.1, 30);
    const cameraBlend = smooth(time / 0.93);
    const speedBlend = smooth(u / 1.45);
    const outside = smooth((distance - 9) / 8);
    const cruise = smooth((time - 3.5) / 1.2);
    const drift = cruise * Math.sin(distance * 0.034) * 0.27;

    garage.open(smooth((time - 0.18) / 1.12));
    if (time > 1.33) {
      audio.garage(false);
    }
    garage.set.visible = distance < 66;
    road.advance(distance, z);
    car.position.set(drift, 0, z);
    garage.shadow.position.z = z;
    roll(distance);

    const azimuth = MathUtils.lerp(
      Math.atan2(from.x, from.z),
      0.19 - 0.075 * speedBlend,
      cameraBlend,
    );
    const startDistance = Math.hypot(from.x, from.z);
    const distanceFromCar = MathUtils.lerp(startDistance, 6.45 + speedBlend * 0.75, cameraBlend);
    desired.set(
      Math.sin(azimuth) * distanceFromCar + drift * 0.65,
      MathUtils.lerp(from.y, 2.52 + 0.36 * speedBlend, cameraBlend) +
        Math.sin(distance * 0.26) * cruise * 0.034,
      z + Math.cos(azimuth) * distanceFromCar,
    );
    camera.position.copy(desired);
    if (time < 1.33) {
      camera.position.x += Math.sin(time * 60) * 0.022 * Math.sin((time / 1.33) * Math.PI);
    }
    camTarget.set(
      drift * 0.75,
      MathUtils.lerp(aimFrom.y, 1.29, cameraBlend),
      z + MathUtils.lerp(aimFrom.z, -0.97, cameraBlend),
    );
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();

    if (scene.background instanceof Color) {
      scene.background.copy(day).lerp(night, outside);
    } else {
      scene.background = day.clone().lerp(night, outside);
    }
    if (outside > 0.09 && !scene.fog) {
      scene.fog = new FogExp2(night, 0.0145);
    }
    key.intensity = MathUtils.lerp(3, 1.05, outside);
    rim.intensity = MathUtils.lerp(2.6, 2.1, outside);
    hemi.intensity = MathUtils.lerp(1.35, 0.44, outside);
    scene.environmentIntensity = MathUtils.lerp(0.78, 0.42, outside);
    audio.rev(time, speed);
    if (time > 1.13 && !screeched) {
      screeched = true;
      audio.snd("tire_screech", 0.53, 1.03);
    }

    if (time > 0.96 && time < 2.67) {
      emission += dt;
      while (emission > 0.022) {
        emission -= 0.022;
        for (const side of [-1, 1]) {
          const puff = puffs[cursor++ % count];
          puff.max = puff.life = 0.72 + Math.random() * 0.54;
          puff.p.set(
            side * (0.93 + Math.random() * 0.13),
            0.19 + Math.random() * 0.16,
            z + 1.25 + Math.random() * 0.26,
          );
          puff.v.set(
            side * (0.3 + Math.random() * 1.2),
            0.38 + Math.random() * 0.78,
            1.1 + Math.random() * 1.4,
          );
          puff.scale = 0.58 + Math.random() * 0.37;
          puff.rot = Math.random() * 6.28;
        }
      }
    }

    let rendered = 0;
    for (const puff of puffs) {
      if (puff.life <= 0) {
        continue;
      }
      puff.life -= dt;
      if (puff.life <= 0) {
        continue;
      }
      puff.p.addScaledVector(puff.v, dt);
      const age = 1 - puff.life / puff.max;
      const size = puff.scale * (0.75 + age * 1.9) * smooth(puff.life / 0.28);
      temp.position.copy(puff.p);
      temp.quaternion.copy(camera.quaternion);
      temp.rotateZ(puff.rot + age * 0.63);
      temp.scale.set(size, size, 1);
      temp.updateMatrix();
      smoke.setMatrixAt(rendered++, temp.matrix);
    }
    smoke.count = rendered;
    if (rendered) {
      smoke.instanceMatrix.needsUpdate = true;
    }

    if (time >= 3.86 && !done) {
      done = true;
      panel.hidden = false;
      audio.cruise();
      audio.snd("win_jingle", 0.38);
      onEnd?.();
    }
  }

  return {
    start,
    update,
    state: () => ({
      running: Boolean(begin),
      done,
      gate: garage.gate.position.y,
      position: car.position.z,
      distance,
      lap: Math.floor(distance / 234),
      smoke: smoke.count,
      ctaVisible: !panel.hidden,
    }),
  };
}
