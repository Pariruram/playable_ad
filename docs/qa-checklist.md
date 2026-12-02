# Stage 7 manual playable QA checklist (T7.2)

**Actionable without reading chat history.** Stage 7 T7.2 (`task.md`; `plan.md` §7; scenario list `plan.md` §7 +
`README.md` QA checklist). This is the **manual** QA plan for **T7.4 manual sign-off (blocked on user)**. The
**automated** gate (T7.1) is already green and recorded in [`docs/stage-7-final-qa.md`](stage-7-final-qa.md); this
document does **not** replace it. **Do not mark T7.4 complete until every required section below has real evidence.**

Nothing here requires source changes. Manual QA runs against **built artifacts**; `dist/` is gitignored and rebuilt.
**No real store URL is committed.** `CTA_URL` is a **build-time input** and is **TBD** — see
[`docs/network-matrix.md`](network-matrix.md) CTA policy and `README.md` CTA_URL policy.

---

## 0. What you are testing

**Playable:** *Ремонт и тюнинг тачки* (Car Wash → Tune → Launch), **RU-only** (`<html lang="ru">`, `text/ru.json`).
three.js **WebGL2** (`WebGLRenderer`, no WebGPU; WebGL1 unsupported). **No replay**, no analytics, no autoplay,
no external requests (except allowlisted network SDKs), no localStorage/sessionStorage/cookies/IndexedDB, no source
maps, no `window.__ad`. End card = **mute + CTA only**. Portrait **and** landscape in one build (`ad.orientation
portrait,landscape`, `viewport-fit=cover`, `touch-action: none`); reduced-motion respected. WebGL2 required;
**boot/WebGL failure → `#loading` hidden + `#error` shown, no crash** (fallback; confirm on device).

**Flow (FSM, `src/core/fsm.ts`):** `idle → intro → front → turn → turning → back → done → tune → launch → cta`
(`cta` terminal). Washing only in `front`/`back`; picking only in `tune`; **CTA fires exactly once**; first gameplay
tap **never** opens store. Wash progress `#tracker` `aria-valuenow` **0→50** (front) **→100** (back).

**Controls:** primary-button pointer **drag** across the dirty body to wash (touch + mouse; `pointercancel`/`blur`
end stroke; `event.button===0`); `#turn` `Повернуть`; tune cards (`.ad-tune-choices button`, `data-variant=0|1|2`;
keyboard **Digit 1/2/3**; `Устанавливаем деталь…`; `Нажми на карточку детали`); keyboard **Space/Enter** to start in
`idle`; end card `.store-cta` `За руль!`; `#mute` (`aria-pressed`, `aria-label` `Выключить звук`/`Включить звук`,
`data-muted`); no keyboard washing.

**Tuning (3 stages × 3 variants each; pick one per stage, in order; `Устанавливаем деталь…` then advance):**
1. **Kit — `ВЫБЕРИ ОБВЕС`:** `game.k1` **Уличный**, `game.k2` **Трековый**, `game.k3` **Ралли**
2. **Wheels — `ВЫБЕРИ ДИСКИ`:** `game.w1` **Турбина**, `game.w2` **Звезда**, `game.w3` **Классика**
3. **Wing — `ВЫБЕРИ СПОЙЛЕР`:** `game.s1` **Утиный хвост**, `game.s2` **GT-крыло**, `game.s3` **Двойное крыло**
After 3rd pick → `ТАЧКА ГОТОВА`, `Обвес, диски и спойлер установлены` → **launch** (garage, night road, smoke; muted
or sound per mute) → `.store-cta`.

**No autoplay:** audio starts only after first user gesture; `AudioContext` unlock on `pointerdown`/keydown; mute
works; audio suspended on background/hidden + MRAID not-viewable, resumed on return; synthesized SFX (no audio files).
**Background/foreground:** `visibilitychange` hold pause; animation loop paused; audio suspend/resume; no stroke
corruption (`pointercancel`/`blur` finish stroke); reset on resume; no crash. **MRAID (Unity/AppLovin):** `mraid`
network-injected; `ready`/`viewableChange`/`stateChange`; `hidden`/`expanded` pause; `default`+viewable resume;
`isViewable`; not-viewable pause; **blocked/missing `mraid` no-op warning, no crash**.

