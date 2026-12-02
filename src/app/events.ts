import type { Vector3 } from "three";
import type { Phase } from "../core/fsm";

/**
 * Global typed event map — the single source of truth for discrete game/platform events.
 *
 * No per-frame events: per-frame updates stay direct (`stage.update(dt, now)`);
 * only discrete events are dispatched on the bus.
 */
export type GameEventMap = {
  "input:tap": { x: number; y: number };
  "input:stroke": { points: Vector3[] };
  "wash:progress": { value: number; side: 0 | 1 };
  "wash:half": Record<string, never>;
  "wash:done": Record<string, never>;
  "tune:stage": { stage: number };
  "tune:pick": { stage: number; variant: number };
  "tune:mount": { stage: number };
  "tune:done": Record<string, never>;
  "finale:cta": Record<string, never>;
  "audio:cue": { id: string; volume?: number; rate?: number; loop?: boolean };
  "flow:change": { from: Phase; to: Phase };
  "ad:pause": Record<string, never>;
  "ad:resume": Record<string, never>;
};

export type GameEventType = keyof GameEventMap;
export type GameEventListener<K extends GameEventType> = (payload: GameEventMap[K]) => void;
export type Unsubscribe = () => void;

export interface EventBus {
  on<K extends GameEventType>(type: K, listener: GameEventListener<K>): Unsubscribe;
  once<K extends GameEventType>(type: K, listener: GameEventListener<K>): Unsubscribe;
  emit<K extends GameEventType>(type: K, payload: GameEventMap[K]): void;
  /** `true` when at least one listener is registered (used to skip payload allocation). */
  has(type: GameEventType): boolean;
  clear(): void;
}

/** Internal type-erased listener; payloads are re-narrowed per event key at dispatch. */
type AnyListener = (payload: unknown) => void;

interface Registration {
  /** Original listener reference, used for duplicate detection and identity. */
  readonly original: AnyListener;
  /** `true` when registered via `once`. */
  readonly once: boolean;
}

/**
 * Create an independent typed event bus.
 *
 * Semantics:
 * - `on`/`once` return an unsubscribe; unsubscribing an already-removed listener is a no-op.
 * - No duplicate listeners: registering the same listener for the same event twice keeps one registration.
 * - `once` removes the listener *before* invoking it, so re-entry cannot re-invoke it.
 * - `emit` iterates a snapshot of the listeners: listeners can subscribe/unsubscribe/clear during
 *   dispatch without breaking iteration; such changes do not affect the in-flight dispatch.
 * - Throwing listeners: a listener that throws is NOT unsubscribed and does NOT stop other
 *   listeners; after all listeners in the snapshot have run, the first thrown error is rethrown.
 * - `clear()` removes every listener on every event.
 */
export function createEventBus(): EventBus {
  const registrations = new Map<GameEventType, Set<Registration>>();

  function setFor(type: GameEventType): Set<Registration> {
    let set = registrations.get(type);
    if (set === undefined) {
      set = new Set<Registration>();
      registrations.set(type, set);
    }
    return set;
  }

  function remove(type: GameEventType, registration: Registration): void {
    const set = registrations.get(type);
    if (set === undefined) {
      return;
    }
    set.delete(registration);
    if (set.size === 0) {
      registrations.delete(type);
    }
  }

  function add<K extends GameEventType>(
    type: K,
    listener: GameEventListener<K>,
    once: boolean,
  ): Unsubscribe {
    const original = listener as unknown as AnyListener;
    const set = setFor(type);
    // No duplicate listeners: the same listener registered twice fires once.
    for (const existing of set) {
      if (existing.original === original) {
        return () => remove(type, existing);
      }
    }
    const registration: Registration = { original, once };
    set.add(registration);
    return () => remove(type, registration);
  }

  return {
    on(type, listener) {
      return add(type, listener, false);
    },

    once(type, listener) {
      return add(type, listener, true);
    },

    emit(type, payload) {
      const set = registrations.get(type);
      if (set === undefined || set.size === 0) {
        return;
      }
      const snapshot = [...set];
      let firstError: unknown;
      let hasError = false;
      for (const registration of snapshot) {
        if (registration.once) {
          // Removed before the callback (no re-entry); also affects subsequent events.
          remove(type, registration);
        }
        try {
          registration.original(payload);
        } catch (error) {
          // Nothing is silently swallowed; listener stays subscribed; others still run.
          if (!hasError) {
            firstError = error;
            hasError = true;
          }
        }
      }
      if (hasError) {
        throw firstError;
      }
    },

    has(type) {
      const set = registrations.get(type);
      return set !== undefined && set.size > 0;
    },

    clear() {
      registrations.clear();
    },
  };
}

/** Singleton bus for app-wide discrete events. Tests should use `createEventBus()`. */
export const gameBus: EventBus = createEventBus();
