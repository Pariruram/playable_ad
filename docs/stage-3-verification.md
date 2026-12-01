# Stage 3 verification — ad layer

Date: 2026-12-02  
Previous: Stage 2 complete (`59ffdd8`)  
Stage 3 commits:

- `e1a8528` feat(ad): add ad port and preview adapter
- `05dd9c9` feat(ad): add google meta and tiktok adapters
- `39fcd9c` feat(ad): add mraid adapter and lifecycle
- `ed953eb` feat(ad): wire network bridge and lifecycle into app

## Adapter matrix

| Network | `id` | CTA call | Ready | Lifecycle |
| --- | --- | --- | --- | --- |
| Google | `google` | `ExitApi.exit()` | immediate | visibility only |
| Meta | `meta` | `FbPlayableAd.onCTAClick()` | immediate | visibility only |
| TikTok | `tiktok` | `window.openAppStore()` | immediate | visibility only |
| Unity/AppLovin | `mraid` | `mraid.open(CTA_URL)` | `ready` event or non-loading state | `viewableChange` + `stateChange` |
| Dev preview | `preview` | opens `CTA_URL` only if it is a real URL | immediate | visibility only |

All adapters use `createOnce` for the CTA, keep pause/resume listener sets, and expose `dispose()`.
Missing network APIs log a warning and do not redirect.

## Unit tests

```text
Test Files  4 passed (4)
Tests       8 passed (8)
```

Covered: `createOnce`, Google/Meta/TikTok CTA once, missing API safety, MRAID open once + URL guard,
lifecycle reference-counted holds (`ad` + `document`).

## Build

```text
dist/index.html                   2.67 kB │ gzip:   1.14 kB
dist/assets/index-I_LX0u8J.css    9.19 kB │ gzip:   3.11 kB
dist/assets/index-CK2VSqLz.js   758.95 kB │ gzip: 202.31 kB
✓ built in 178ms
```

## Dev smoke (Chromium)

`window.__ad.state()` after a real tap:

```json
{
  "phase": "front",
  "progress": 5,
  "network": "preview",
  "viewable": true,
  "audio": "running"
}
```

With `document.hidden = true` + `visibilitychange`:

```json
{ "audio": "suspended", "viewable": false, "phase": "front" }
```

After restoring visibility:

```json
{ "audio": "running", "viewable": true, "phase": "front" }
```

Two calls to `__ad.cta()` produced exactly one warning (`[ad] preview CTA has no CTA_URL`) and no
console errors. The full gameplay flow from Stage 2 (idle → wash → turn → wash → tune ×3 → launch →
CTA) still works.

## Known gaps (later stages)

- Stage 5 must inject `exitapi.js` for Google and the TikTok SDK + `config.json`; this stage only
  defines the calls.
- `CTA_URL` is unresolved. MRAID warns and does nothing until it is set. Preview is safe.
- MRAID was unit-tested with a stub, not yet in a real Unity/AppLovin preview.
- Bundle is still 759 KB JS + 1.5 MB GLB; Stage 4/5 handle size and single-file packaging.
- No E2E test yet (Stage 6).