---

## 1. Result legend & evidence

- **PASS** / **FAIL** per check; **EVIDENCE** = link/reference. Empty = not yet run (T7.4 pending).
- **Evidence types:** screenshot; short **screen recording**; **console log** (no errors; note warnings); **network
  waterfall / HAR** (zero unexpected `http(s)`; only allowlisted SDK; no `localStorage`/cookie/IndexedDB writes);
  `dist/ad/report.json` excerpt; **device** + **OS/version** + **browser/WebView name+version**; orientation;
  **first-frame ms** / **interactive ms** measurement; **FPS** measurement (e.g. remote debugging, Performance API,
  `renderer.info`); note build artifact + byte size; **network tool** screenshot + tool logs; **CTA destination**
  observed (do not commit real URL); reproduction steps for any FAIL.
- **Do not** mark a check PASS without evidence; **do not** commit real `CTA_URL`, store URLs, secrets, or `.env`;
  **do not** claim real-device/real-network results not actually run; SwiftShader/headless automated E2E **≠**
  real-device QA (see `docs/stage-7-final-qa.md`).

### Global pass criteria (apply to **every** check below, every device/WebView/network)

- [ ] **No crash / no uncaught JS error**; no `pageerror`; no console **error**; `#loading` hidden; `#error` hidden
      on success; no source maps; no `window.__ad`.
- [ ] **No external requests** after load except allowlisted network SDKs (Google `exitapi.js`, TikTok
      `playable-sdk.js`, network-injected `mraid.js`); no external fonts/images/audio; assets inlined (`#ad-car-data`,
      `#ad-atlas-data`, in-GLB textures `data:`/`blob:`, ZIP relative); **no analytics/beacons**.
- [ ] **No localStorage / sessionStorage / cookies / IndexedDB** writes or reads for app state; 0 writes.
- [ ] **No autoplay**; audio only after first user gesture; **mute** works; suspend/resume on background/MRAID.
- [ ] **CTA exactly once**, **after interaction**, correct per-network call + real target; **first tap ≠ store**;
      no `window.open` prod (preview QA adapter exception); **no replay**.
- [ ] **RU renders correctly** (UTF-8); no layout break; **portrait + landscape**; responsive; safe-area/`viewport-fit=cover`;
      `touch-action: none`; no double-tap zoom stealing strokes; reduced-motion OK.
- [ ] **Blocked SDK safe**; **WebGL context loss** doesn't hard-crash; nothing hangs; no NaNs; no blank canvas after return.
- [ ] **Budgets on device:** first frame ≤1.5 s mid; interactive ≤2.5 s; **FPS 60 stable / 30 min low-end**; draw calls
      ≤60; triangles ≤50k gameplay (documented idle/front ~67k incl. washer viewmodel — not hidden); no memory leak on
      repeat; artifact size within network cap. (No device number is claimed in T7.1.)

---

## 2. Prerequisites

```bash
npm ci
npm run build:all                                   # clean first: remove dist/ad; audit:ad after
npm run audit:ad                                    # dist/ad/report.json; 4/4 (+ MRAID when built)
```

- **Clean `dist/ad` before counting artifacts**; `dist/` gitignored; verify **no stale `unity`/`applovin`** unless
  intentionally built. `npm run check:single-no-fetch`. `npm run check:all` + `npm run format:check` green (T7.1).
- **`CTA_URL` (TBD).** Non-MRAID builds work with `#` placeholder; **real destination verified on device**; campaign
  URL for Google/Meta/TikTok comes from **ad-platform campaign config** (not source). **MRAID requires real URL**.
- **MRAID builds (Unity/AppLovin), after real `CTA_URL`:** `npm run build:ad --network=unity --cta=<url>` /
  `--network=applovin --cta=<url>` (or `VITE_CTA_URL=<url>`; **rejects empty & `#`**; **fails without real URL**;
  `npm run build:all` then includes them; **`mraid.js` NOT shipped**, network-injected; `npm run audit:ad`).
  Without `CTA_URL`, `npm run build:all` prints `[unity] SKIPPED (MRAID)` / `[applovin] SKIPPED (MRAID)`.
