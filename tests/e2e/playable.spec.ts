import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const artifact = resolve("dist/ad/meta/index.html");

type AdWindow = Window & {
  __ctaCalls: number;
  __storageWrites: number;
  FbPlayableAd?: { onCTAClick(): void };
};

async function wash(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
  target: number,
) {
  const progress = () =>
    page.evaluate(() =>
      Number(document.getElementById("tracker")?.getAttribute("aria-valuenow") ?? 0),
    );
  const rows = 10;
  const startX = box.x + box.width * 0.2;
  const startY = box.y + box.height * 0.2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  try {
    for (let pass = 0; pass < 6; pass++) {
      for (let row = 0; row < rows; row++) {
        const y = box.y + box.height * (0.2 + (0.6 * row) / (rows - 1));
        const xs = row % 2 ? [0.8, 0.2] : [0.2, 0.8];
        for (const fraction of xs) {
          await page.mouse.move(box.x + box.width * fraction, y, { steps: 5 });
          if ((await progress()) >= target) {
            return;
          }
        }
      }
    }
  } finally {
    await page.mouse.up();
  }
}

test("production Meta playable: no network, full flow, CTA once", async ({ page }) => {
  test.skip(!existsSync(artifact), "Run `npm run build:all` before `npm run test:e2e`.");
  test.setTimeout(300_000);

  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("request", (request) => {
    if (/^https?:/i.test(request.url())) {
      requests.push(request.url());
    }
  });

  await page.addInitScript(() => {
    const scope = window as unknown as AdWindow;
    scope.__ctaCalls = 0;
    scope.__storageWrites = 0;
    scope.FbPlayableAd = {
      onCTAClick() {
        scope.__ctaCalls++;
      },
    };
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args: Parameters<Storage["setItem"]>) {
      scope.__storageWrites++;
      return setItem.apply(this, args);
    };
  });

  await page.goto(pathToFileURL(artifact).href, { waitUntil: "load" });
  await page.waitForFunction(
    () => document.getElementById("loading")?.hasAttribute("hidden"),
    null,
    {
      timeout: 60_000,
    },
  );

  await expect(page.locator("canvas[data-engine]")).toBeVisible();
  await expect(page.locator("#error")).toBeHidden();
  await page.waitForTimeout(1000);
  expect(requests, "network requests after load").toEqual([]);

  const box = await page.locator("canvas[data-engine]").boundingBox();
  expect(box).not.toBeNull();
  if (!box) {
    return;
  }

  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
  await expect(page.locator("#tracker")).toBeVisible();
  await page.waitForTimeout(700);

  // The tracker must stay centred while the progress wrapper pops. Sample its left edge across
  // several progress updates; a pop applied to the tracker itself shifts this by ~half its width.
  await page.evaluate(() => {
    const scope = window as unknown as { __trackerXs?: number[] };
    scope.__trackerXs = [];
    const tracker = document.getElementById("tracker");
    const start = performance.now();
    const sample = (now: number) => {
      if (tracker) {
        scope.__trackerXs?.push(tracker.getBoundingClientRect().left);
      }
      if (now - start < 6000) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  });

  await wash(page, box, 50);
  await page.waitForFunction(
    () => document.getElementById("tracker")?.getAttribute("aria-valuenow") === "50",
    null,
    {
      timeout: 45_000,
    },
  );

  const trackerXs = await page.evaluate(
    () => (window as unknown as { __trackerXs?: number[] }).__trackerXs ?? [],
  );
  expect(trackerXs.length).toBeGreaterThan(1);
  const trackerSpread = Math.max(...trackerXs) - Math.min(...trackerXs);
  expect(trackerSpread, "tracker must not shift on the X axis while washing").toBeLessThan(2);

  // The turn button has an infinite attention animation, so Playwright cannot wait for stability.
  await page.locator("#turn").click({ force: true });
  await page.waitForTimeout(1500);
  await wash(page, box, 100);
  await page.waitForFunction(
    () => document.getElementById("tracker")?.getAttribute("aria-valuenow") === "100",
    null,
    {
      timeout: 45_000,
    },
  );

  await expect(page.locator(".ad-tune")).toBeVisible({ timeout: 15_000 });
  for (let stage = 0; stage < 3; stage++) {
    await page.locator(".ad-tune-choices button").nth(0).click();
    await page.waitForTimeout(900);
  }

  await expect(page.locator(".store-cta")).toBeVisible({ timeout: 20_000 });
  await page.locator(".store-cta").click();
  expect(await page.evaluate(() => (window as unknown as AdWindow).__ctaCalls)).toBe(1);

  expect(await page.evaluate(() => (window as unknown as AdWindow).__storageWrites)).toBe(0);
  expect(errors, "console/page errors").toEqual([]);
});
