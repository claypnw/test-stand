# Shared Hearth narration — Muse integration notes

**Status:** isolated prototype. Existing production pages/repositories were not changed.
Copy the production files in this folder into each website's existing static asset directory. The seven narrator options are those Clay liked in the Morning Scroll. The black movable-free floating playback panel keeps the same button order and appearance as that test. The parchment toolbar and smaller section buttons use the same brown-on-parchment theme.

## 1. Copy once per origin

Use the directory `shared/`: `narration.mjs`, `narration.css`, `version.mjs`, `reader-worker.mjs`, `voices.mjs`, all seven `*.onnx`, `g2p/`, `misaki/`, `vendor/` (including the exact content-addressed ORT directory), `paradee-g2p.js`, `misaki-en.js`, `tokenizer.mjs`, `tokenizer.json`. Keep `NOTICE.txt`, `licenses/`, and `SHA256SUMS.txt` in source and retain attribution. The `tests/` folder is for QA and need not go live. No public preview or external service is required.

The single largest file is the ONNX Runtime WASM (~12 MB), within Cloudflare's 25 MiB per-file limit. Approximate total assets are 55 MB; each visitor downloads only the selected voice and necessary frontend/runtime resources. The first load may be slow, especially on low-end tablets or connections. Do not promise instant playback. The browser may cache these files; this is not an offline install or guaranteed full offline website.

For each page, copy the matching page adapter supplied in the rest of the handoff (do not blindly replace current production changes). The common tags are:

```html
<link rel="stylesheet" href="../shared/narration.css">
<script type="module" src="../shared/narration.mjs"></script>
```

Use the page's correct relative path or same-origin absolute path, e.g. `/shared/narration.mjs`. If the page sits on another origin, host a copy of shared assets on that origin; **do not point guests' speech at a third-party engine website**. Existing Cloudflare Pages sites can serve this as static files; no Workers AI, API key, paid account, credit card, or usage billing is required for the speech engine. Preserve the user's existing hosting plan; review platform limits and terms before release.

## 2. Mark only the intended content

Optional toolbar placement:

```html
<div data-hearth-player></div>
```

Section:

```html
<article data-hearth-narrate="rim-journey"
         data-hearth-title="Journey across the Rim">
  <h2>Journey across the Rim</h2>
  <p>The traveler crossed the pine forest.</p>
  <div data-hearth-exclude>Metadata not for narration</div>
</article>
```

Each key must be unique within one page. The toolbar reads marked, visible sections in DOM order; each section button reads only that section and stops. Avoid nesting independently readable sections unless intentionally separating parents from children. If a heading or label is not part of the marked text, the player prepends the approved title for clarity; it avoids duplicate leading titles. To pronounce an exact word or phrase, use:

```html
<span data-hearth-narrate="word-riften" data-hearth-title="Pronounce Riften"
      data-hearth-exact data-hearth-individual-only>Riften.</span>
```

The individual-only item keeps its own button, is not a separate track in whole-page mode, and its ordinary text remains in any marked parent. Do not annotate tables' individual rows unless specifically needed; controls for rows appear in their first cell. Normal article/container annotations are preferred.

The reader ignores unmarked pages, navigation, admin controls, dialog contents, form controls, forms, hidden/inert/aria-hidden elements, editable content, embedded audio/video, script/style, SVG/canvas, and explicit `data-hearth-exclude` / `data-hearth-private` blocks. This is a restrictive selection mechanism, not automatic data classification: never mark an area containing secrets, account records, payment information, private guest data or identifiers unless intentionally separated as explicitly approved, non-sensitive story content. Review every adapter's actual text.

For rendered dynamic entries, annotate the intended public text after render. DOM changes refresh section controls automatically; you may also call `document.dispatchEvent(new Event('hearth-narration-refresh'))`. Do not mark arbitrary hidden data or broad page wrappers that contain private information. The player reads a snapshot when the guest starts a track; it does not continuously monitor input changes.

## 3. The one deliberate exception for a guest-created story

The main character builder requires reading the guest's latest edited, explicitly approved story. Never enable all textareas or forms. Register a local, narrowly scoped provider only for the approved story fields:

```html
<section data-hearth-narrate="guest-story" data-hearth-title="Your backstory"
         data-hearth-provider>
  <h2>Your backstory</h2>
  <!-- Existing approved story interface; do not annotate private inputs. -->
</section>
```

In that page's existing trusted script:

```js
document.addEventListener('hearth-narration-request', event => {
  if (event.detail.id !== 'guest-story') return;
  // Only Clay's approved story/arrival/season/accepted quest fields.
  // Never read arbitrary input fields, login, personal info, or payment data.
  const text = getCurrentApprovedStoryText();
  event.detail.provide({text, title:'Your backstory'});
});
```