- **Preview QA artifact:** `dist/ad/preview/index.html` (no network SDK; preview CTA `window.open(CTA_URL)` when set
  else no-op `[ad] preview CTA has no CTA_URL`; **not a network submission**).

### Artifacts per network (from T7.1 clean `npm run build:all`; `docs/stage-7-final-qa.md`)

| Network | Artifact to test | Size (this build) | Cap |
| --- | --- | --- | --- |
| Meta | `dist/ad/meta/index.html` (single self-contained) | 1,772,554 B | ≤1.8 MB (hard 2 MB) |
| Google | `dist/ad/google.zip` (1 file `index.html`; + `dist/ad/google/index.html`) | 935,800 B zip / 1,830,701 B html | ≤5 MB; ≤512 files |
| TikTok | `dist/ad/tiktok.zip` (`index.html` + `config.json` `Playable_orientation=0`) | 935,921 B zip / 1,830,728 B html | <5 MB |
| Unity | `dist/ad/unity/index.html` (MRAID 3.0 injected) | not built w/o `CTA_URL`; ~1.83 MB | <5 MB |
| AppLovin | `dist/ad/applovin/index.html` (MRAID 2.0 injected) | not built w/o `CTA_URL`; ~1.83 MB | ≤5 MB |
| preview | `dist/ad/preview/index.html` | 1,830,149 B | QA only |

### CTA per network (fire **once**; verify real target on device)

| Network | CTA call | Target source | SDK presence | Blocked-SDK behavior |
| --- | --- | --- | --- | --- |
| Google | `window.ExitApi.exit()` once | Google Ads campaign | allowlisted `exitapi.js` in `<head>` | `[ad] ExitApi is unavailable`, no crash, CTA ≤once |
| Meta | `window.FbPlayableAd.onCTAClick()` once | Meta campaign | network-injected `FbPlayableAd` | `[ad] FbPlayableAd is unavailable`, no crash, CTA ≤once; **no MRAID on Meta** |
| TikTok | `window.openAppStore()` once | TikTok app-store mapping | `playable-sdk.js` before app module | `[ad] TikTok openAppStore is unavailable`, no crash, CTA ≤once |
| Unity | `mraid.open(CTA_URL)` once | build-time real `CTA_URL` | MRAID **3.0** injected; no shipped `mraid.js` | `[ad] MRAID is unavailable` / `[ad] MRAID open failed` / `[ad] MRAID CTA_URL is not configured`, no crash, CTA ≤once |
| AppLovin | `mraid.open(CTA_URL)` once | build-time real `CTA_URL` | MRAID **2.0** injected; no shipped `mraid.js` | same as Unity |
| preview | `window.open(CTA_URL)` once (QA only) | build-time `CTA_URL`; `#` no-op | none | `[ad] preview CTA has no CTA_URL`, no-op, CTA ≤once |

---

## 3. Scenario checklist (run on **every** required device & WebView; repeat per network artifact)

**FSM reference** in §0. **`CTA`** = single `.store-cta`. `#tracker` progress; `#turn` `Повернуть`; `#mute`; `.ad-tune`.

