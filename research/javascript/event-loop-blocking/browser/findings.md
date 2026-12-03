# W3 `browser`: detecting and measuring blocking in browser pages (Phase 1 findings)

Written 2026-12-03 by agent W3; saved by the coordinator from W3's report (the harness asks subagents to return findings as text).
**Every lab result is preliminary**: Phase 1, headless only, on a machine shared with four other agents, with a one-minute load
average of 2.8 to 12.3. The deep dive quotes only the Phase 2 pass (`browser/pass.sh`).

Builds: Google Chrome 158.0.8127.108, Microsoft Edge 158.0.4370.45, Firefox 161.0, on macOS 26.1, Apple M2 (arm64). Firefox times:
both runners set `privacy.reduceTimerPrecision=false`, which gives 20 µs `performance.now()` steps (`browser-l2`); the exception is
`browser-l11`, which keeps Firefox's defaults.

Abbreviations:
- LoAF: Long Animation Frames API (`long-animation-frame` entries).
- INP: Interaction to Next Paint.
- CDP: Chrome DevTools Protocol.
- BiDi: WebDriver BiDi.
- COI: cross-origin isolation (`crossOriginIsolated === true`).
- rAF: `requestAnimationFrame`.
- hb: the probe's timer heartbeat (`lib/probe.mjs`, re-armed every 1 ms).
- mc: MessageChannel heartbeat.
- fsl: `forcedStyleAndLayoutDuration`.

## 1. Answers

**A1. Long Tasks (`longtask`).**
- A task (including its microtask checkpoint) of 50 ms or more gets an entry.
  - The spec's definition says "exceeds 50ms" (s1), but its reporting algorithm aborts only below 50 ms (s2).
  - Chrome 158 reports `>= 50 ms` from its LoAF monitor (s14, s15).
- Attribution stops at the frame: name "self", attribution "unknown", containerType "window". It never names the script (s3; l3 raw line `"attr":"unknown/window"`).
- Chrome and Edge only; Firefox 161 has no `longtask` (s35, s31; l1).
- Measured entry durations equal the block (100 → 100, 250 → 250) and are whole milliseconds (l3).
- Evidence: s1–s3, s14, s15, s31, s35, l1, l3.

**A2. LoAF.**
- A frame (or a task needing no render) of 50 ms or more gets an entry (s4, s5, s12).
- `blockingDuration` is computed as: render time added to the longest task, then for each task over 50 ms, (duration − 50) is summed (s6, s13).
  - Measured: 100 ms block → blocking 49.9–50.1; 250 ms → 199.9–200.2; rAF-callback block → its time counts as render time (l3).
- `scripts[]` lists scripts of 5 ms or more.
  - The spec says "greater than 5"; Chromium says `>= 5` (s7, s12).
  - Each script has `invoker` (`TimerHandler:setTimeout`, `FrameRequestCallback`, `BUTTON#b.onclick`, `Scheduler.yield.then`), `invokerType` (`user-callback`, `event-listener`, `resolve-promise`), `sourceURL` and `sourceCharPosition`.
  - `sourceCharPosition` pointed exactly at the anonymous callback's first character (offsets 4526, 4678, 4822, 5086 in calib-core.mjs), and `sourceFunctionName` was "" for arrow functions (l3).
- `forcedStyleAndLayoutDuration` ≈ the forced-layout block (fsl 101.5–101.8 in a 101.8–102.1 ms block, Chrome) (s9, l3).
- No-render LoAF: a 100 ms timer task with nothing to render still gives a LoAF, renderStart 0, blocking 50.3 (s5, s11, l4).
- Chrome and Edge 123+; not Firefox (s10, s32, s35, l1).

**A3. Event Timing and INP.**
- Only trusted events are exposed (s19, s37). `durationThreshold` is at least 16 ms, default 104 ms (s17, s16, s47).
- Duration is rounded to the nearest 8 ms (s18). Chromium rounds before comparing with the threshold (s45); Firefox compares the raw duration (s46).
- INP is the worst interaction, ignoring one per 50 interactions (s21).
- Measured with trusted headless input (l9): click handlers of 20/50/100/250 ms gave entry durations of 24/48/104/248 ms in Chrome, Edge and Firefox; keydown 50/150 → 56/152.
  - The rounding makes `startTime + duration − processingEnd` negative (−2.2 ms) for 50 and 250 ms handlers.
  - INP estimate: 256 ms (Chrome) and 248 ms (Firefox), with 12 interactions.

**A4. rAF gaps.**
- The gap is the block plus up to one frame.
- Chrome: timer-20 → 24.8–37; timer-100 → 101.3–113.5; raf-100 → 100–100.1.
- A 20 ms block always cost at least one frame (l3).

**A5. Heartbeats.**
- Timer heartbeat: floor p50 4.5 ms (Chrome, Edge) and 4.06–4.08 ms (Firefox), because of the HTML nesting clamp (s22). It reports blocks ≥ 20 ms at block + 0.1–6.4 ms (l3).
- The p99 gap at idle is 9.9–10.2 ms in Chrome and Edge, and 12.9–21.3 ms in Firefox (l3).
- MessageChannel heartbeat: floor 0 ms (p99 0.02–0.1), accurate to within 0.1–3 ms. But it is a busy loop (3,587,285–4,766,225 messages per ~11 s run), and in Firefox it dropped rendering to rAF p50 66.8 ms (l5).

**A6. `performance.now()` resolution.**
- Chrome and Edge: 0.1 ms, and 0.005 ms with COI (s26).
- Firefox defaults: 1 ms, and 0.02 ms with COI (s48, s49, l11).
- Firefox with `reduceTimerPrecision=false` (the runners): 0.02 ms (s48, l2).
- `measureUserAgentSpecificMemory` exists only with COI (Chrome, Edge) (l1).