`getCurrentApprovedStoryText` is implemented by the specific page adapter, not a built-in function. The provider is synchronous, only called when the guest clicks a section or full-page reading button, and accepts text only, maximum 250,000 characters. An empty result is omitted. Optional `exact:true` in the provider value prevents adding the title to an exact pronunciation. The engine splits long text into ~8,000-character worker requests. No speech text travels to a server; it is passed to a worker within the same browser. This exception must remain narrowly targeted and documented.

## 4. Replace old speech implementation without removing it

Preserve the original Muse speech UI and related voice code in inert HTML comments, a disabled template, or a commented voice-specific listener. Keep source as evidence for Muse to review and for rollback. Do not comment out unrelated scripts, controls, navigation, input processing, or business logic. If a script contains multiple features, isolate just the legacy speech-specific event handlers. An old inactive code fragment must not execute or run a second speech engine. If old speech code is generated or bundled, preserve the original source and record the exact feature switch used to disable it. Do not remove links, wording, artwork, article text, user interactions or page-specific design.

## 5. Player behavior (Morning Scroll)

- Click section button to read only that section. Click **Listen to the whole page** to start at the first approved section and continue in order.
- Dual voice selectors synchronize; Hugh is default. Switching mid-section restarts that section in the new voice, avoiding mix of two voices.
- **Start of section or section before**, **Back 10 seconds**, **Play or resume**, **Pause**, **Forward 10 seconds**, **Next section**, **Stop** work within generated audio. In very long articles or full pages, only currently generated audio can be sought. Time shows generated duration while synthesis continues; this avoids inventing a total duration.
- The whole-page queue only retains current approved text snapshots. Audio buffers are freed at completion and retained worker is shut down after two idle minutes. Stop immediately terminates the worker, clears queue/audio, and closes panel; pagehide also closes the AudioContext. A replay regenerates the selected approved text. No recording or audio is uploaded.
- All controls are keyboard accessible, labeled, high contrast; the original seven controls resize for small screens. No Apple/Android hardware test yet.

## 6. Security and production review

Use HTTPS. Keep the verified worker and all assets on the same origin. Localhost is supported for development. Opening these files with `file://` may fail because browsers restrict module workers and model fetching; serve from a local static test server or your HTTPS staging environment instead. The reader uses only local JS, source-readable frontend, fixed ONNX graphs, and published ONNX Runtime Web. No custom Mesm PDN runtime, PLX2 WASM or remote speech service is included. No fallback to browser/system TTS.

Worker validates pinned SHA256 for voice graphs, required frontend assets, and all three ORT runtime distribution artifacts. RC4 feeds the exact verified WASM bytes to ORT. JavaScript module preflight catches stable corruption but URL import cannot prove execution of those exact byte arrays; immutable path, secure hosting, independent live readback and strict worker CSP are mandatory. See DEPLOYMENT-INTEGRITY.md for the full security boundary and host-specific publishing gate. Voice ids are allowlisted. No dynamic remote code, user-defined URL, model URL or credential input. Audio output must be finite and is bounded per chunk/request. The model/worker integrity checks do not guarantee entire-site security. Compare all shipped files with `SHA256SUMS.txt`, re-review code and attribution, keep original security headers, and merge `headers-snippet.txt` with worker's real path. Run network checks while processing actual guest content. No GET/POST with story text or any non-local request is permitted. Model download itself is ordinary static asset traffic. Do not use third-party CDN scripts or service fallback. ORT distribution is prebuilt from Microsoft, not a source build or full security audit. See `NOTICE.txt` and retained license texts. Use controlled releases; never silently upgrade models/runtime.

## 7. Verify before deployment

- Run `node tests/test_models.mjs` to verify pinned hashes and long-text splitting.
- Optional test all seven actual model inferences locally using installed ONNX Runtime Web v1.23.2 Node distribution: set environment variable `ONNX_NODE_RUNTIME` to its absolute path `dist/ort.node.min.mjs`, then run the same test. No network is used by inference test.
- Browser smoke fixture: `tests/fixture.html` under a local dev server or HTTPS preview. Optional Playwright harness `python tests/test_narration.py` requires Python Playwright and installed Chrome/Chromium; set `CHROMIUM_EXECUTABLE` if needed. A server bound to 127.0.0.1 is started only for that test. The harness checks posted text, privacy exclusions, local provider, individual-only pronunciation, full/single queue, pause/resume/stop and no off-site request. The initial Chromium binary was unavailable; an alternate installed headless Chromium 131 was later found for final control/payload testing. Run the actual-audio harness on Muse's staging/test devices as well.
- Fast independent control test: `python tests/test_controls.py` uses the same real browser and a mock worker with a silent 20-second buffer. It verifies exact posted text, privacy exclusions, navigation, timing controls, voice switching, current guest-story selection, valid table-row placement, and Stop/pagehide cleanup without waiting for models. This is a control test, not a speech-quality test.
- Manually test each page adapter, normal article selection, dynamic changes, reading order, and the two-page edited backstory; no hidden/private fields. Run on Windows Chrome, Android phone/tablet, iPhone Safari and iPad Safari. Verify audio is intelligible, all lines are present, first-audio delay acceptable, progress accurate, stop/pause reliable; test with network disconnected after local assets cache only if offline capability is desired.