| # | Scenario | Preconditions | Steps (action) | Expected result | PASS | FAIL | EVIDENCE |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | **Cold load** | Fresh app open; no cache; offline-ish capture; mute state default **off**; artifact correct | Open artifact **cold** (kill/relaunch app; clear app cache; no prior state); start **stopwatch**; wait for loader | `#loading` shows `Открываем гараж` → hidden after **first rendered frame**; canvas renders garage/car; RU text correct; no console error; no `#error`; no external `http(s)`; no storage; no audio; **first frame ≤1.5 s**, **interactive ≤2.5 s** (record ms); `idle`. **MRAID:** `mraid.ready`/`viewableChange` respected; not-viewable starts paused. |  |  |  |
| S2 | **First tap** | `idle`; nothing played yet; audio capture ready | First **tap/click** on canvas (not on `#mute`/buttons); note audio | Game starts `idle→intro→front`; **no store opened**; no autoplay before this gesture; **audio may start only now**; no crash; `#tracker` appears (`aria-valuenow=0`, `СМОЙ ГРЯЗЬ`, `Проведи струёй по кузову`); (keyboard alt: Space/Enter start). |  |  |  |
| S3 | **Wash front** (`front`, washFront) | `front`; front dirt visible; tracker 0 | Primary-button **drag across dirty front body** (or touch); cover surface; release | Dirt is cleared under stroke; water jet/`#jet`; `#tracker` rises **→50**; **auto-complete** at enough cleaning → `turn` + `#turn` shown; sound (if unmuted); no first-tap-store; no stroke corruption; no externals. |  |  |  |
| S4 | **Turn** (`turn→turning→back`) | `#turn` visible after front 50 | Tap **`#turn` `Повернуть`** (note: infinite attention animation; on real device use normal tap; force-click only a test-harness concern) | `#turn` hides; camera **rotates car 180°**; **wash back** phase `back`; `#tracker` resets to **0** for back side; no crash; no store. |  |  |  |
| S5 | **Wash back** (`back`, washBack) | `back`; back dirt visible; tracker 0 | Drag across **back** dirt; cover; release | Back dirt cleared; `#tracker` rises **→100**; auto-complete → `done` → celebration → `ТАЧКА ГОТОВА` → `tune` (`.ad-tune`); no externals. |  |  |  |
| S6 | **Tuning choice — kit** (`tune` stage 0, `ВЫБЕРИ ОБВЕС`) | `tune` visible; `.ad-tune-choices` 3 cards | Try **each variant**: `Уличный` (k1, `data-variant=0`), `Трековый` (k2, `data-variant=1`), `Ралли` (k3, `data-variant=2`) — on separate runs pick each; (keyboard Digit1–3) | Chosen card marked; part lifts + `Устанавливаем деталь…` + flash; `.ad-tune` advances to stage 1; **no crash**; no store; counter steps; each variant works. **Test all 3.** |  |  |  |
| S7 | **Tuning choice — wheels** (`tune` stage 1, `ВЫБЕРИ ДИСКИ`) | After kit picked | Try **each variant**: `Турбина` (w1), `Звезда` (w2), `Классика` (w3) — separate runs; (keyboard Digit1–3) | Chosen disk installed + animation; advances to stage 2 (`ВЫБЕРИ СПОЙЛЕР`); no crash; no store. **Test all 3.** |  |  |  |
| S8 | **Tuning choice — wing** (`tune` stage 2, `ВЫБЕРИ СПОЙЛЕР`) | After wheels picked | Try **each variant**: `Утиный хвост` (s1), `GT-крыло` (s2), `Двойное крыло` (s3) — separate runs; (keyboard Digit1–3) | Chosen spoiler installed + animation; `.ad-tune` hidden; `ТАЧКА ГОТОВА` / `Обвес, диски и спойлер установлены`; no crash; no store. **Test all 3.** (Combined = each tuning choice.) |  |  |  |
| S9 | **Launch** (`launch`→`cta`) | All 3 tuning choices done; `ТАЧКА ГОТОВА` | Wait / trigger launch | **Garage launch**: car drives out; night road; smoke; camera; `За руль!` end card `.store-cta`; `mute` + CTA only; **no replay/restart**; no externals; no crash; `tune→launch→cta`. |  |  |  |
| S10 | **CTA** (`cta`, terminal) | End card `.store-cta`; real `CTA_URL`/campaign set for this network; CTA counter hooked | Tap **`.store-cta` `За руль!`**; then tap again; also try after mute | **Exactly once**; correct per-network call (Google `ExitApi.exit`, Meta `FbPlayableAd.onCTAClick`, TikTok `openAppStore`, MRAID `mraid.open(CTA_URL)`, preview `window.open`); **real destination** opens (store/site per campaign); **repeat tap no-op**; **first tap earlier did NOT** open store; `createOnce`; no replay; no crash; **no `window.open` in production** (preview-QA exception). |  |  |  |
| S11 | **Mute** | During wash/launch; sound on or off | Tap **`#mute`**; observe `aria-pressed`/`aria-label` `Выключить звук`↔`Включить звук`, `data-muted`; mute then continue; then unmute | Audio **stops** when muted (gain 0), **resumes** when unmuted; icon/state toggles; **no autoplay before first gesture**; `AudioContext` suspend/resume; mute persists for session; works on end card; no crash. |  |  |  |
| S12 | **Background / foreground** | Mid-wash or during launch; sound on | **Background** app / switch app / lock screen / minimize; wait; return **foreground**; (also tab hidden where applicable) | On hide: **animation paused**; **audio suspended**; no stroke corruption; no timers running visually; on return: **resume**; `visibilitychange`; (MRAID `stateChange hidden`→pause, `default`→viewable resume; `viewableChange false`→pause; not-viewable hold); no crash; no stuck state; no lost progress. |  |  |  |
| S13 | **Rotate** (orientation) | Any phase; portrait | Rotate **portrait↔landscape** (physical + OS rotation); repeat mid-stroke; | Responsive **portrait + landscape in one build** (no letterbox-only; `ad.orientation`; `Playable_orientation=0` TikTok; MRAID orientation); layout recomposes; canvas resizes (`resize`); no crash; no lost progress; `touch-action` retained; no stroke corruption; mute/CTA reachable. **Test rotate during idle, wash, tune, end card.** |  |  |  |
| S14 | **Rapid strokes** | `front`/`back`; dirt present | Many fast short drags; multi-touch second finger; pointer cancel; finger leaves canvas; quick down/up; `pointercancel`; blur; switch app mid-stroke | No crash; no NaNs; no blank canvas; progress monotonic correct; `pointercancel`/`blur` finish stroke safely; coalesced events OK; no double-count; `ENOUGH`/completion logic safe; no stroke bleed after cancel; no `requestAnimationFrame` runaway; no memory blowup; no externals. |  |  |  |
| S15 | **WebGL context loss** | Rendering in any phase; WebGL2 active | Force context loss (e.g. `WEBGL_lose_context.loseContext()` / `restoreContext()`, OS GPU reset, driver reset, tab discard+restore); then restore; background/foreground; | `webglcontextlost` **default prevented**; **no uncaught exception**; app does not hang; no crash to blank `#error`; record whether rendering **recovers** on `webglcontextrestored` / return; no NaNs; no memory blowup; (repo: `event.preventDefault()` + listener; **does not claim guaranteed visual re-render** — record actual; flag known gap). |  |  |  |
| S16 | **Blocked SDK** | Network artifact; SDK blocked/missing | Block SDK network request; remove/inject-absent SDK (`ExitApi`, `FbPlayableAd`, `openAppStore`, `mraid`, `mraid.js` blocked; Meta no `mraid`; etc.); also `mraid.open` throwing; (CTA_URL missing case); | **No crash**; gameplay unaffected; console **warning** only: `[ad] ExitApi is unavailable` / `[ad] FbPlayableAd is unavailable` / `[ad] TikTok openAppStore is unavailable` / `[ad] MRAID is unavailable` / `[ad] MRAID open failed` / `[ad] MRAID CTA_URL is not configured` / `[ad] preview CTA has no CTA_URL`; **CTA at most once**; `ready` resolves; lifecycle safe; no thrown error. **Blocked SDK on real network** manual confirm. |  |  |  |

