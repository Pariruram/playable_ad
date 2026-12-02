import { TIMING } from "../../config";
import type { ContentKey } from "../../content";

export interface Choice {
  title: ContentKey;
  labels: ContentKey[];
}

/** Per-stage title + variant labels (kit/wheels/wing); moved verbatim. */
export const CHOICES: Choice[] = [
  { title: "game.kit", labels: ["game.k1", "game.k2", "game.k3"] },
  { title: "game.wheels", labels: ["game.w1", "game.w2", "game.w3"] },
  { title: "game.wing", labels: ["game.s1", "game.s2", "game.s3"] },
];

/** Number of tune stages. */
export const TUNE_STAGE_COUNT = 3;
/** Number of variants per stage. */
export const VARIANT_COUNT = 3;
/** World-unit lift applied to a part while its drop animation runs. */
export const LIFT = 1.55;
/** Drop animation length (ms); `TIMING.tuneDrop`. */
export const DROP_MS = TIMING.tuneDrop;
/** Spring split between settle and rebound phases. */
export const SPRING_SPLIT = 0.77;
/** Spring settle exponent. */
export const SPRING_SETTLE_EXP = 2.3;
/** Spring rebound amplitude (negative). */
export const SPRING_REBOUND = -0.1;
/** Spring rebound span. */
export const SPRING_REBOUND_SPAN = 0.23;
/** Flash overlay duration (ms). */
export const FLASH_MS = 390;

/** Map `KeyboardEvent.code` `Digit1..Digit3` to variant `0..2`; `null` otherwise. */
export function variantFromKeyCode(code: string): number | null {
  if (!/^Digit[123]$/.test(code)) {
    return null;
  }
  return Number(code.slice(-1)) - 1;
}

export { partArt } from "../../ui/part-art";