**A7. Support matrix, headless (l1).**
- `supportedEntryTypes` in Chrome and Edge 158 (identical): element, event, first-input, interaction-contentful-paint, largest-contentful-paint, layout-shift, long-animation-frame, longtask, mark, measure, navigation, paint, resource, soft-navigation, visibility-state.
  - Entries delivered in the support run: longtask 2, long-animation-frame 2–3, paint 2, largest-contentful-paint 1, visibility-state 1.
  - event and first-input: 0, because only script-dispatched input was used there.
  - layout-shift, element, soft-navigation and interaction-contentful-paint: 0 (nothing in the page triggers them).
- Firefox 161: event, first-input, largest-contentful-paint, mark, measure, navigation, paint, resource.
- APIs present:
  - Chrome and Edge: `scheduler.postTask`, `scheduler.yield`, `navigator.scheduling.isInputPending` (still present; see JB-R8), `performance.interactionCount`, `performance.memory`.
  - Firefox: `scheduler.postTask`, `scheduler.yield`, `performance.interactionCount`; no `isInputPending`, no `performance.memory`.
- Event Timing entries arrive in all three with trusted input (l9).
- WebKit: prepared (windowed).

**A8. Calibration.** See the table in l3. Headless Chrome produces frames and LoAF entries (rAF p50 16.7 ms, 593–601 frames per run, renderStart > 0) (l3). Default headless without flags: same picture, 1 run (l7).

**A9. Trusted input in headless mode: yes.**
- CDP `Input.dispatchMouseEvent` / `dispatchKeyEvent` (Chrome, Edge) and BiDi `input.performActions` (Firefox) give handlers `isTrusted === true` and Event Timing entries (l9).
- No primary source says CDP input is trusted (s40 note). The WebDriver spec says it for WebDriver actions (s38).
- `el.click()` and `dispatchEvent(new MouseEvent('click'))`: `isTrusted` false, 0 Event Timing entries, `interactionCount` unchanged. LoAF still shows them: a 200.5–201 ms frame with two `BUTTON#b.onclick` scripts (l9).

**A10. A busy Worker does not delay the main thread** (l8).
- Chrome and Edge: main heartbeat max 5.4–7.9 ms, rAF max 17.6–17.8, 0 long tasks, 0 LoAFs, while the worker's own heartbeat saw 250.0–250.3 ms gaps.
- Control on the main thread: 250.4–251.6 ms, three 250 ms long tasks.
- Firefox: the worker's 250 ms blocks never appeared on the main thread, but unrelated 23–30 ms gaps occurred in 4 of 5 runs.

**A11. Finding the blocking script.**
- LoAF `scripts[]` gives sourceURL + sourceCharPosition (l3).
- A CDP trace (`Tracing.start`, categories devtools.timeline, toplevel, v8.cpu_profiler) shows RunTask 121.7 ms → EventDispatch "click" → FunctionCall url `/lab/browser/input-page.mjs` line 15, and its profile chunks name `slowClickWork` and `busyWait` (l10).
- The CDP `Profiler` domain (100 µs sampling) gives `slowClickWork` 97.37 ms self time (l10).
- Field measurement: the web-vitals attribution build (`web-vitals/attribution`, v6.2.3) attaches LoAF entries to INP (s29, s30). Not run: no package downloads.
- DevTools GUI: the trace file in browser/big/ can be loaded there (not checked).

**A12. The fix** (link JB-R7, only as the fix), 250 ms of work in 5 ms chunks (l6).
- `scheduler.yield()`:
  - No long task.
  - LoAFs of 50.3–105.1 ms with blocking 0.
  - rAF max 105.3 ms (Chrome, Edge) and 50.0–50.1 ms (Firefox).
  - Timer heartbeat 250.3–262.4 ms, so the heartbeat "sees" a 250 ms block that is not a long task.
  - Mechanism (Chrome): user-visible continuations run at a priority above normal timer tasks (s43, s44), and rendering is promoted only after 100 ms without a frame (s42).
- `setTimeout(0)` chunks: no long task, no LoAF, heartbeat ≤ 10.6 ms, rAF ≤ 21 ms, but 444.8–459.6 ms of wall time instead of 250 (4 ms clamp, s22).

## 2. Sources

Rank notes:
- Specs and project source/docs are Rank 1 (tier B rule 2 or class 1).
- developer.chrome.com is Rank 1 for Chrome's own behaviour.
- web.dev is Rank 4; MDN is Rank 3.

Ranks come from `classify-source.mjs`. Only html.spec.whatwg.org (Rank 1) and developer.mozilla.org/en-US/docs (Rank 3) are tier A; every other URL is tier B with no rule.

Pinned source:
- Chromium: tag 158.0.8127.108 (chrome/VERSION 158.8127.108).
- Firefox: tag FIREFOX_161_0_RELEASE on github.com/mozilla-firefox/firefox. The research copies at searchfox "firefox-release" (161.0.1) were re-checked line by line against the tag.

Rows are: id. Title, publisher, year, rank. URL. Quote (verbatim). What it backs.

- **s1.** Long Tasks API, WICG (Web Platform Incubator Community Group) Draft CG Report, 2026-11-23, Rank 1.
  - https://wicg.github.io/longtasks/#long-task (w3c.github.io/longtasks redirects here; the existing doc cites the discontinued w3.org/TR/longtasks-1)
  - "Long task refers to any of the following occurrences whose duration exceeds 50ms:"
  - Backs: the definition (task + microtask checkpoint; update the rendering; UI-thread work).
- **s2.** Same spec. https://wicg.github.io/longtasks/#report-long-tasks
  - "If end time minus start time is less than the long tasks threshold of 50 ms, abort these steps."
  - Backs: the normative threshold, 50 ms or more.