### Additional negative / robustness checks (run on at least one mid + one low-end device per network)

| # | Check | Steps | Expected | PASS | FAIL | EVIDENCE |
| --- | --- | --- | --- | --- | --- | --- |
| N1 | No autoplay | Cold load sound-on capable; capture audio before any tap | Silent until first gesture; no autoplay |  |  |  |
| N2 | No externals | Network waterfall/HAR | Zero app `http(s)`; only allowlisted SDKs; no `fetch` app calls |  |  |  |
| N3 | No storage | Inspect storage | No localStorage/sessionStorage/cookies/IndexedDB writes |  |  |  |
| N4 | No replay | End card | Only mute + CTA; no restart/replay |  |  |  |
| N5 | CTA once | End card repeat | Exactly one CTA call |  |  |  |
| N6 | No console errors | Console | No errors; benign `KHR_parallel_shader_compile` warning acceptable; no `window.__ad` |  |  |  |
| N7 | WebGL2-missing | Old device / disable WebGL2 | No crash; `#loading` hidden; `#error` shown; no broken canvas; (plan/§README fallback; **record actual**; repo `#error` message, `fail()`; no CTA wired into `#error` — flag if fallback-CTA expected) |  |  |  |
| N8 | Reduced motion | OS reduced-motion on | Poses applied instantly; no issue |  |  |  |
| N9 | RU text | All screens | No mojibake; UTF-8; `lang=ru`; readable |  |  |  |
| N10 | No source maps / no `window.__ad` | Inspect | None |  |  |  |
| N11 | Size | Real uploaded artifact | Within network cap |  |  |  |

