import "./ui/styles.css";
import { createApp } from "./app";

function fail(error: unknown): void {
  console.error(error);
  const loading = document.getElementById("loading");
  if (loading) {
    loading.setAttribute("hidden", "");
  }
  const box = document.getElementById("error");
  if (box) {
    box.textContent = "Не удалось запустить игру. Обновите страницу.";
    box.hidden = false;
  }
}

async function boot(): Promise<void> {
  try {
    const app = await createApp();
    app.start();
    await app.ready;
    document.getElementById("loading")?.setAttribute("hidden", "");
    globalThis.addEventListener("pagehide", () => app.dispose(), { once: true });
  } catch (error) {
    fail(error);
  }
}

void boot();