- **s3.** Same spec, same anchor.
  - "Set attribution’s name attribute to "unknown"."
  - Backs: no script attribution (containerType "window", #dom-taskattributiontiming-containertype).
- **s4.** Long Animation Frames API, W3C Editor's Draft, 2026-10-20, Rank 1.
  - https://w3c.github.io/long-animation-frames/#long-animation-frame
  - "A long animation frame refers to any of the following occurrences whose duration exceeds 50ms:"
  - Backs: the LoAF definition.
- **s5.** Same spec. #record-task-end-time
  - "If frameDuration is equal or greater than 50 milliseconds, then queue a long animation frame entry given document, timingInfo, and a new paint timing info. Note: even though there was no actual visual update, we mark a long animation frame here because it would be blocking in a scenario where it coincided with an unrelated visual update."
  - Backs: the no-render LoAF.
- **s6.** Same spec. #dom-performancelonganimationframetiming-blockingduration
  - "Otherwise, increment sortedTaskDurations[0] by renderDuration." and "For each duration in sortedTaskDurations, if duration is greater than 50 then increment totalBlockingDuration by duration - 50."
  - Backs: the blockingDuration formula.
- **s7.** Same spec. #finish-the-pending-script
  - "If the duration between scriptTimingInfo’s start time and scriptTimingInfo’s end time is greater than 5 milliseconds, then append scriptTimingInfo to frameTimingInfo’s scripts."
  - Backs: the 5 ms script threshold.
- **s8.** Same spec. #enumdef-scriptinvokertype
  - "enum ScriptInvokerType { "classic-script", "module-script", "event-listener", "user-callback", "resolve-promise", "reject-promise" };"
  - Backs: invokerType values.
- **s9.** Same spec. #sec-PerformanceScriptTiming
  - "The forcedStyleAndLayoutDuration attribute’s getter step is to return the sum of this’s timing info’s forced style duration and forced layout duration."
  - Backs: fsl.
- **s10.** Long Animation Frames API, Chrome for Developers, 2024 (updated 2024-10-14), Rank 1 for Chrome's own behaviour.
  - https://developer.chrome.com/docs/web-platform/long-animation-frames
  - "Following an origin trial from Chrome 116 to Chrome 122, the LoAF API has shipped from Chrome 123."
  - Backs: support; `pauseDuration` = alert or sync XHR time.
- **s11.** Same page, #long-frames-api.
  - "Such non-rendering long animation frame are still included in the Long Animation Frames API when greater than 50 milliseconds (with a renderStart time of 0) to allow measuring of potentially blocking work."
  - Backs: the no-render LoAF in Chrome's words.
- **s12.** animation_frame_timing_monitor.cc, Chromium, 2026, Rank 1.
  - https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/frame/animation_frame_timing_monitor.cc#40
  - "constexpr base::TimeDelta kLongAnimationFrameDuration = base::Milliseconds(50);" (line 40); "constexpr base::TimeDelta kLongScriptDuration = base::Milliseconds(5);" (line 42)
  - Backs: thresholds. Line 216 `>= kLongAnimationFrameDuration`; line 895 drops scripts `< kLongScriptDuration`.
- **s13.** Same file, lines 223–225.
  - "// - Count the render duration as part of the longest task's duration" / "// - Sum the durations of the long tasks, reducing 50ms from each."
  - Backs: Chrome's blockingDuration.
- **s14.** Same file, lines 443–444.
  - "if (RuntimeEnabledFeatures::LongTaskFromLongAnimationFrameEnabled() && !task_longtask_reported_ && task_duration >= kLongTaskDuration) {"
  - Backs: Chrome 158 emits longtask entries from the LoAF monitor, 50 ms or more.
- **s15.** runtime_enabled_features.json5, Chromium, 2026, Rank 1.
  - https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/runtime_enabled_features.json5#4302
  - "// Use LongAnimationFrameMonitor to emit longtask entries" (name LongTaskFromLongAnimationFrame, status "stable")
  - Backs: the path is on in Chrome 158. The legacy path (core/frame/performance_monitor.cc line 319) uses strictly greater: `task_time > thresholds_[kLongTask]`.
- **s16.** performance_observer.h and .cc, Chromium, 2026, Rank 1.
  - https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/performance_observer.h#42
  - "static constexpr DOMHighResTimeStamp kDefaultDurationThreshold = 104;" and (.cc line 299) "duration_threshold_ = std::max(16.0, observer_init->durationThreshold());"
  - Backs: Chrome's thresholds.
- **s17.** Event Timing API, W3C Editor's Draft, 2026-11-13, Rank 1.
  - https://w3c.github.io/event-timing/#sec-should-add-performanceeventtiming
  - "If options is not present or if options’s durationThreshold is not present, let minDuration be 104. Otherwise, let minDuration be the maximum between 16 and options’s durationThreshold value."
  - Backs: the thresholds.
- **s18.** Same spec. #sec-performance-event-timing
  - "...and the startTime, rounded to the nearest 8ms."
  - Backs: 8 ms rounding.
- **s19.** Same spec. #sec-events-exposed
  - "If event’s isTrusted attribute value is set to false, return false."
  - Backs: trusted only.
- **s20.** Same spec, same anchor.
  - "Note: mousemove, pointermove, pointerrawupdate, touchmove, wheel, and drag are excluded because these are "continuous" events."
  - Backs: which events are exposed.
- **s21.** Interaction to Next Paint (INP), web.dev (Google), 2022, updated 2025-09-02, Rank 4.
  - https://web.dev/articles/inp
  - "To give a better measure of the actual responsiveness for pages with a high number of interactions, we ignore one highest interaction for every 50 interactions. The vast majority of page experiences don't have over 50 interactions, so the worst interaction is most often reported."
  - Backs: the INP definition. Thresholds 200/500 ms are already in JB-R7.
- **s22.** HTML Standard, timers, WHATWG, living, Rank 1 (tier A).
  - https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps
  - "If nestingLevel is greater than 5, and timeout is less than 4, then set timeout to 4."
  - Backs: the 4 ms heartbeat floor and the setTimeout-chunk overhead.
- **s23.** HTML Standard, event loops, WHATWG, living, Rank 1.
  - https://html.spec.whatwg.org/multipage/webappapis.html#update-the-rendering
  - "For each doc of docs, run the animation frame callbacks for doc, passing in the relative high resolution time given frameTimestamp and doc's relevant global object as the timestamp."
  - Backs: rAF runs inside the rendering step.
- **s24.** Same page. #rendering-opportunity
  - "A navigable has a rendering opportunity if the user agent is currently able to present the contents of the navigable to the user, accounting for hardware refresh rate constraints and user agent throttling for performance reasons, but considering content presentable even if it's outside the viewport."
  - Backs: frame pacing.
- **s25.** Same page. #event-loop-processing-model
  - "Set the event loop's currently running task back to null. Perform a microtask checkpoint."
  - Backs: microtasks run inside the task, so a microtask chain is one long task.
- **s26.** High Resolution Time, W3C Editor's Draft, 2026-11-06, Rank 1.
  - https://w3c.github.io/hr-time/#dfn-coarsen-time
  - "Let time resolution be 100 microseconds, or a higher implementation-defined value. If crossOriginIsolatedCapability is true, set time resolution to be 5 microseconds, or a higher implementation-defined value."
  - Backs: Chrome's 0.1 ms and 0.005 ms.
- **s27.** Prioritized Task Scheduling, WICG, 2025-05-30, Rank 1.
  - https://wicg.github.io/scheduling-apis/#dom-scheduler-yield
  - "The originating task’s priority (a TaskSignal or fixed priority) is also used to determine the continuation’s priority. If the originating task did not have a priority, then "user-visible" is used."
  - Backs: yield priority.
- **s28.** Same spec. #sec-task-priorities
  - "Continuations have a higher effective priority than tasks with the same TaskPriority."
  - Backs: why timers wait behind yield continuations.
- **s29.** web-vitals README, GoogleChrome, 2026 (v6.2.3), Rank 1 (project's own repo).
  - https://github.com/GoogleChrome/web-vitals#attribution-build
  - "To load the "attribution" build, change any `import` statements that reference `web-vitals` to `web-vitals/attribution`:"
  - Backs: field attribution.
- **s30.** Same README. #inpattribution
  - "If the browser supports the Long Animation Frame API, this array will include any `long-animation-frame` entries that intersect with the INP candidate interaction's `startTime` and the `processingEnd` time of the last event processed within that animation frame."
  - Backs: INP attribution uses LoAF (also inputDelay, processingDuration, presentationDelay, longestScript).
- **s31.** PerformanceLongTaskTiming, MDN, living, Rank 3.
  - https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming#browser_compatibility
  - "This feature is not Baseline because it does not work in some of the most widely-used browsers."
  - Backs: BCD (MDN's browser-compat-data) lists Chrome 58, Edge 79, and no Firefox or Safari.
- **s32.** PerformanceLongAnimationFrameTiming, MDN, Rank 3.
  - https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming#browser_compatibility
  - Same sentence as s31.
  - Backs: Chrome and Edge 123; no Firefox or Safari.
- **s33.** PerformanceEventTiming, MDN, Rank 3.
  - https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming#browser_compatibility
  - "Since December 2025, this feature works across the latest devices and browser versions."
  - Backs: Chrome 76, Firefox 89, Safari 26.2; interactionId in Firefox 144.
- **s34.** Scheduler.yield, MDN, Rank 3.
  - https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield#browser_compatibility
  - "This feature is not Baseline because it does not work in some of the most widely-used browsers."
  - Backs: Chrome and Edge 129, Firefox 142, no Safari.
- **s35.** PerformanceObserver.cpp, Mozilla, 2026, Rank 1.
  - https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceObserver.cpp#L135
  - "static constexpr nsLiteralString kValidTypeNames[5] = {" (mark, measure, navigation, paint, resource; line 129 adds event and first-input)
  - Backs: no longtask or LoAF in Firefox. Window.webidl lists PerformanceLongTaskTiming only as a use-counter "maybe missing" property.
- **s36.** StaticPrefList.yaml, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/modules/libpref/init/StaticPrefList.yaml#L3015
  - "- name: dom.enable_event_timing" (value true)
  - Backs: Event Timing is on.
- **s37.** PerformanceEventTiming.cpp, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/dom/performance/PerformanceEventTiming.cpp#L79
  - "if (!aEvent->IsTrusted()) {"
  - Backs: Firefox drops untrusted events.
- **s38.** WebDriver, W3C Browser Testing and Tools WG (Working Group) Editor's Draft, 2026-11-26, Rank 1.
  - https://w3c.github.io/webdriver/#dfn-perform-implementation-specific-action-dispatch-steps
  - "An activation trigger generated by WebDriver needs to be indistinguishable from those generated by a real user interacting with the browser. In particular, the dispatched events will have the isTrusted attribute set to true."
  - Backs: BiDi input is trusted (a Note in the spec).
- **s39.** WebDriver BiDi, W3C Editor's Draft, 2026-11-26, Rank 1.
  - https://w3c.github.io/webdriver-bidi/#command-input-performActions
  - "The input.performActions command performs a specified sequence of user input actions."
  - Backs: the Firefox runner.
- **s40.** CDP Input domain, ChromeDevTools, living, Rank 1.
  - https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchMouseEvent
  - "Dispatches a mouse event to the page."
  - Backs: the Chrome runner. **No primary source says CDP input has isTrusted true**; lab only (l9).
- **s41.** CDP Tracing domain, Rank 1.
  - https://chromedevtools.github.io/devtools-protocol/tot/Tracing/#method-start
  - "Start trace events collection."
  - Backs: trace recording (transferMode defaults to ReportEvents).
- **s42.** main_thread_scheduler_impl.h, Chromium, Rank 1.
  - https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.h#113
  - "// Duration after which rendering is considered starved, in which case the compositor task queues will have an increased priority until the next BeginMainFrame." (line 118: `kDefaultRenderingStarvationThreshold = base::Milliseconds(100);`)
  - Backs: the 100–105 ms frames during yield chunks.
- **s43.** frame_scheduler_impl.cc, Chromium, Rank 1.
  - …/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/frame_scheduler_impl.cc#1174
  - "return is_continuation ? TaskPriority::kNormalPriorityContinuation : TaskPriority::kNormalPriority;"
  - Backs: user-visible yield continuations. Ordinary queues fall through to `return TaskPriority::kNormalPriority;` (line 1232).
- **s44.** task_priority.h, Chromium, Rank 1.
  - …/158.0.8127.108/third_party/blink/renderer/platform/scheduler/common/task_priority.h#L20
  - "kNormalPriorityContinuation = 6," / "kNormalPriority = 7,"
  - Backs: continuations run before timers (a lower value is a higher priority; kHighestPriority = 1).
- **s45.** window_performance.cc, Chromium, Rank 1.
  - …/158.0.8127.108/third_party/blink/renderer/core/timing/window_performance.cc#1258
  - "// Round to 8ms." (lines 1258–1263); line 1308: "if (entry->duration() >= PerformanceObserver::kDefaultDurationThreshold) {"
  - Backs: Chrome compares the rounded duration.
- **s46.** PerformanceEventTiming.cpp, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/dom/performance/PerformanceEventTiming.cpp#L150
  - "return RawDuration().valueOr(0) >= aDuration;"
  - Backs: Firefox compares the unrounded duration.
- **s47.** PerformanceMainThread.h, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/dom/performance/PerformanceMainThread.h#L139
  - "static constexpr uint32_t kDefaultEventTimingDurationThreshold = 104;" / "static constexpr double kDefaultEventTimingMinDuration = 16.0;"
  - Backs: Firefox's thresholds.
- **s48.** StaticPrefList.yaml, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/modules/libpref/init/StaticPrefList.yaml#L18637
  - "# If privacy.reduceTimerPrecision is false, this pref controls whether or not" / "# to clamp all timers at a fixed 20 microsconds."
  - Backs: 20 µs with the runners' pref. Line 18729: `privacy.resistFingerprinting.reduceTimerPrecision.microseconds`, value 1000, gives the 1 ms default.
- **s49.** nsRFPService.cpp, Mozilla, Rank 1.
  - …/FIREFOX_161_0_RELEASE/toolkit/components/resistfingerprinting/nsRFPService.cpp#L894
  - "if (StaticPrefs::privacy_reduceTimerPrecision() && aRTPCallerType == RTPCallerType::CrossOriginIsolated) {" / "return UnconditionalAKAHighRes;"
  - Backs: Firefox with COI gets 20 µs.
- **s50.** runtime_enabled_features.json5, Chromium, Rank 1.
  - (as s15) #4282
  - "name: "LongAnimationFrameWorker"," (status "test")
  - Backs: no LoAF inside workers in Chrome 158.

## 3. Lab results (preliminary)

All runs:
- were run from `$LAB` under the lab lock (`browser/prelim-batch.sh` → `browser/lock-run.sh`, the same lock as tools/timed.sh);
- date 2026-12-03, 00:14–00:24 local;
- have `uptime` before and after in `browser/prelim/<name>.load`;
- have exact commands in `browser/prelim/batch1–4.list`.

FL = `--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows`. The browser-run.mjs command is `node tools/browser-run.mjs --browser=<b> --mode=headless [--browser-flags="$FL"] [--coi] --module browser/<script>`. Tables: `node browser/summarize.mjs browser/prelim` (saved as prelim/summary.txt).

**l1. Support matrix** (support.js; support-chrome-coi-1, support-edge-1/-coi-1, support-firefox-1/-coi-1, smoke-support-chrome; loads 4.58–6.98). The entry-type lists and API presence are in A7.
- Edge equals Chrome in supportedEntryTypes and features.
- Script-dispatched click and keydown: `handlerSaw` all `isTrusted:false`; `event` 0 and `first-input` 0 in all browsers.

**l2. `performance.now()` resolution, runner prefs** (same runs). Raw:
- Chrome: `"minStepMs": 0.1, … "zeroDeltaShare": 0.998`.
- Chrome COI: `"minStepMs": 0.005, … "zeroDeltaShare": 0.9595`.
- Edge: 0.1 / 0.005.
- Firefox (reduceTimerPrecision=false): `"minStepMs": 0.02`, with and without COI.

**l3. Calibration** (calib.js: 1 ms timer hb + rAF loop; calib-chrome-1..3, calib-edge-1..3, calib-firefox-1..3; loads 4.46–6.37). Ranges over 3 runs, Chrome; Edge was the same within a few ms except where noted.

| case | block ms | longtask | LoAF dur / blocking | rAF max gap | hb max gap |
|---|---|---|---|---|---|
| timer-20 | 20–20.1 | 0/3 | none | 24.8–37 | 20.3–20.5 |
| timer-50 | 50 | 1/3 (Edge 1/3) | 54.5–59.1 / 0–0.1 | 56.8–62.5 | 50.2–50.5 |
| timer-100 | 100 | 3/3, 100 | 100–113.5 / 49.9–50.1 | 101.3–113.5 | 100.1–100.5 |
| timer-250 | 250 | 3/3, 250 | 250.2–259 / 200 | 252.5–259.1 | 250.1–250.3 |
| raf-20 | 20–20.1 | 0/3 | none | 20.1–20.2 | 20.4–23.7 |
| raf-50 | 50 | 3/3 (Edge 2/3) | 64.6–66 / 0–0.2 | 50–50.2 | 51–52.5 |
| raf-100 | 100 | 3/3 | 111.4–115.3 / 50.1 | 100–100.1 | 100.4–102.3 |
| raf-250 | 250 | 3/3 | 262.1–264.3 / 200–200.1 | 250.1 | 250.8–254.4 |
| microtask-50 | 50–50.1 | 2/3 (Edge 2/3) | 54.6–59 / 0–0.1 | 58.1–60.2 | 50–50.3 |
| microtask-100 | 100 | 3/3 | 109.1–109.5 / 49.9–50.1, invoker TimerHandler:setTimeout | 109.4–113.1 | 100.1–100.3 |
| layout-20 | 20.9–22.8 | 0/3 | none | 31.5–32.9 | 25.7–28 |
| layout-50 | 50.4–51.8 | 3/3, 50–51 | 53.2–58.8 / 3.2–4.2, fsl 50.3–51.5 | 54.1–58.9 | 54.1–55 |
| layout-100 | 101.8–102.1 | 3/3, 103 | 110.2–119.5 / 55.5–55.7, fsl 101.5–101.8 | 112.7–119.8 | 106.4–106.5 |
| layout-250 | 250.1–253.1 | 3/3, 250–253 | 253.1–260.6 / 202.4–206, fsl 249.7–252.6 | 252.3–259.5 | 253.2–256.9 |

- Firefox (no longtask or LoAF): hb timer-100 100.64–101.9, timer-250 251.12–254.12, layout-100 102.78–104.96; rAF raf-100 100.12–100.36; idle hb p99 12.92–21.32 (Chrome 9.9–10.2).
- Raw (calib-chrome-1, timer-100): `"blockMs":100,"longtask":[{"dur":100,"name":"self","attr":"unknown/window"}],"loaf":[{"dur":100,"blocking":49.9,…"scripts":[{"invokerType":"user-callback","invoker":"TimerHandler:setTimeout","src":"/lab/browser/calib-core.mjs","fn":"","pos":4526,"dur":100,…}]}],"rafMaxGap":101.3,"timerHbMaxGap":100.1`
- Raw (layout-100): `"blockMs":101.8,"layouts":21,"longtask":[{"dur":103,…}],"loaf":[{"dur":110.2,"blocking":55.5,…"forcedStyleAndLayout":101.5`

**l4. Observers only** (calib-quiet.js: no heartbeat, no rAF loop; calib-quiet-chrome-1, load 12.32→10.74; calib-quiet-edge-1, load 4.73→6.43).
- Raw (Chrome timer-100): `"loaf":[{"dur":100.2,"blocking":50.3,"startToBlock":0.1,"renderStart":0,…`, i.e. a LoAF with no render step.
- The scheduler.yield chunk case gave no LoAF here: no frame was pending.
- Edge timer-50 gave neither a longtask nor a LoAF.

**l5. MessageChannel heartbeat** (calib-mc.js; calib-mc-chrome-1, -edge-1, -firefox-1; loads 4.15→12.32).
- mc floor p50 0, p99 0.1 (Chrome, Edge) / 0.02 (Firefox); mc max gap = block + 0–3 ms.
- Raw (Firefox): `"rafFrames":165,"rafGapP50":66.82,…"mcTicks":4766225`. Chrome: `"rafFrames":593,"rafGapP50":16.7,…"mcTicks":3868701`.

**l6. The fix** (cases `chunked-scheduler.yield-250` and `chunked-setTimeout0-250` inside l3/l5 runs).
- Chrome yield: LoAFs 55–105 / blocking 0 with `Scheduler.yield.then` scripts of 5 ms; rAF 105.3; hb 250.3–250.8; mc (l5) 250.3.
- Firefox yield: rAF 50.02–50.1; hb 253.88–262.42.
- setTimeout(0) chunks: wall 457.8–459.6 (Chrome), 457.2–458.3 (Edge), 444.78–448.28 (Firefox); hb 9.12–10.56; rAF 19.08–21.

**l7. Default headless Chrome** (no FL; calib-chrome-default-1; load 10.74→8.66): rAF p50 16.7, 598 frames; detector values as in l3 (timer-100 lt 100, LoAF 104.8/50, hb 100.5).

**l8. Worker** (worker-main.js + spin-worker.mjs; worker-chrome-1..3, worker-edge-1..3, worker-firefox-1..5, smoke-worker-chrome; loads 2.78–8.75; runs 1–2 used the version without the timeline fields).
- Raw (worker-chrome-3), worker phase: `"workerBlocksMs": [250.2, 250, 250], "mainRafMaxGap": 17.6, "mainLongtasks": [], "mainLoafs": []`; main hb `{"gapP50": 4.5, "gapP99": 5.4, "gapMax": 5.4}`; worker hb `{"gapP50": 5, "gapMax": 250.2}`.
- Raw (worker-chrome-3), control: `"mainRafMaxGap": 264.5, "mainLongtasks": [250, 250, 250], "mainLoafs": [254.6, 254.7, 263.3]`, hb max 250.4.
- Firefox main hb max per run: 23.02, 28.2, 5.72, 30.06 (@382.3 ms), 26.9 (@1492.84 ms). The worker's first block started near 405 ms, and its last block ended near 1355 ms (blocks 250 ms, 100 ms apart).

**l9. Trusted input** (input-run.mjs; commands `node browser/input-run.mjs --browser=chrome|edge [--browser-flags="$FL"] --sizes=0,20,50,100,250 --reps=2` and `--browser=firefox …`; input-chrome-1/-2, input-edge-1, input-firefox-1/-2, smoke-input-*; loads 2.78–12.28).
- Raw (input-chrome-2): `{"name": "click", … "dur": 104, "interactionId": 5319, "inputDelay": 0.1, "processing": 100, "presentation": 3.9, "target": "b"}` and `{"name": "click", … "dur": 48, … "processing": 50, "presentation": -2.2 …}`.
- Default-threshold observer: Chrome `{"kind":"event-entries-default-threshold","count":26,"minDur":104,…}`; Firefox `{… "count":8,"minDur":152, …}`.
- `{"kind":"interactions","interactionCount":12,"interactionsSeen":11,"inpEstimate":256}` (Chrome); Firefox `… "interactionsSeen":10,"inpEstimate":248`.
- 0 ms clicks: entry of 16 or 32 ms, or none (below 16), in Chrome and Edge; none in Firefox.
- Firefox first-input `"dur":0`.
- Script clicks: `"isTrusted":false` and no event entry, in all three browsers. Chrome and Edge LoAF 200.5–201 / 150.3–150.8 with two `BUTTON#b.onclick` scripts.
- Each input-caused LoAF had firstUIEventTimestamp set (e.g. `ui@1977.7`); the load-time LoAF had 0.

**l10. Trace and CPU profile** (`node browser/input-run.mjs --browser=chrome --browser-flags="$FL" --sizes=100 --reps=1 --trace --profile`; input-chrome-trace-1, load 6.39→5.96; also smoke-input-chrome).
- Raw: `"longEventsOnRendererMain":[{"name":"RunTask",…"durMs":121.73},…{"name":"EventDispatch",…"durMs":120.67,"data":{"type":"click"}},{"name":"FunctionCall",…"durMs":120.65,"data":{"functionName":"","url":"/lab/browser/input-page.mjs","lineNumber":15}}]`
- Raw: `"top":[{"fn":"(idle) :0","selfMs":301.84},{"fn":"slowClickWork /lab/browser/input-page.mjs:12","selfMs":97.37},{"fn":"now :0","selfMs":21.56},…`
- The trace's ProfileChunk nodes include `slowClickWork` and `busyWait`. Traces are in browser/big/.

**l11. Firefox default timer precision** (`node browser/input-run.mjs --browser=firefox --ff-default-prefs [--coi] --script=browser/support.js`; load 5.96→5.67).
- Raw: `"spanMs": 32, … "distinctValues": 33, "minStepMs": 1` (no COI).
- Raw: `"minStepMs": 0.02` (COI).

## 4. Mechanism notes

1. **The page's main thread runs one task at a time.** After each task, the microtask checkpoint runs inside that same task (s25). So a chain of 10 promise reactions started from a timer is one 100 ms long task, and LoAF names the timer as invoker (l3).
2. **Rendering is a separate step that runs at a rendering opportunity** (~16.7 ms in headless at 60 Hz). rAF callbacks run inside it (s23, s24). A rAF-callback block therefore shows in LoAF as render time (renderStart 14.2 ms into the frame, render 100 ms), and blocking still comes out at 50.1 (l3).
3. **The longtask observer (Chrome 158) is fed by the LoAF monitor**, for any task of 50 ms or more (s14, s15). Its attribution only names the frame (s3).
4. **The LoAF monitor accumulates tasks until the next render.** Frame duration ≥ 50 ms gives an entry. blocking = Σ(task − 50) with render added to the longest task (s6, s13). Scripts of 5 ms or more get timing info with source position (s7, s12).
   - Forced style and layout inside a script is summed into fsl (s9).
   - With no render pending, a long task becomes a LoAF on its own (s5, s11, l4).
5. **Event Timing** times a trusted event from its timeStamp to the next paint after dispatch. The duration is rounded to 8 ms and filtered by threshold (16 min, 104 default) (s17–s19).
   - Chromium filters on the rounded value (s45); Firefox filters on the raw value (s46). So a 100 ms handler (raw ≈103.5, rounded 104) misses Firefox's default observer (l9).
6. **The timer heartbeat** cannot tick faster than 4 ms after 5 nested timers (s22), and it measures "how late a normal-priority timer task ran", not "how long a task ran". Under `scheduler.yield()` chunks, continuations (priority 6) beat timers (priority 7) (s27, s28, s43, s44), so the heartbeat reports 250 ms although no task exceeded 5.5 ms. Rendering is promoted only after 100 ms without a frame (s42), which gives the 100–105 ms LoAFs and rAF gaps (l6).
7. **A dedicated worker has its own event loop and thread.** Its busy loop shows in its own heartbeat (250 ms gaps) and nowhere on the main thread (l8). LoAF and longtask are not exposed in Chrome 158 workers (s50, l8 worker entry types).
8. **Timer resolution** comes from coarsening: 100 µs, or 5 µs with COI (s26), as measured in Chrome and Edge (l2). Firefox uses 1 ms by default and 20 µs with COI or with its pref off (s48, s49, l11).

## 5. Edge cases and misconceptions

- **"A 50 ms block is a long task":** only sometimes. A block the page timed at 50.0 ms got a longtask entry in 1 of 3 (timer), 3 of 3 (rAF) and 2 of 3 (microtask) Chrome runs (l3). Chromium compares the real duration against `>= 50 ms` (s14). The page's 0.1 ms-coarsened clock can stop the busy loop just under 50 ms. That cause is an inference. Calibrate with 100 ms.
- **"longtask tells me which script":** no. It is "self" / "unknown" / "window" (s3, l3). Use LoAF `scripts[]` (s7) or a trace (l10).
- **Spec wording conflicts:**
  - Long Tasks says "exceeds 50ms" (s1), but its algorithm and Chrome use 50 ms or more (s2, s14). The legacy Chromium path uses strictly greater (s15 note).
  - LoAF script threshold: the spec says > 5 ms (s7), Chromium says ≥ 5 ms (s12).
  - Event Timing default threshold: Chrome filters the rounded duration, as the spec's attribute does (s45, s18), while Firefox filters the raw one (s46). Observed in l9 (1 run each). An implementation difference, not a source conflict.
- **"Test responsiveness with `el.click()`":** script-dispatched events are not trusted, give no Event Timing entries and do not count toward `interactionCount`. LoAF still sees their handlers (s19, s37, l9).
- **8 ms rounding:** derived phases can be negative (presentation −2.2 ms) (s18, l9).
- **MessageChannel heartbeat:** it has no clamp, but it is a 100% busy loop. In Firefox it starved rendering (rAF p50 66.8 ms) (l5). Do not leave it on in production.
- **Heartbeat as a blocking meter under `scheduler.yield()`:** it over-reports (250 ms gap, no long task) because of priorities (l6, s42–s44). Similarly, a LoAF with blocking 0 and duration 105 ms means "a frame was late", not "a task was long".
- **`setTimeout(0)` chunking:** keeps every gap ≤ 10.6 ms but costs about 1.8× wall time (4 ms clamp) (l6, s22).
- **Firefox timing with default prefs:** 1 ms resolution, so busyWait and heartbeat values are whole ms (l11). The lab's Firefox numbers use 20 µs (l2).
- **"Headless has no frames":** wrong for these builds. 60 Hz rAF and LoAF with render in Chrome, Edge and Firefox headless (l3, l7). Tier effects of headless benchmarking are a separate issue: JE-M13.
- **Firefox main thread** showed 20–30 ms gaps unrelated to the worker in 4 of 5 runs, and a higher idle p99 (l3, l8). Cause not examined.
- **CPU profile top function** is `slowClickWork`, not `busyWait`, which it calls. busyWait being inlined is an inference (l10).
- **Workers:** no LoAF or longtask inside a worker in Chrome 158 (s50, l8). Measure a worker with an in-worker heartbeat.

## 6. Unverified or open

- **WebKit** (Playwright 2311, windowed only): support matrix, calibration, MessageChannel variant, worker. Prepared under `# WINDOWED`, not run. Safari's Event Timing (Safari 26.2 per s33) is not run either.
- **Windowed Chrome** (focused tab) and **visible Firefox**: calibration and trusted input prepared, not run. Real displays may be 120 Hz, against 60 Hz headless.
- **web-vitals attribution build:** cited from the README only. Running it needs the npm package, and downloads are not allowed.
- **DevTools Performance panel and Firefox Profiler GUIs:** not checked. The trace JSON in browser/big/ is ready to load.
- **Not examined:**
  - why Firefox lets a frame in every ~50 ms during yield chunks (no Firefox scheduler source read);
  - the cause of Firefox's 20–30 ms main-thread gaps;
  - why Chrome longtask durations are whole ms (no source read);
  - busyWait inlining.
- **Trusted CDP input:** lab-verified only; no primary source.
- **Not run:** Windows, x64, Linux desktop browsers, phones.

## 7. Proposed outline for the browser part of deep dive A

- **## 1. Mental model**
  - ### One lane, three kinds of work: a task, its microtasks, and the rendering step (s25, s23, s24, l3 microtask row)
  - ### Four questions, four detectors: "Was a task long?" longtask; "Was a frame late and who held it?" LoAF; "How long did the user wait?" Event Timing / INP; "How late did my own callback run?" heartbeat, rAF gap (s1, s4, s17, s21)
- **## 2. Concept architecture**
  - ### Where each detector sits in the event loop: a diagram, task → microtask checkpoint → update the rendering (rAF, style/layout, paint); the longtask and LoAF monitors; Event Timing end at next paint (s12, s14, s17, s23, s25)
  - ### Support matrix: Chrome, Edge, Firefox headless (WebKit after the windowed pass) (l1, s31–s35, s50)
- **## 3. How it works**
  - ### Long tasks: threshold and attribution (s1–s3, s14, s15, l3)
  - ### LoAF: frame duration, blockingDuration, scripts[], forced layout, frames without render (s4–s9, s11–s13, l3, l4)
  - ### Event Timing and INP: trusted input, thresholds, 8 ms rounding, Chrome vs Firefox filtering (s16–s21, s37, s45–s47, l9)
  - ### Heartbeats and rAF gaps: the 4 ms clamp, MessageChannel, frame pacing (s22–s24, l3, l5)
  - ### Clock resolution and cross-origin isolation (s26, s48, s49, l2, l11)
  - ### Why scheduler.yield chunks still look blocked to a timer heartbeat (s27, s28, s42–s44, l6); link JB-R7 for the advice
  - ### Workers: a separate loop; no LoAF there in Chrome 158 (s50, l8)
- **## 4. Worked examples**
  - ### The calibration table: 20/50/100/250 ms in four placements (l3)
  - ### One click from input to INP, trusted vs script-dispatched (l9)
  - ### Finding the function: LoAF sourceCharPosition → CDP trace → CPU profile (l3, l10); web-vitals attribution for the field (s29, s30)
  - ### The fix measured: yield vs setTimeout chunks (l6); link JB-R7
  - ### A busy worker next to an idle main thread (l8)
- **## 5. Reference & invariants**
  - ### Detector table: threshold, resolution or rounding, what it misses, browsers (s1, s4, s7, s17, s18, s26, s48)
  - ### Minimal code: observers + heartbeat (from calib-core.mjs), and an Event Timing observer with durationThreshold 16 (link JB-R9 for the advice)
- **## 6. Trade-offs, pitfalls & misconceptions**
  - The items of §5 above, Rank 1–6 allowed. The spec-wording conflicts go here with their ranks. Link JE-M13 for headless benchmarking.

**Analogies and artifacts for writers:**
- **Long task:** a cashier who spends over 50 ms on one customer while the queue waits. Artifact: `{"dur":100,"name":"self","attr":"unknown/window"}`.
- **LoAF:** a delayed train, with a report listing which passengers held the doors. Artifact: scripts `invoker "TimerHandler:setTimeout", pos 4526, dur 100`.
- **blockingDuration:** the part of the delay past a 50 ms grace period. Artifact: 100 ms block → 49.9–50.1; 250 → 200.
- **Timer heartbeat:** a metronome that should tick every 4 ms in a page; a 100 ms silence means the lane was busy. Artifact: `timerHbMaxGap 100.1`.
- **MessageChannel heartbeat:** a metronome that never rests, so it becomes the busy worker itself. Artifact: 4,766,225 ticks; Firefox rAF p50 66.82 ms.
- **rAF gap:** missing film frames. Artifact: a 20 ms block → 24.8–37 ms between frames.
- **Event Timing:** a stopwatch from the click to the next picture. Artifact: click 100 ms → `dur 104 (delay 0.1, processing 100, presentation 3.9)`.
- **Trusted input:** a real key press versus a puppet; only the real one counts. Artifact: `script-click-100 → event entry NONE`.
- **Clock resolution:** a ruler with 0.1 mm ticks versus 0.005 mm. Artifact: `minStepMs 0.1` vs `0.005`; Firefox default `1`.
- **scheduler.yield:** a supermarket letting express customers go first, while the timer queue still waits. Artifact: hb 250.3 ms with no long task; LoAF 105/0.
- **Worker:** a second cook in another kitchen. Artifact: worker hb 250.2 ms while main hb max 5.4 ms.
