/** Coarse-pointer / touch capability, evaluated once (stable per session). */
export function isTouchDevice(): boolean {
  const coarse = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  const touchPoints = globalThis.navigator?.maxTouchPoints ?? 0;
  return coarse || touchPoints > 0;
}
