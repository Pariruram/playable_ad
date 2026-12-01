import { createApp } from "./app";

function fail(error: unknown): void {
  console.error(error);
  const loading = document.getElementById("loading");
  if (loading) {
    loading.textContent = "Не удалось запустить игру. Обновите страницу.";
  }
}

try {
  const app = createApp();
  app.start();
  globalThis.addEventListener("pagehide", () => app.dispose(), { once: true });
} catch (error) {
  fail(error);
}