## Validation performed in this handoff

1. Node syntax checks passed for player and worker. Hashes verified for all seven voices and fixed worker assets. Text-splitting test preserved the sample content.
2. Offline Node ONNX inference succeeded on all seven models: finite 24 kHz audio output, approximately 2.27–2.40 seconds each from sample phonemes. Cold model setup+inference: Hugh 14.089s, Edwin 11.792s, Bryony 8.558s, Maeve 6.579s, Miles 3.522s, Hadley 6.986s, Heart 2.519s in this concurrent cloud executor. These are not guest-device benchmarks.
3. Managed private Chrome preview (no production publication) showed all seven voice choices, actual Hugh audio was produced and playback clock moved. Cold first audio reported 64.0 seconds in that cloud session; a subsequent same-voice re-read produced audio within several seconds, not a controlled benchmark. The visual check showed the black floating seven-control layout, parchment banner, narration selectors and section buttons. Pause/resume, back-10 seek, Next, full-page progression, synced switch to Bryony and Stop/hide were observed. Audio quality was not audibly evaluated in the automation; switching voice was verified visually, not full second-voice playback in that browser.
4. Exact/individual-only and dynamic DOM insertion refinements added afterward; syntax/model integrity rechecks passed. Final automated headless Chromium 131 control/payload test passed: exact pronunciation; no duplicate whole-page track for individual-only pronunciation; single/full queue; ten-second forward/back seek; pause/resume; next; synced narrator; current edited guest story; valid dynamic table row insertion; private/hidden/form exclusions; Stop and pagehide panel cleanup. This test used a mock worker and silent buffer (not speech inference). Full real-audio browser fixture remained in progress; rerun on Muse's staging/test machines. Mobile and production-site end-to-end QA remain required. No claims of universal support, complete security review, or production readiness.

## 8. Common visible release version — major revision

All participating HTML pages display **Hearth release v3.0.0-rc.4** in a small parchment badge at the bottom right, after their original content. This label identifies the encapsulated code/help/ITIL release; it does not replace any existing page-specific application version. This is a *release candidate*, not a live production release.

The single source is `shared/version.mjs`, exported constant `HEARTH_VOICE_VERSION`. The narration module imports it automatically, so each existing narration adapter gets the footer without additional markup. A page that does not import narration (e.g. the preview index) imports `shared/version.mjs` directly and links `shared/narration.css`. For a page with a dedicated scrolling app shell, a site adapter may optionally identify a final normal-flow container with `data-hearth-version-slot`. Do not create an overlay or hide any existing application-specific version.

The footer is tagged `data-hearth-exclude` and uses a footer element; neither page narration nor section narration reads it. The observer restores one footer after dynamic content changes only when needed, so its own insertion does not create a mutation loop. The badge uses explicit dark text on parchment for readability on both dark and light page themes, and static layout with no overlay.

Muse: after formal approval, update only the version constant in `shared/version.mjs` to the released semantic version (e.g. `v3.0.0`); update the release record, retest after stamping, regenerate all manifests, and stage the complete release. Do not manually type the version into every HTML file or label an unapproved candidate as production.

Version checks: `python shared/tests/test_version_paths.py` from the archive root verifies all 45 linked preview documents plus the shared QA fixture and portal use the common module/CSS. Private Chrome QA confirmed one static, right-aligned version footer on the portal, Gilded directory and hash-routed merchant detail; the merchant footer remained present after the dynamic route change. Initial desktop view exposed low contrast on dark backgrounds, so a high-contrast parchment badge was added. Its final label, positioning, exclusion, and colors were then verified in a 375 CSS-pixel-wide actual merchant-page preview in an iframe (not physical phone hardware). No live pages were modified.

## Independent QA privacy hardening (rc.3)
Custom public-content providers must read current approved visible live nodes only and reject explicit privacy/exclusion, inert state, hidden ancestors, CSS-hidden or opacity-zero nodes. For dynamic allowlists, set data-hearth-guard and handle hearth-narration-guard synchronously on every selection; the shared player fails closed unless the current approved element is confirmed. Remove stale marks and test synthetic private sentinels, changed headings, moved cards and private filter transitions. This does not alter normal nonvoice behavior. See independent-review/.

## RC4 peer-review runtime hardening

The three original ORT distribution artifacts now live in one fixed content-addressed directory, not at replaceable generic URLs. Their pins are checked before importing ORT; WASM executes from the checked buffer. Never replace files at that immutable URL. Dynamic worker JavaScript import still resolves URLs later, not checked byte arrays, so do not represent JS preflight as complete preexecution integrity. Follow the mandatory host-specific instructions and live readback in `DEPLOYMENT-INTEGRITY.md`; the exact actual test results are in `QA-RC4.md`. No live site changed.