---

## 4. Device matrix (**required** physical devices; run **all scenarios §3** on each; portrait + landscape)

Run on **real hardware** (not emulator-only for final sign-off; emulator pre-screen allowed, note it). Record OS/browser/
WebView versions, build artifact + size, orientation, first-frame/interactive ms, FPS (60 stable / 30 min low-end),
evidence. **T7.4 cannot be marked complete without this.**

| # | Device | OS / version | Browser / WebView | Notes | Scenarios (§3) run | PASS | FAIL | EVIDENCE |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | **iPhone SE** (any gen; small screen) | iOS ___ | Safari + in-app WebViews (§5) | safe-area; small viewport; reduced-motion | S1–S16 + N |  |  |  |
| D2 | **iPhone 11** | iOS ___ | Safari + in-app WebViews (§5) | A-chip; WebGL2 | S1–S16 + N |  |  |  |
| D3 | **iPhone 14** | iOS ___ | Safari + in-app WebViews (§5) | Dynamic Island/safe-area; portrait+landscape | S1–S16 + N |  |  |  |
| D4 | **Pixel 4a** | Android ___ | Chrome + Android System WebView + in-app (§5) | mid; WebGL2; reduced-motion | S1–S16 + N |  |  |  |
| D5 | **Pixel 6a** | Android ___ | Chrome + Android System WebView + in-app (§5) | mid; WebGL2 | S1–S16 + N |  |  |  |
| D6 | **Samsung mid** (e.g. Galaxy A-series mid / S mid) | Android ___ | Chrome + Android System WebView + in-app (§5) | Samsung Internet optional; WebGL2 | S1–S16 + N |  |  |  |
| D7 | **Low-end Android** (e.g. Galaxy A1x/A5x/Go, ≤2 GB RAM, Android Go, older GPU) | Android ___ | Chrome + Android System WebView + in-app (§5) | **FPS ≥30 stable 30 min**; adaptive DPR 1.65→1.0; no crash; first-frame/interactive recorded; reduced-motion | S1–S16 + N |  |  |  |

**Performance to record per device (no number claimed in T7.1; SwiftShader E2E ≠ hardware):** first-frame **≤1.5 s**,
interactive **≤2.5 s**, **FPS 60 stable / 30 min low-end ≥30**, draw calls ≤60, triangles ≤50k gameplay (~67k
idle/front exception documented), memory stable, no leak on repeat, no crash, battery/thermal sanity on low-end.

---

## 5. In-app WebView matrix (**required**; run **all scenarios §3**; correct artifact per network; portrait + landscape)

| # | WebView (app) | Platform | Network artifact | Notes | Scenarios (§3) | PASS | FAIL | EVIDENCE |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| W1 | **Facebook** in-app browser / WebView | iOS + Android | **Meta** `dist/ad/meta/index.html` (also exercise in Meta preview §6) | `FbPlayableAd` on Meta; no MRAID on Meta; FB WebView quirks | S1–S16 + N |  |  |  |
| W2 | **Instagram** in-app browser / WebView | iOS + Android | **Meta** `dist/ad/meta/index.html` (Meta placements) | `FbPlayableAd`; no MRAID; IG WebView | S1–S16 + N |  |  |  |
| W3 | **TikTok** in-app WebView | iOS + Android | **TikTok** `dist/ad/tiktok.zip` (TikTok placement; `Playable_orientation=0`) | `playable-sdk.js`; `openAppStore`; TikTok Ads Manager §6 | S1–S16 + N |  |  |  |
| W4 | **Google** in-app browser / **Android System WebView** | iOS + Android | **Google** `dist/ad/google.zip` (Google placement) | `exitapi.js`; `ExitApi.exit`; Google Ad Preview §6; (WKWebView on iOS) | S1–S16 + N |  |  |  |

