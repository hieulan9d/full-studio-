---
name: canvas-muse-flow
description: >-
  Use this skill whenever generating AI images or videos through Infinity Studio
  Canvas (`127.0.0.1:17371`), Google Flow (`flow::*`), or Muse (`muse::*`), or
  writing/updating canvas automation scripts (`anh.py`, `video_ai.py`, `ep.py`).
  Provides exact Muse image pixel resolutions, Flow/Muse concurrency rules,
  stuck-job retries, and canvas layout/export gotchas.
---

# Canvas + Flow + Muse Generation Rules

## 1. Muse Image (`muse::muse-image`)

**CRITICAL — Always pass exact pixel dimensions in `size`** (never pass ratio strings like `"16:9"`, which fall back to blurry `498x280` previews):

| Aspect Ratio | `size` Parameter |
|---|---|
| `9:16` | `1152x2016` |
| `16:9` | `1536x864` |
| `1:1` | `1024x1024` |

- **Endpoint**: Routed through Canvas `muse::*` channel (remote endpoint `<muse-remote-endpoint>/v1`, configured in `apps/canvas/muse-remote.local.json`; local port `18610` being closed is normal when using the remote endpoint).
- **Watermark**: Output has **no** Gemini star watermark. When running `xoa_sao.py`, copy Muse images directly into `anh-sach/` without skipping them for non-Flow resolutions.

## 2. Flow Image (`flow::flow-nano-banana-3`, `flow::flow-nano-banana-pro`)

- Pass ratio strings in `size` (`"16:9"`, `"9:16"`, `"1:1"`).
- Output resolution is typically `2720x1530` (occasionally `1344x756`) and may contain a Gemini star at the bottom-right corner — clean via `xoa_sao.py` into `anh-sach/`.
- **Low-credits behavior**: `minCredits.image = 0` — Flow image generation still runs normally even when `credits <= minCredits.video` (default `50`). For Flow **video**, accounts with cached `credits <= minCredits.video` are skipped without opening Brave, and after a video completes with remaining `credits <= minCredits.video`, the Flow browser is closed automatically.
- **Stuck-job recovery**: Track `loading_since` per key; if any node stays in `loading` longer than **180–240 seconds** (or returns `error`), delete its full node chain (text + config + image) via `canvas_delete_nodes` and re-submit.
- **Layout**: Arrange in a compact **6-row vertical grid** (`x = base + 1500 * (i // 6 % 4)`, `y = 340 * (i % 6)`).

## 3. Flow & Gemini Driver Lifecycle + Bounded Retry

- **App exit cleanup**: Closing the Electron app triggers `stopAll()` (`flow.closeAllBrowsers()` + `gemini.closeAllBrowsers()`), closing all Flow and Gemini Brave windows/tabs automatically (up to 6s grace timeout).
- **Flow bounded transient retry** (`flow-driver.js`): Non-anti-bot transient UI/network/render errors automatically close Brave → wait `3000 * attempt` ms → reopen → create a **new Flow project** → retry up to **2 times** (max 3 total attempts). Download-stage failures only re-fetch (`fetchVideo(0)`) once without re-generating.
- **Gemini web bounded transient retry** (`gemini-driver.js`): Non-anti-bot transient errors close Brave → wait `3000 * attempt` ms → reopen → retry up to **2 times** (reusing `chatUrl` only on post-submit download failures; clearing `chatUrl` on server error / overload). Accounts are marked rested for the day (`limitedDay`) **only** on daily `LIMIT` quota errors.
- **Automatic Flow Video → Gemini Web fallback** (`flow-driver.js`, `main.js`, `flow-cli.js`, `ai-batch.js`): When a Flow **video** job fails with `"unusual activity"` / `"hoạt động bất thường"` (closing the Flow Brave window first) or hits low/exhausted credits (`<= minCredits.video`, default `50`), `flow-driver.js` automatically falls back to `gemini.generateVideo(...)` (injected via `setup(..., { videoFallback })`, preserving reference image filenames in `gemini-driver.js`). In `ai-batch.js --source flow`, if zero Flow accounts are above `minCredits.video`, the entire batch automatically switches to usable Gemini web accounts.
- **Strict immediate-stop compliance**: CAPTCHA (`captcha`, `google.com/sorry`, `xác minh`), `"unusual activity"` / `"hoạt động bất thường"`, login prompts (`Cần đăng nhập`, `accounts.google`), and content policy refusals (`vi phạm`, `policy`, `chính sách`, `từ chối`) **never** auto-retry on Flow — they stop immediately (`FLAGGED` / `NEEDS_USER`). Furthermore, CAPTCHA, login, verification, and content policy refusals (`NO_FALLBACK`) **never** fall back to Gemini web.

## 4. Muse Video (`muse::muse-video`)

- Use `canvas_generate_video` with:
  - `model`: `"muse::muse-video"`
  - `referenceNodeIds`: `[img_node_id]`
  - `size`: `"16:9"` or `"9:16"`
  - `seconds`: `"1"`–`"10"` (default `"6"`)
- **Concurrency & spacing**: Run up to **`WINDOW = 5`** concurrent jobs, with a **2–5 second delay** (`time.sleep(3)`–`5`) between consecutive dispatches.
- **Layout gotcha**: Do **NOT** pass `x`/`y` directly to `canvas_generate_video` (can leave config nodes stuck in `idle` without spawning video nodes). Wait ~3 seconds after dispatching, then move each `[ref_img] -> [text] -> [config] -> [video]` chain with `canvas_move_nodes` into a compact **6-row vertical grid**.
- **Watermark**: Muse clips are watermark-free — set `USE_CLIP_STAR_MASK = False` in `dung.py` so clean corners are not unnecessarily inpainted.

## 5. Canvas Export Gotcha

- Before triggering `export:folder`, bring the export node into the viewport (`canvas_set_viewport` + `canvas_select_nodes`), wait ~2s, then update `metadata.exportRequest` with a unique value and wait for `manifest.json` mtime to advance.
