// A picture of the game without its HUD and text, for the game's card and page on a site that
// lists it. window.__game.picture(true) hides them and picture(false) brings them back as they
// were; the game goes on running in between. What is hidden:
//
//   - the #ui layer, where a game's screens and HUD stand;
//   - whatever the game itself hides in picture(on), when what createGame returned has one: a
//     score drawn in the three.js scene, a crosshair sprite.
//
// The game keeps running while a picture is taken, so nothing here is hidden by a value the
// game's own code sets each frame: the layer by its opacity, which no child can turn back on.
// Calling picture(true) again hides what has appeared since. It answers what it hid, so whoever
// takes the picture knows what was left to the game.

/** Hides a page element without moving anything around it; answers how to bring it back. */
export function hideElement(element) {
  const style = element?.style;
  if (typeof style?.setProperty !== "function") {
    return undefined;
  }
  const value = style.getPropertyValue("opacity");
  const priority = style.getPropertyPriority("opacity");
  style.setProperty("opacity", "0", "important");
  return () => {
    if (value) {
      style.setProperty("opacity", value, priority);
    } else {
      style.removeProperty("opacity");
    }
  };
}

/**
 * The switch itself. `layers()` is called when a picture starts and hides what the runtime knows
 * of; it answers `{ hidden(), restore(), again?() }`, where hidden() lists what is hidden now and
 * again() hides what has appeared since. `game()` answers what createGame returned, whose own
 * picture(on) hides what only the game knows of. Turning it on twice hides once, and takes in
 * what is new. A game whose picture() throws leaves the switch as it would be without one: the
 * runtime's layers are hidden and come back, and `error` carries what the game said.
 */
export function createPicture({ layers, game = () => undefined }) {
  let active;
  const ask = (own, on) => {
    if (typeof own?.picture !== "function") {
      return undefined;
    }
    try {
      own.picture(on);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  return (on = true) => {
    if (on && !active) {
      const layer = layers();
      const own = game();
      const error = ask(own, true);
      active = { layer, own, error, asked: typeof own?.picture === "function" };
    } else if (on) {
      active.layer.again?.();
    } else if (active) {
      const { layer, own, error } = active;
      active = undefined;
      layer.restore();
      const failed = ask(own, false) ?? error;
      return { on: false, hidden: [], ...(failed ? { error: failed } : {}) };
    }
    if (!active) {
      return { on: false, hidden: [] };
    }
    return {
      on: true,
      hidden: [
        ...active.layer.hidden(),
        ...(active.asked && !active.error ? ["what the game hides itself"] : []),
      ],
      ...(active.error ? { error: active.error } : {}),
    };
  };
}