Also exercise **Unity/AppLovin MRAID WebViews** via **Unity Ad Testing** / **AppLovin Playable Preview** (§6) on real
devices once MRAID builds exist (real `CTA_URL`); verify injected `mraid`, MRAID `ready`/`viewableChange`/
`stateChange`, `isViewable`, pause/resume, `mraid.open`, no shipped `mraid.js`, **blocked SDK** (S16), portrait+landscape.

---

## 6. Network preview matrix (**required real accounts**; verify before launch; record evidence)

Tool is **user-provided**; **not run in T7.1**; **no accounts available to agent**. Use **clean built artifact**;
**real `CTA_URL`/campaign**; confirm **one CTA**, correct target, orientation, no externals, size, **blocked SDK**,
RU, no console errors. Where a tool injects SDK/`mraid`, confirm runtime **blocked-SDK** + lifecycle too.

| # | Network preview tool | Network | Artifact to submit | CTA verification | Also verify | PASS | FAIL | EVIDENCE |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | **Google Ad Preview** | Google Ads | `dist/ad/google.zip` (1 file `index.html`; ≤5 MB; ≤512; `ad.orientation`; explicit SVG close; `exitapi.js` allowlisted) | **`ExitApi.exit()` once** → campaign store target; first tap ≠ store; no `window.open` | no externals (besides `exitapi.js`); no storage; no console errors; size; portrait+landscape; RU; **blocked `exitapi.js`** (S16); Google WebView (W4); `ad.orientation` |  |  |  |
| P2 | **Meta Playable Preview** | Meta | `dist/ad/meta/index.html` (single self-contained ≤1.8 MB/2 MB; **no MRAID**; no externals) | **`FbPlayableAd.onCTAClick()` once** → Meta campaign target; first tap ≠ store | no externals; no `mraid`; no storage; no console errors; **1.8 MB**; portrait+landscape; RU; **blocked `FbPlayableAd`** (S16); Facebook/Instagram WebViews (W1/W2) |  |  |  |
| P3 | **TikTok Ads Manager** | TikTok | `dist/ad/tiktok.zip` (`index.html` + `config.json` `Playable_orientation=0`; `playable-sdk.js`; <5 MB) | **`window.openAppStore()` once** → TikTok app-store mapping; first tap ≠ store | `Playable_orientation=0` + `ad.orientation`; no externals (besides SDK); no storage; no console errors; size; `Playable_orientation` portrait+landscape; RU; **blocked `playable-sdk.js`/`openAppStore`** (S16); TikTok WebView (W3) |  |  |  |
| P4 | **Unity Ad Testing** | Unity Ads (MRAID **3.0** injected) | `dist/ad/unity/index.html` (**requires real `CTA_URL` build**; ≤5 MB; no shipped `mraid.js`) | **`mraid.open(CTA_URL)` once** → real `CTA_URL`; first tap ≠ store | injected `mraid`; `ready`/`viewableChange`/`stateChange`; `isViewable`; hidden/expanded pause; default+viewable resume; audio suspend; no externals; no storage; size; portrait+landscape; RU; **blocked `mraid`** (S16); no `mraid.js` shipped; `ad.orientation`; **cannot run until `CTA_URL`** |  |  |  |
| P5 | **AppLovin Playable Preview** | AppLovin (MRAID **2.0** injected) | `dist/ad/applovin/index.html` (**requires real `CTA_URL` build**; ≤5 MB; no shipped `mraid.js`) | **`mraid.open(CTA_URL)` once** → real `CTA_URL` | same as Unity; MRAID **2.0**; portrait+landscape; **cannot run until `CTA_URL`** |  |  |  |

---

## 7. `CTA_URL` & blocked-SDK specifics (T7.4 inputs)

- **`CTA_URL` TBD.** User supplies real value at build time; **not committed**; no invented store URL; `.env` ignored;
  **`VITE_CTA_URL`** / **`--cta=<url>`**; conceptually `CTA_URL`. Non-MRAID `#` allowed; **MRAID rejects empty + `#`**;
  verify **real CTA destination on device**; **non-MRAID campaign URL** set in ad platform. Confirm **CTA once**.
