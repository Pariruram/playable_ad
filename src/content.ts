import ru from "../text/ru.json";

export type ContentKey = keyof typeof ru;

export function t(key: ContentKey): string {
  return ru[key];
}

export const content = ru;
