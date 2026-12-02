import { Color, FogExp2, MathUtils } from "three";
import type { DirectionalLight, HemisphereLight, Scene } from "three";

/** Clear day background at the start of the finale (unchanged app day color). */
const DAY = new Color("#263747");
/** Night background + night `FogExp2` color after the car leaves the garage. */
const NIGHT = new Color("#08182f");
/** `FogExp2` density; fog created once `outside > 0.09`. */
const FOG_DENSITY = 0.0145;
/** Fog starts once the smoothed `outside` factor crosses this. */
const FOG_START = 0.09;

/** Key light intensity: day `3` -> night `1.05`. */
const KEY_DAY = 3;
const KEY_NIGHT = 1.05;
/** Rim light intensity: day `2.6` -> night `2.1`. */
const RIM_DAY = 2.6;
const RIM_NIGHT = 2.1;
/** Hemisphere light intensity: day `1.35` -> night `0.44`. */
const HEMI_DAY = 1.35;
const HEMI_NIGHT = 0.44;
/** Scene environment intensity: day `0.78` -> night `0.42`. */
const ENV_DAY = 0.78;
const ENV_NIGHT = 0.42;

export interface FinaleLighting {
  /** Day->night blend for `outside` in `0..1`: background, fog, key/rim/hemi, environment. */
  apply(outside: number): void;
  /** Restore snapshotted background/fog/intensities. Never disposes app lights. */
  restore(): void;
}

/**
 * Finale day->night lighting. Snapshots `scene.background`, `scene.fog`,
 * `scene.environmentIntensity` and `key/rim/hemi` intensities at creation;
 * `restore()` puts everything back exactly. App lights and `scene.environment`
 * are borrowed, never disposed.
 */
export function createFinaleLighting(
  scene: Scene,
  key: DirectionalLight,
  rim: DirectionalLight,
  hemi: HemisphereLight,
): FinaleLighting {
  const originalBackground = scene.background;
  const originalBackgroundColor =
    scene.background instanceof Color ? scene.background.clone() : null;
  const originalFog = scene.fog;
  const originalEnvironmentIntensity = scene.environmentIntensity;
  const originalKey = key.intensity;
  const originalRim = rim.intensity;
  const originalHemi = hemi.intensity;

  const day = new Color(DAY);
  const night = new Color(NIGHT);

  function apply(outside: number): void {
    if (scene.background instanceof Color) {
      scene.background.copy(day).lerp(night, outside);
    } else {
      scene.background = day.clone().lerp(night, outside);
    }
    if (outside > FOG_START && !scene.fog) {
      scene.fog = new FogExp2(night, FOG_DENSITY);
    }
    key.intensity = MathUtils.lerp(KEY_DAY, KEY_NIGHT, outside);
    rim.intensity = MathUtils.lerp(RIM_DAY, RIM_NIGHT, outside);
    hemi.intensity = MathUtils.lerp(HEMI_DAY, HEMI_NIGHT, outside);
    scene.environmentIntensity = MathUtils.lerp(ENV_DAY, ENV_NIGHT, outside);
  }

  function restore(): void {
    scene.background = originalBackground;
    if (originalBackground instanceof Color && originalBackgroundColor) {
      originalBackground.copy(originalBackgroundColor);
    }
    scene.fog = originalFog;
    scene.environmentIntensity = originalEnvironmentIntensity;
    key.intensity = originalKey;
    rim.intensity = originalRim;
    hemi.intensity = originalHemi;
  }

  return { apply, restore };
}