- **Blocked SDK (S16):** every adapter **warns + no crash + CTA ≤once**; `ready` resolves; lifecycle safe; see §3 table.
  On real networks also confirm **CSP**, SDK domains reachable, `mraid.js` injected (MRAID), no mixed content, no
  blocked-asset effect (assets inlined; nothing external except allowlisted SDK).
- **No-op warnings are not failures** when SDK blocked; a **crash**, **double-CTA**, **store-on-first-tap**, or
  **external request** **is** a FAIL.

---

## 8. Evidence & sign-off (T7.4)

1. Run §3 scenarios **S1–S16 + N1–N11** on **every** device §4 and **every** required WebView §5 for the **correct
   network artifact**; then run network preview §6 on real accounts with real `CTA_URL`.
2. Record **PASS/FAIL + evidence** in the columns; save artifacts (screenshots/recordings/logs/HAR/`report.json`/
   measurements) in a referenced location; note device/OS/WebView/build/size/orientation; **no secrets/CTA URL committed**.
3. Re-run automated **T7.1** gate (`npm run check:all`, `npm run format:check`, `npm run test:e2e`,
   `npm run audit:ad`) after any change; **no source/asset/package changes** for this QA pass.
4. **Known gaps to record, not hide:** no real `CTA_URL` in repo (TBD); MRAID not built in automated run (needs
   `CTA_URL`); no real network previews in T7.1; no real device QA in T7.1; **E2E uses headless SwiftShader** (~2.1 min,
   not hardware); **no claimed FPS/first-frame-ms on device**; plan §5 **JS-minified ≤600 KB not met** (~775 KB; binding
   **Meta ≤1.8 MB met**); triangle idle/front exception ~67k (washer viewmodel; not hidden); **T4.4 async readback
   deferred** (sync 330 ms); **no replay**; **RU only**; `game.retry`/`game.restart` keys present but **unused**;
   **WebGL context loss `event.preventDefault()` + listener; no explicit re-render-on-restored claim** (record actual;
   `webglcontextrestored` not separately handled); **WebGL2-missing `#error` fallback** (confirm fallback-CTA wording
   on device); TikTok `mraid`? n/a (TikTok not MRAID); CSP on real networks; `docs/stage-6-verification.md` known gaps.
5. **T7.4 (blocked on user):** provide real `CTA_URL`; build Unity/AppLovin MRAID; run **Google Ad Preview**, **Meta
   Playable Preview**, **TikTok Ads Manager**, **Unity Ad Testing**, **AppLovin Playable Preview**; run **physical-device
   QA** on **iPhone SE / 11 / 14**, **Pixel 4a / 6a**, **Samsung mid**, **low-end Android** + **Facebook / Instagram /
   TikTok / Google** in-app WebViews; record evidence here; then mark **T7.4 `[x]`**. **Agent must not mark T7.4.**

### References

- [`docs/stage-7-final-qa.md`](stage-7-final-qa.md) — T7.1 automated gate results, sizes, audit, E2E.
- [`docs/network-matrix.md`](network-matrix.md) — per-network package/CTA/MRAID/orientation/size/allowlist/audit; `CTA_URL`.
- [`docs/stage-6-verification.md`](stage-6-verification.md) / [`docs/stage-5-verification.md`](stage-5-verification.md)
  — prior automated evidence + known gaps.
- `plan.md` §4/§5/§7/§8 + Stage 7; `task.md` T7.1–T7.4; `README.md` QA checklist + CTA policy + Troubleshooting.
- `scripts/build-ad.mjs`, `scripts/audit-playable.mjs`, `scripts/check-single-no-fetch.mjs`; `dist/ad/report.json`.
- `src/ad/*` (`bridge`, `cta.createOnce`, `lifecycle`, `networks/{google,meta,tiktok,mraid,preview,simple}`),
  `src/core/{fsm,progress,renderer,loop}`, `src/audio/audio.ts`, `src/ui/hud.ts`, `src/stages/**`, `src/main.ts`,
  `index.html`, `text/ru.json`, `playwright.config.ts`, `tests/e2e/playable.spec.ts`, `.github/workflows/ci.yml`.
