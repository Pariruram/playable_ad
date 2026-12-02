import { describe, expect, it } from "vitest";
import ru from "../../text/ru.json";
import { content, t, type ContentKey } from "../../src/content";

/** Labels rendered by the UI (hud + tune panel + finale + mute). */
const UI_KEYS = [
  "game.kit",
  "game.wheels",
  "game.wing",
  "game.k1",
  "game.k2",
  "game.k3",
  "game.w1",
  "game.w2",
  "game.w3",
  "game.s1",
  "game.s2",
  "game.s3",
  "game.drive",
  "game.turn",
  "game.mute",
  "game.unmute",
] as const satisfies readonly ContentKey[];

describe("text/ru.json", () => {
  it("has entries", () => {
    expect(Object.keys(ru).length).toBeGreaterThan(0);
  });

  it("every value is a non-empty string", () => {
    for (const [key, value] of Object.entries(ru)) {
      expect(typeof value, key).toBe("string");
      expect(value.length, key).toBeGreaterThan(0);
    }
  });

  it("no `undefined`/`null` keys or values", () => {
    for (const [key, value] of Object.entries(ru)) {
      expect(key, key).not.toBe("undefined");
      expect(key, key).not.toBe("null");
      expect(value, key).not.toBeUndefined();
      expect(value, key).not.toBeNull();
    }
  });

  it("all key labels used by the UI exist and are non-empty strings", () => {
    for (const key of UI_KEYS) {
      expect(Object.prototype.hasOwnProperty.call(ru, key), key).toBe(true);
      expect(t(key), key).toBeTypeOf("string");
      expect(t(key).length, key).toBeGreaterThan(0);
    }
  });
});

describe("content", () => {
  it("re-exports the RU strings", () => {
    expect(content).toEqual(ru);
  });

  it("`t()` returns the string for a key", () => {
    expect(t("game.kit")).toBe(ru["game.kit"]);
    expect(t("game.turn")).toBe("Повернуть");
  });
});
