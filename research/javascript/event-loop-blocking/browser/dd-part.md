## 1. Mental model

### Browsers: the same waiter, who must also repaint the room

A page's JavaScript runs on one thread, the renderer's main thread. That thread also runs every event handler, every
`requestAnimationFrame` (rAF) callback, and the browser's own style, layout and paint work. The HTML event loop works in three steps:

1. It runs one task (a timer callback, an event handler, a message).
2. It runs every microtask that task queued (the microtask checkpoint), still inside the same task ✅[^br-html-loop].
3. When the browser has a *rendering opportunity*, about every 16.7 ms on a 60 Hz display, it runs "update the rendering". That
   step runs the rAF callbacks, then style, layout and paint ✅[^br-html-loop].

Picture the waiter of the server part again. Between tables he must also repaint the dining room 60 times a second. While one
table holds him, nobody is served and the room is not repainted.

Artifact: in headless Chrome 158 (Phase 2, 3 runs, one-minute load 1.69 to 3.23), a 100 ms block in a timer callback made a
rAF loop skip frames. The longest gap between two frame callbacks was 100.2 to 114.7 ms instead of 16.7 ms ✅[^br-lab].

### Browsers: four questions, four detectors

| Question | Detector | What it reports | Where it worked here (Phase 2) |
|---|---|---|---|
| Was one task long? | Long Tasks API (`longtask` entries) | a task, with its microtasks, of 50 ms or more; it names the frame, not the script | Chrome 158, Edge 158 |
| Was a frame late, and which script held it? | Long Animation Frames API (LoAF, `long-animation-frame` entries) | a frame (or a task that needs no frame) of 50 ms or more; its blocking part; every script of 5 ms or more, with file and character position | Chrome 158, Edge 158 |
| How long did a person wait after an input? | Event Timing (`event` entries), from which INP (Interaction to Next Paint) is derived | from a *trusted* input event to the next paint, in steps of 8 ms | Chrome, Edge, Firefox 161.0.1, listed in WebKit |
| How late does my own callback run? | a heartbeat (a self-re-arming timer or `MessageChannel`), the gaps of a rAF loop | the gap between two callbacks | every browser |

Analogies:
- **`longtask`** is a till receipt that says "this customer took 100 ms" but not what he bought.
- **LoAF** is a delayed-train report: the train left 100 ms late, and passenger "TimerHandler:setTimeout, file
  `calib-core.mjs`, character 4526" held the doors.
- **Event Timing** is a stopwatch from the press of a button to the next picture on screen.
- **A heartbeat** is a metronome that ought to tick every 4 ms in a page (the timer clamp, §3). A 100 ms silence means the
  thread was held.

These detectors measure the main thread of a page. The advice on what to do about a long task (yield, keep tasks under 50 ms)
is in `JB-R7`, and judging an interaction by input-to-paint time is `JB-R9`, both in
[browser-rendering-and-interaction.md](../../javascript/best-practices/browser-rendering-and-interaction.md).

## 2. Concept architecture

### Browsers: where each detector sits in the event loop

```
 task (timer, event handler, message) ──► microtask checkpoint      longtask: one task + its microtasks ≥ 50 ms
 task ──► microtasks                                                 LoAF: every task since the last frame + the
 ...                                                                       rendering step ≥ 50 ms; scripts ≥ 5 ms listed
 update the rendering: rAF callbacks ─► style ─► layout ─► paint     (a rAF callback counts as rendering time)
        │                                                     │
        └── rAF-gap meter: time between two frame callbacks   └──► presented on screen:
                                                                    Event Timing ends here (Chrome: the display
                                                                    compositor's presentation timestamp)
 heartbeat: a timer task re-armed every 1 ms (clamped to 4 ms): how late a normal-priority task gets to run
```

Sources: the loop ✅[^br-html-loop]; the long-task line in Chrome 158 ✅[^br-cr-loaf-monitor]; LoAF ✅[^br-loaf-spec];
Event Timing's end in Chrome ✅[^br-cr-winperf]; the 4 ms clamp ✅[^br-html-timers].

### Browsers: support matrix

Headless Chrome, Edge and Firefox, plus WebKit in a visible window (WebKit runs only windowed here). Phase 2, one run per cell,
one-minute load 1.70 to 5.87.

| | Chrome 158.0.8127.108 | Edge 158.0.4370.45 | Firefox 161.0.1 | WebKit (Playwright build 2311, WebKit 625.1.21) |
|---|---|---|---|---|
| `longtask` listed / entries arrive | yes / yes | yes / yes | no | no |
| `long-animation-frame` listed / entries arrive | yes / yes | yes / yes | no | no |
| `event`, `first-input` listed | yes | yes | yes | yes |
| `scheduler.postTask`, `scheduler.yield` | yes | yes | yes | no |
| `navigator.scheduling.isInputPending` | yes (outdated advice: `JB-R8`) | yes | no | no |
| `performance.memory` | yes | yes | no | no |
| `performance.measureUserAgentSpecificMemory` | only with cross-origin isolation | only with cross-origin isolation | no | no |
| `performance.now()` step, without / with cross-origin isolation | 0.1 / 0.005 ms | 0.1 / 0.005 ms | 1 / 0.02 ms (default prefs) | 1 ms / not run |
| Entry types inside a dedicated Worker | mark, measure, resource | mark, measure, resource | event, first-input, largest-contentful-paint, mark, measure, navigation, paint, resource (listed; not exercised) | mark, measure, navigation, resource |

All rows are from the lab ✅[^br-lab]. Firefox's missing types match its source: the list of valid type names has no
`longtask` and no `long-animation-frame` ✅[^br-ff-perfobs]. The source read is tag FIREFOX_161_0_RELEASE; the lab ran 161.0.1.

Published support agrees: LoAF since Chrome 123 ✅[^br-loaf-chrome]; neither LoAF nor Long Tasks in Firefox or Safari; Event
Timing in Chrome 76, Firefox 89 and Safari 26.2; `scheduler.yield` in Chrome and Edge 129 and Firefox 142, not Safari
✅[^br-mdn-longtask] ✅[^br-mdn-loaf] ✅[^br-mdn-event] ✅[^br-mdn-yield].

## 3. How it works

### Browsers: long tasks, the 50 ms line and frame-only attribution

- **Definition.** The Long Tasks specification defines a long task as an occurrence "whose duration exceeds 50ms" ✅[^br-longtasks].
- **Threshold in the algorithm.** The reporting algorithm aborts only when the duration "is less than the long tasks
  threshold of 50 ms", so 50 ms itself is reported ✅[^br-longtasks].
- **Chrome 158.** Long tasks come from the LoAF monitor, behind the stable flag `LongTaskFromLongAnimationFrame` ✅[^br-cr-features].
  The test is `task_duration >= kLongTaskDuration`, with `kLongTaskDuration = base::Milliseconds(50)` ✅[^br-cr-loaf-monitor].
- **Attribution.** The specification's algorithm sets the attribution name to "unknown" ✅[^br-longtasks], so an entry says
  which frame was busy, never which script.
- **Measured** (Chrome, 3 of 3 runs) ✅[^br-lab]: `{"dur":100,"name":"self","attr":"unknown/window"}`.

### Browsers: LoAF frame duration, blocking duration and script attribution

- **Definition.** A long animation frame is a frame, or a task after which no rendering is needed, "whose duration exceeds
  50ms" ✅[^br-loaf-spec].
- **Threshold in code.** The algorithm and Chrome 158 use 50 ms or more:
  `if (current_frame_timing_info_->Duration() >= kLongAnimationFrameDuration)` ✅[^br-cr-loaf-monitor].
- **`blockingDuration`.** The rendering time is added to the longest task. Then 50 ms is subtracted from every task longer
  than 50 ms, and the remainders are summed ✅[^br-loaf-spec] ✅[^br-cr-loaf-monitor].
  - One 100 ms task therefore gives about 50.
  - A frame of many 5 ms tasks gives 0, however long the frame was.
- **`scripts[]`.** Each script entry point of 5 ms or more is listed ✅[^br-cr-loaf-monitor]. The specification says
  "greater than 5 milliseconds" ✅[^br-loaf-spec]. Each entry carries:
  - `invoker`: for example `TimerHandler:setTimeout`, `FrameRequestCallback`, `BUTTON#b.onclick`, `Scheduler.yield.then`;
  - `invokerType`: one of six values: classic-script, module-script, event-listener, user-callback, resolve-promise,
    reject-promise ✅[^br-loaf-spec];
  - `sourceURL`, `sourceFunctionName` and `sourceCharPosition`;
  - `forcedStyleAndLayoutDuration`: the forced style and layout time inside the script ✅[^br-loaf-spec].
- **No frame needed.** A long task after which no frame is needed still produces a LoAF, with `renderStart` 0 ✅[^br-loaf-spec].
  Chrome's documentation says these frames are included "to allow measuring of potentially blocking work" ✅[^br-loaf-chrome].

Measured in headless Chrome (3 runs, load 1.69 to 3.23) ✅[^br-lab]:

| Block (busy loop) | LoAF `duration` | `blockingDuration` | Script attribution |
|---|---|---|---|
| 100 ms in a timer callback | 100.1 to 113.5 ms | 50 ms | `TimerHandler:setTimeout`, `calib-core.mjs`, character 4526 |
| 250 ms in a timer callback | 254.6 to 255.7 ms | 200 to 200.9 ms | same |
| 100 ms in a rAF callback | 113.4 to 116.2 ms | 50.1 to 50.3 ms | `FrameRequestCallback`, character 4678; counted as rendering time (`renderStart` 16.1 ms into the frame, rendering 100.1 ms) |
| 100 ms as ten promise reactions started by one timer | 104.6 to 109.3 ms | 50 to 50.1 ms | `TimerHandler:setTimeout`: the microtasks belong to the timer's task |
| about 101 ms of forced style and layout (write a width, read `offsetHeight`, 19 to 22 times) | 105 to 114.5 ms | 54.8 to 55.5 ms | `forcedStyleAndLayoutDuration` 101 to 101.3 ms of a 101.2 to 101.7 ms block |

`sourceCharPosition` pointed at the first character of the anonymous arrow function that blocked, and `sourceFunctionName` was
empty for arrow functions ✅[^br-lab]. With no rAF loop and no heartbeat running, the 100 ms timer block gave
`"dur":100.2,"blocking":50.2,…"renderStart":0` in Chrome and Edge (1 run each, load 2.19 to 2.83) ✅[^br-lab].

### Browsers: Event Timing and INP, trusted input, thresholds and 8 ms steps

- **Trusted input only.** An event is exposed only when it is trusted: "If event’s isTrusted attribute value is set to
  false, return false." ✅[^br-event-timing]. Firefox has the same check (`if (!aEvent->IsTrusted())`) ✅[^br-ff-eventtiming].
- **Thresholds.** An observer's `durationThreshold` is clamped to at least 16 ms, and without one the threshold is
  104 ms ✅[^br-event-timing]:
  - Chrome: `kDefaultDurationThreshold = 104` and `std::max(16.0, …)` ✅[^br-cr-perfobs];
  - Firefox: `kDefaultEventTimingDurationThreshold = 104` and `kDefaultEventTimingMinDuration = 16.0` ✅[^br-ff-perfmain].
- **8 ms steps.** The duration runs from the event's timestamp to the next paint after the event, "rounded to the nearest
  8ms" ✅[^br-event-timing].
- **Rounded or raw comparison.**
  - Chrome rounds first (`// Round to 8ms.`), then compares the rounded value with 104 ✅[^br-cr-winperf].
  - Firefox compares the raw value: `return RawDuration().valueOr(0) >= aDuration;` ✅[^br-ff-eventtiming].
  - So a 100 ms handler, whose rounded duration is 104 ms, reached Chrome's default observer but not Firefox's (§4).
- **End point in Chrome.** Chrome takes the end time from the display compositor's presentation feedback:
  `timing->presentation_time = presentation_details.presentation_feedback.timestamp;` ✅[^br-cr-winperf]. That is why a
  visible window adds more than headless does (§4).
- **INP.** INP is the slowest interaction of the page, except that "we ignore one highest interaction for every 50
  interactions" ✅[^br-inp]. The 200 ms "good" line is in `JB-R7`.

### Browsers: heartbeats and rAF gaps in a page

- **The 4 ms clamp.** A timer heartbeat in a page cannot tick every 1 ms. After five nested timers, "If nestingLevel is
  greater than 5, and timeout is less than 4, then set timeout to 4." ✅[^br-html-timers]
  - Measured idle floor (p50 gap) ✅[^br-lab]:
    - Chrome and Edge headless and Chrome in a focused window: 4.5 to 4.6 ms;
    - Firefox: 4.06 ms, headless (3 of 3 runs) and in a visible window (1 run);
    - WebKit (visible window): 8 ms.
  - Over a whole calibration run, the p99 gap was 9.9 to 10.2 ms in Chrome and Edge and 9.1 to 14.8 ms in Firefox
    headless. So a page heartbeat separates blocks of about 20 ms and more from its own noise; 20 ms blocks in a timer, rAF or
    microtask placement read 20.0 to 24.0 ms in Chrome, Edge and Firefox and 20 to 26 ms in WebKit (§4). The server floors are in the Node.js part.
- **MessageChannel heartbeat.** It re-posts a message to itself and has no clamp. Its floor was 0 ms (p99 0.1 ms) in Chrome
  and Edge ✅[^br-lab]. But it is a busy loop, not a probe that sleeps:
  - 3,908,842 (Chrome) and 3,675,134 (Edge) messages in one ~11 s run;
  - 181,317 in WebKit;
  - 6,017,106 in Firefox (1 run, load 2.50 to 2.54), where it also slowed rendering to a rAF p50 gap of 66.72 ms
    (181 frames instead of 585 to 589).
- **rAF loop.** Its callbacks come once per frame: p50 gap 16.7 ms in headless Chrome, Edge and Firefox, 17 ms in WebKit
  (1 ms clock) ✅[^br-lab]. A block shows as one long gap of the block plus up to one frame, because the frame that was due
  waits for the block.

### Browsers: clock resolution and cross-origin isolation

- **Specification.** High Resolution Time coarsens every timestamp: "Let time resolution be 100 microseconds, or a higher
  implementation-defined value. If crossOriginIsolatedCapability is true, set time resolution to be 5 microseconds, or a higher
  implementation-defined value." ✅[^br-hrtime]
- **Chrome and Edge** follow it exactly: steps of 0.1 ms, and 0.005 ms with cross-origin isolation (the
  `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers) ✅[^br-lab].
- **Firefox with default prefs** uses a 1 ms step without isolation and 0.02 ms with it ✅[^br-lab].
  - In its source, isolated pages get the unconditional 20 µs clamp: `aRTPCallerType == RTPCallerType::CrossOriginIsolated`
    → `UnconditionalAKAHighRes` ✅[^br-ff-rfp].
  - The default precision pref `privacy.resistFingerprinting.reduceTimerPrecision.microseconds` is 1000 ✅[^br-ff-prefs].
  - The lab's own Firefox runs turn `privacy.reduceTimerPrecision` off, which gives a fixed 20 µs ("clamp all timers at a
    fixed 20 microsconds" [sic]) ✅[^br-ff-prefs].
- **WebKit** gave 1 ms steps without isolation (with isolation: not run) ✅[^br-lab].
- **Consequence.** In default Firefox and in WebKit, a page measures a block only to the nearest millisecond.

### Chrome: why `scheduler.yield()` chunks still look blocked to a timer heartbeat

`scheduler.yield()` ends the current task and continues in a new one. The continuation keeps the priority of the task that
yielded ("user-visible" by default) ✅[^br-sched-api], and "Continuations have a higher effective priority than tasks with
the same TaskPriority." ✅[^br-sched-api]

In Chrome 158:
- A user-visible continuation runs at `kNormalPriorityContinuation` ✅[^br-cr-framesched].
- An ordinary task queue, timers included, falls through to `kNormalPriority` ✅[^br-cr-framesched].
- The numbers are `kNormalPriorityContinuation = 6` and `kNormalPriority = 7`; a lower number runs first ✅[^br-cr-taskprio].
- Rendering is raised only after `kDefaultRenderingStarvationThreshold = base::Milliseconds(100)` without a frame
  ✅[^br-cr-mtsched].

Measured result, 250 ms of work in 5 ms chunks with `scheduler.yield()` between them (3 runs, Chrome, load 1.69 to 3.23) ✅[^br-lab]:
- no long task;
- LoAF frames of 60.1 to 105.1 ms with `blockingDuration` 0;
- a rAF gap of 105.2 to 105.6 ms;
- a timer heartbeat gap of 251.4 to 252.5 ms: the timers waited behind every chunk.

Input is not held back that way: Chrome's input queue runs at `kHighestPriority` (value 1) ✅[^br-cr-framesched]
✅[^br-cr-taskprio]. The rules for yielding are in `JB-R7`.

### Browsers: a Worker is a second loop on a second thread

A dedicated Worker runs its own event loop on its own thread. Its busy loop shows in its own heartbeat and not on the page's
main thread (§4) ✅[^br-lab]. In Chrome 158 a worker cannot observe LoAF: the `LongAnimationFrameWorker` flag has status
"test" ✅[^br-cr-features], and a worker listed only mark, measure and resource ✅[^br-lab]. To see blocking inside a worker,
run a heartbeat inside it.

## 4. Worked examples

### Browsers: calibrating four detectors against known blocks

Every block is a busy loop of known length (`busyWait(ms)` of `lib/probe.mjs`), placed four ways. Each cell gives the range
over 3 runs ✅[^br-lab]:
- headless Chrome: load 1.69 to 3.23;
- headless Edge: load 2.18 to 2.77;
- Chrome with the test tab in front in a focused window: load 2.02 to 2.89;
- WebKit in a visible window: load 1.97 to 2.50;
- headless Firefox 161.0.1: load 2.59 to 3.87.

| Block | `longtask` (Chrome / Edge / Chrome window) | LoAF `blockingDuration` (Chrome) | rAF max gap (Chrome / WebKit) | Timer heartbeat max gap (Chrome / Firefox / WebKit) |
|---|---|---|---|---|
| 20 ms, timer callback | none / none / none | no entry | 24.6–27.5 / 35–37 | 20.5–20.7 / 20.02–22.64 / 20–21 |
| 50 ms, timer callback | 1 of 3 / 1 of 3 / 1 of 3 runs | 0–0.1 (an entry in 3 of 3) | 57.7–62.8 / 51–54 | 50.1–50.7 / 52.92–54.12 / 50–54 |
| 100 ms, timer callback | 3 of 3, 100 ms, in all three | 50 | 100.2–114.7 / 101–104 | 100.1–100.3 / 102.54–103.2 / 102–103 |
| 250 ms, timer callback | 3 of 3, 250 ms | 200–200.9 | 255.8–258.1 / 251–254 | 250.1–251 / 251.02–253.46 / 252–253 |
| 50 ms, rAF callback | 2 of 3 / 3 of 3 / 3 of 3 | 0–0.2 | 50.1–50.2 / 50 | 50.3–52.8 / 51.26–53.86 / 55–56 |
| 100 ms, rAF callback | 3 of 3 | 50.1–50.3 | 100.1–100.2 / 100 | 100.3–104.2 / 102.1–104.04 / 100 |
| 50 ms, microtask chain | 2 of 3 / 2 of 3 / 1 of 3 | 0–0.1 | 57–60.6 / 55–56 | 50.1–50.3 / 50.16–53.44 / 50–52 |
| 100 ms, microtask chain | 3 of 3 | 50–50.1 | 109.2–113.6 / 105–106 | 100.1–100.4 / 101.48–103.92 / 102–104 |
| 101–102 ms forced layout | 3 of 3 (Chrome 102–103 ms) | 54.8–55.5 | 103.3–116.9 / 107–112 | 105.6–106.4 / 103.28–114.44 / 106–108 |

What the table shows:
- **Every detector sees 100 ms and more.** Rows of 100 ms and 250 ms: in every browser, every detector it has reported the
  block within a few milliseconds.
- **Blocks of 20 ms are invisible to `longtask` and LoAF by design.** They show only in the rAF gap (one or two missed frames)
  and the heartbeat.
- **A block of exactly 50 ms is a coin toss for `longtask`.** It got an entry in 1 to 3 of 3 runs, depending on the
  placement; over the 9 Chrome rows of 50 ms, 5 of 9 runs.
  - Chrome tests `>= 50 ms` on its own clock, while the page's busy loop stops when its 0.1 ms-step clock passes 50.
  - That the loop sometimes stops a little under 50 ms on Chrome's clock is ⚠️ unverified: an inference, since no run read
    both clocks.
  - LoAF still reported those frames, because a frame adds the wait for rendering.
  - Calibrate with blocks of 100 ms, not 50.
- **WebKit's numbers are whole milliseconds** (1 ms clock).

Chrome's default headless mode (no backgrounding flags, 1 run, load 2.19 to 2.60) gave the same picture: 601 frames, rAF p50
16.7 ms, timer 100 ms → `longtask` 100, LoAF blocking 50.2 ✅[^br-lab].

### Browsers: one click, from input to the next paint

Trusted input needs a real input path:
- **Chrome and Edge:** the lab's runner (`browser/input-run.mjs`) clicks with the DevTools protocol command
  `Input.dispatchMouseEvent` ✅[^br-cdp-input] and types with `Input.dispatchKeyEvent`.
- **Firefox:** it uses WebDriver BiDi `input.performActions` ✅[^br-bidi].
- **Trust.** The WebDriver specification says its actions dispatch events with "the isTrusted attribute set to true"
  ✅[^br-webdriver]. No primary source says the same for the DevTools protocol. The lab shows it:
  - every handler saw `isTrusted: true`;
  - the same handler called by `el.click()` saw `isTrusted: false` and produced no Event Timing entry ✅[^br-lab].

Click handlers that block for a known time, two clicks per size ✅[^br-lab]:

| Handler | Headless Chrome / Edge (1 run each, load 2.52 to 2.71) | Chrome, visible window (1 run, load 1.65 to 1.70) | Firefox 161.0.1 headless / visible window (1 run each, load 2.06 to 2.75) |
|---|---|---|---|
| 20 ms | 24 ms (presentation 3.7 to 3.9) | 56, 48 ms (presentation 27.9 to 35.9) | 24 ms / 24 ms |
| 50 ms | 48 ms (presentation −2.0 to −2.3, a rounding artifact) | 80, 72 ms | 48 ms / 48 ms |
| 100 ms | 104 ms | 120, 128 ms | 104 ms / 104 ms |
| 250 ms | 248 ms | 288, 280 ms | 248 ms / 248 ms |
| keydown 150 ms | 152 ms (Edge once 168) | 184 ms | 152 ms / 152 ms |
| 2 × `el.click()` / `dispatchEvent`, 100 ms each | no entry; LoAF 200.5–200.7 ms with two `BUTTON#b.onclick` scripts | no entry; LoAF 200.6 ms | no entry |
| INP estimate (12 interactions: the slowest) | 256 (Chrome), 248 (Edge) | 288 | 248 / 248 |

What the table shows:
- **A visible Chrome window adds 20 to 48 ms** of presentation delay that headless Chrome does not have, so headless numbers
  understate INP. The Chrome source ends the duration at the display compositor's presentation timestamp ✅[^br-cr-winperf].
  That the extra time is the real display pipeline is ⚠️ unverified (no frame-timing trace was read).
- **The visible Firefox window did not add it:** its presentation part was −2.5 to 5.3 ms, as headless. Why is ⚠️ unverified
  (Firefox's paint-time source was not read).
- **Default threshold.** The default-threshold observer (104 ms) received 26 entries in Chrome and Edge, the shortest
  104 ms. In Firefox it received 8, the shortest 152 ms, headless and in the visible window alike: the 104 ms
  clicks were dropped ✅[^br-lab]. This is the raw-versus-rounded comparison of §3.
- **LoAF and input.** Every LoAF that ran an event listener had `firstUIEventTimestamp` set, the script clicks included. The
  page-load LoAF had 0 ✅[^br-lab].

### Chrome: finding `slowClickWork` three ways

The page `browser/input-page.mjs` runs `slowClickWork(120)` inside an anonymous click listener (line 17); the function is
defined on line 14. Three tools found it (headless Chrome, 1 run, load 2.28 to 2.34) ✅[^br-lab]:

1. **LoAF:** `invoker "BUTTON#b.onclick"`, `sourceURL …/input-page.mjs`, duration 120.3 ms, blocking 71.1 ms. It names the
   listener, not the function it calls.
2. **A DevTools trace** recorded with `Tracing.start` over the protocol ✅[^br-cdp-tracing]. Its events on the renderer main
   thread were:
   - `RunTask` 121.06 ms;
   - `EventDispatch` 120.35 ms `{"type":"click"}`;
   - `FunctionCall` 120.33 ms `{"functionName":"","url":"/lab/browser/input-page.mjs","lineNumber":17}`;
   - CPU-profile chunks naming `slowClickWork` and `busyWait`.
   The trace is saved in `browser/big/` and can be opened in the DevTools Performance panel (not checked).
3. **A CPU profile** from the protocol's `Profiler` domain at 100 µs sampling: `slowClickWork /lab/browser/input-page.mjs:14`
   97.72 ms self time, then `now` 21.43 ms. `busyWait`, which does the looping, did not appear in the top five. That V8
   inlined it into `slowClickWork` is ⚠️ unverified (no tier was read).

In the field, the `web-vitals` library's attribution build (`import … from 'web-vitals/attribution'`) attaches the LoAF entries
of the INP interaction ✅[^br-webvitals]. It was not run here: the lab may not download packages.

### Browsers: the fix measured, and its side effects

250 ms of work, split into 50 chunks of 5 ms, inside one timer callback. Advice: `JB-R7`. Ranges are over 3 runs, with the
loads of the calibration table above ✅[^br-lab].

| Yield between chunks | Browser | `longtask` | LoAF | rAF max gap | Timer heartbeat max gap | Wall time for 250 ms of work |
|---|---|---|---|---|---|---|
| `await scheduler.yield()` | Chrome headless | none | 2–3 frames of 60.1–105.1 ms, blocking 0 | 105.2–105.6 | 251.4–252.5 | 251.2–251.9 ms |
| `await scheduler.yield()` | Edge headless | none | 2–3 frames of 50.1–105 ms, blocking 0 | 101.9–105.4 | 250.5–251.2 | 250.4–251 ms |
| `await scheduler.yield()` | Firefox headless | n/a | n/a | 50 in 3 of 3 | 251.6–254.7 | 250.4–250.5 ms |
| `await new Promise(r => setTimeout(r, 0))` | Chrome headless | none | none | 19.5–19.8 | 10.1–10.2 | 456.9–457.6 ms |
| same | Firefox headless | n/a | n/a | 19.2–19.6 | 9.1 | 444.5–444.9 ms |
| same (WebKit has no `scheduler.yield`; both rows used this fallback) | WebKit window | n/a | n/a | 22–24 | 12–14 | 599–600 ms |

`scheduler.yield()` keeps the work short and lets input in. A timer-based probe and the rendering still wait, Chrome up to its
100 ms starvation line (§3). `setTimeout(0)` lets everything in, but pays the 4 ms clamp per chunk: 1.8 times the wall time in
Chrome, 2.4 times in WebKit.

### Browsers: a busy Worker next to an idle main thread

A module Worker ran three 250 ms busy loops while the page ran a 1 ms heartbeat, a rAF loop and the two observers. Then the
same three loops ran on the main thread as a control ✅[^br-lab].

| Browser (runs, load) | Worker's own heartbeat max | Main heartbeat max | Main rAF max | Main long tasks / LoAFs | Control on main: heartbeat max, long tasks |
|---|---|---|---|---|---|
| Chrome headless (3, 2.47–2.91) | 250.2–250.4 | 5.5–8.9 | 17.5–17.6 | 0 / 0 | 250.7–252.0; 3 × 250 ms |
| Edge headless (3, 2.58–2.76) | 250.1–250.2 | 5.5 | 17.6–17.7 | 0 / 0 | 250.7–250.8; 3 × 250 ms |
| Chrome, focused window (1, 1.65–1.86) | 250.1 | 5.5 | 17.6 | 0 / 0 | 252.1; 3 × 250 ms |
| Firefox 161.0.1 headless (3, 2.34–2.64) | 253.1–256.8 | 5.0–14.0 | 17.8–21.2 | n/a | 252.6–254.0 |
| WebKit, visible window (1, 2.45–2.57) | 255 | 9 | 18 | n/a | 256 |

A worker's busy loop does not delay the page. It does not help work that must touch the DOM, which only the main thread can.

### Browsers: minimal code (excerpts of the lab scripts)

These are verbatim excerpts of lab files that ran in every Phase 2 run. They were not run on their own.

**Observers and a rAF-gap meter** (`browser/calib-core.mjs`, lines 54–61):

```js
const supported = typeof PerformanceObserver !== 'undefined' ? PerformanceObserver.supportedEntryTypes : [];
const lt = []; const loaf = [];
if (supported.includes('longtask')) new PerformanceObserver((l) => lt.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });
if (supported.includes('long-animation-frame')) new PerformanceObserver((l) => loaf.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });

// requestAnimationFrame loop: the time of every frame callback (performance.now() at entry).
const raf = []; let rafOn = rafLoop;
if (rafLoop) { const f = () => { raf.push(performance.now()); if (rafOn) requestAnimationFrame(f); }; requestAnimationFrame(f); }
```

Read a LoAF entry's attribution with `x.blockingDuration`, `x.scripts[i].invoker`, `.sourceURL`, `.sourceCharPosition` and
`.forcedStyleAndLayoutDuration` (lines 118–126 of the same file).

**Event Timing at the minimum threshold, plus the default threshold** (`browser/input-page.mjs`, lines 5–9):

```js
const sup = PerformanceObserver.supportedEntryTypes;
const ev = []; const fi = []; const loaf = []; const evDefault = [];
if (sup.includes('event')) new PerformanceObserver((l) => ev.push(...l.getEntries())).observe({ type: 'event', durationThreshold: 16, buffered: true });
// A second observer with no durationThreshold: the default threshold (104 ms in the spec and in Chromium).
if (sup.includes('event')) new PerformanceObserver((l) => evDefault.push(...l.getEntries())).observe({ type: 'event', buffered: true });
```

An entry's phases are `processingStart − startTime` (input delay), `processingEnd − processingStart` (processing), and the rest
of `duration` (presentation).

**A trusted click over the DevTools protocol** (`browser/input-run.mjs`, lines 132–134; `s` sends a command to the page's
session):

```js
await s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
await s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
await s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
```

The heartbeat is `startHeartbeat()` of `lib/probe.mjs`, the same probe as the server part. The CPU-profile and trace code is
`browser/input-run.mjs`, lines 167–195.

## 5. Reference & invariants

### Browsers: detector reference

| Detector | Threshold | Time resolution | Blind to | Browsers |
|---|---|---|---|---|
| `longtask` | task + microtasks ≥ 50 ms (Chrome 158: `>=`) ✅[^br-cr-loaf-monitor] | whole ms in the lab | which script; anything under 50 ms; workers | Chrome, Edge |
| LoAF | frame ≥ 50 ms; scripts ≥ 5 ms (spec: > 5) ✅[^br-cr-loaf-monitor] ✅[^br-loaf-spec] | 0.1 ms | scripts under 5 ms (counted, not listed); workers in Chrome 158 | Chrome 123+, Edge |
| Event Timing | 16 ms minimum, 104 ms default ✅[^br-event-timing] | 8 ms steps ✅[^br-event-timing] | script-dispatched events; continuous events (`mousemove`, `pointermove`, `wheel`, …) ✅[^br-event-timing] | Chrome, Edge, Firefox; listed in WebKit |
| Timer heartbeat | none (your interval) | clamp 4 ms after 5 nested timers ✅[^br-html-timers]; 8 ms measured in WebKit | what runs at a higher priority than timers (yield continuations, input) | all |
| `MessageChannel` heartbeat | none | 0 ms floor in Chrome | nothing, but it keeps the thread 100 % busy | all |
| rAF gap | one frame (16.7 ms at 60 Hz) | one frame | work between frames that ends before the next frame is due | all |
| `performance.now()` | — | 0.1 ms, 5 µs isolated (Chrome) ✅[^br-hrtime]; 1 ms, 20 µs isolated (Firefox defaults) ✅[^br-ff-rfp] | — | all |

### Browsers: invariants

- A microtask chain is part of the task that started it: its time goes to that task's `longtask` entry and to the timer's LoAF
  script ✅[^br-html-loop] ✅[^br-lab].
- LoAF `blockingDuration` is 0 for any frame made only of tasks under 50 ms, however late the frame is ✅[^br-loaf-spec].
- An Event Timing entry exists only for trusted input; `performance.interactionCount` counted 12 for the 12 trusted
  interactions and none of the script clicks ✅[^br-event-timing] ✅[^br-lab].
- `longtask` attribution never names a script ✅[^br-longtasks].

## 6. Trade-offs, pitfalls & misconceptions

- **"A 50 ms block is a long task."** Sometimes. Use 100 ms blocks to test a detector (§4) ✅[^br-lab].
- **"`longtask` tells me which script."** No ("self", "unknown", "window") ✅[^br-longtasks]; use LoAF `scripts[]` or a trace.
- **The specifications disagree with themselves and with Chromium on "or equal".** Long Tasks says "exceeds 50ms" but
  reports 50 ms ✅[^br-longtasks]; LoAF lists scripts "greater than 5 milliseconds" ✅[^br-loaf-spec], Chromium keeps 5 ms
  exactly ✅[^br-cr-loaf-monitor]. All are Rank 1; Chromium's code is what ran.
- **Event Timing's default threshold differs between browsers:** Chrome filters the rounded duration, Firefox the raw one, so
  a `duration` 104 entry can be missing in Firefox (§3) ✅[^br-cr-winperf] ✅[^br-ff-eventtiming]. The specification's
  `duration` is the rounded value ✅[^br-event-timing].
- **Testing responsiveness with `el.click()`** measures nothing in Event Timing ✅[^br-lab]. Use trusted input: the DevTools
  protocol, WebDriver, or a person.
- **Headless Event Timing understates INP.** Presentation was about 4 ms headless against 20 to 48 ms in a visible Chrome
  window (§4) ✅[^br-lab]. Judge INP in a real window or in the field.
- **8 ms rounding makes derived phases negative.** "Presentation" was −2.0 to −2.6 ms for 50 and 250 ms handlers in every
  browser ✅[^br-lab]. Report `duration` as given and phases as approximate.
- **A `MessageChannel` heartbeat is a load generator.** It sent millions of messages per run in Chrome, Edge and Firefox,
  and in Firefox rendering fell to one frame per 66.72 ms (p50) ✅[^br-lab]. Use a timer heartbeat at 1 ms or more, or rAF gaps.
- **A timer heartbeat over-reports under `scheduler.yield()`.** It saw a 250 ms gap where no task exceeded 6 ms (§3, §4)
  ✅[^br-lab]. Read it as "a timer had to wait", not "a task was long".
- **Default Firefox and WebKit measure in whole milliseconds** without cross-origin isolation ✅[^br-lab].
- **WebKit's timer heartbeat floor was 8 ms**, twice Chrome's 4.5 ms, with `setTimeout(0)` chunks costing 599 to 600 ms for
  250 ms of work ✅[^br-lab]. The window was visible but not focused. Whether focus or WebKit's own timer policy causes it is
  ⚠️ unverified (no WebKit source read).
- **"Headless browsers do not render."** They do here: 585 to 602 frames per ~10 s run at 16.7 ms in headless Chrome, Edge
  and Firefox, and LoAF entries with a rendering phase ✅[^br-lab]. Benchmark tiers in headless Chrome are a separate
  problem: `JE-M13` in [measuring-performance.md](../../javascript/best-practices/measuring-performance.md).
- **Workers have no LoAF in Chrome 158** ✅[^br-cr-features]. Measure them with a heartbeat inside the worker.
- **Firefox numbers in this lab used Firefox 161.0.1;** the Firefox source quoted is tag FIREFOX_161_0_RELEASE (161.0).
  The Phase 1 runs on 161.0 gave the same support list, clock steps, Event Timing durations and `MessageChannel` effect.
- **`isInputPending()` still exists in Chrome 158** ✅[^br-lab], but gating yields on it is outdated advice (`JB-R8`).

## References (part)

- [Long Tasks API](https://wicg.github.io/longtasks/) — WICG (Web Platform Incubator Community Group), Draft Community Group Report 2026-11-23. Rank 1. Backs: §3 long tasks (definition "exceeds 50ms", report step "less than … 50 ms", attribution name "unknown"); §5; §6. [^br-longtasks]
- [Long Animation Frames API](https://w3c.github.io/long-animation-frames/) — W3C Editor's Draft, 2026-10-20. Rank 1. Backs: §2; §3 LoAF (definition, no-render frames, blockingDuration, scripts > 5 ms, invoker types, forcedStyleAndLayoutDuration); §5; §6. [^br-loaf-spec]
- [Event Timing API](https://w3c.github.io/event-timing/) — W3C Editor's Draft, 2026-11-13. Rank 1. Backs: §3 trusted only, 16/104 ms thresholds, 8 ms rounding; §5; §6. [^br-event-timing]
- [High Resolution Time](https://w3c.github.io/hr-time/#dfn-coarsen-time) — W3C Editor's Draft, 2026-11-06. Rank 1. Backs: §3 clock resolution; §5. [^br-hrtime]
- [HTML Standard: event loops](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model) — WHATWG, living. Rank 1. Backs: §1 task, microtask checkpoint, update the rendering; §2; §5. [^br-html-loop]
- [HTML Standard: timers](https://html.spec.whatwg.org/multipage/timers-and-user-prompts.html#timer-initialisation-steps) — WHATWG, living. Rank 1. Backs: §2, §3 the 4 ms clamp; §5. [^br-html-timers]
- [Prioritized Task Scheduling](https://wicg.github.io/scheduling-apis/) — WICG Draft Community Group Report, 2025-05-30. Rank 1. Backs: §3 yield continuation priority. [^br-sched-api]
- [animation_frame_timing_monitor.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/frame/animation_frame_timing_monitor.cc#40) — The Chromium Authors, 2026. Rank 1 (the project's own source). Backs: §2; §3 thresholds 50/50/5 ms (lines 40–42), `>=` tests (lines 216, 444, 895), blocking computation (lines 223–225); §5; §6. [^br-cr-loaf-monitor]
- [runtime_enabled_features.json5 at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/runtime_enabled_features.json5#4282) — The Chromium Authors, 2026. Rank 1. Backs: §3 `LongTaskFromLongAnimationFrame` stable (line 4304), `LongAnimationFrameWorker` test (line 4282); §6. [^br-cr-features]
- [performance_observer.h and .cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/performance_observer.h#42) — The Chromium Authors, 2026. Rank 1. Backs: §3 `kDefaultDurationThreshold = 104` (.h line 42), `std::max(16.0, …)` (.cc line 299). [^br-cr-perfobs]
- [window_performance.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/core/timing/window_performance.cc#1258) — The Chromium Authors, 2026. Rank 1. Backs: §2, §3 rounding to 8 ms before the 104 ms test (lines 1258–1263, 1308), end time from presentation feedback (lines 905–906); §4; §6. [^br-cr-winperf]
- [main_thread_scheduler_impl.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/main_thread_scheduler_impl.h#113) — The Chromium Authors, 2026. Rank 1. Backs: §3 rendering starvation threshold 100 ms (lines 113–119). [^br-cr-mtsched]
- [frame_scheduler_impl.cc at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/main_thread/frame_scheduler_impl.cc#1174) — The Chromium Authors, 2026. Rank 1. Backs: §3 continuation and normal priorities (lines 1174–1176, 1232), input at highest priority (lines 1206–1207). [^br-cr-framesched]
- [task_priority.h at Chrome 158.0.8127.108](https://chromium.googlesource.com/chromium/src/+/refs/tags/158.0.8127.108/third_party/blink/renderer/platform/scheduler/common/task_priority.h#14) — The Chromium Authors, 2026. Rank 1. Backs: §3 `kHighestPriority = 1`, `kNormalPriorityContinuation = 6`, `kNormalPriority = 7` (lines 17, 22, 23). [^br-cr-taskprio]
- [Long Animation Frames API (Chrome)](https://developer.chrome.com/docs/web-platform/long-animation-frames) — Chrome for Developers (Google), 2024, updated 2024-10-14. Rank 1 (Chrome's own documentation, for Chrome's behaviour). Backs: §2 shipped in Chrome 123; §3 frames without rendering. [^br-loaf-chrome]
- [web-vitals](https://github.com/GoogleChrome/web-vitals#attribution-build) — GoogleChrome (the library's own repository), v6.2.3, 2026. Rank 1. Backs: §4 attribution build and its LoAF entries. [^br-webvitals]
- [WebDriver](https://w3c.github.io/webdriver/#dfn-perform-implementation-specific-action-dispatch-steps) — W3C Browser Testing and Tools Working Group, Editor's Draft 2026-11-26. Rank 1. Backs: §4 WebDriver actions are trusted. [^br-webdriver]
- [WebDriver BiDi: input.performActions](https://w3c.github.io/webdriver-bidi/#command-input-performActions) — W3C Browser Testing and Tools Working Group, Editor's Draft 2026-11-26. Rank 1. Backs: §4 the Firefox input path. [^br-bidi]
- [Chrome DevTools Protocol: Input.dispatchMouseEvent](https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchMouseEvent) — ChromeDevTools, living. Rank 1. Backs: §4 the Chrome and Edge input path. [^br-cdp-input]
- [Chrome DevTools Protocol: Tracing.start](https://chromedevtools.github.io/devtools-protocol/tot/Tracing/#method-start) — ChromeDevTools, living. Rank 1. Backs: §4 trace recording. [^br-cdp-tracing]
- [PerformanceObserver.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceObserver.cpp#L135) — Mozilla, 2026. Rank 1 (the project's own source). Backs: §2 no `longtask`, no `long-animation-frame` (lines 129, 135). [^br-ff-perfobs]
- [PerformanceEventTiming.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceEventTiming.cpp#L150) — Mozilla, 2026. Rank 1. Backs: §3 untrusted events dropped (line 79), threshold compared with the raw duration (line 150); §6. [^br-ff-eventtiming]
- [PerformanceMainThread.h at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/dom/performance/PerformanceMainThread.h#L139) — Mozilla, 2026. Rank 1. Backs: §3 Firefox's 104 and 16 ms (lines 139–140). [^br-ff-perfmain]
- [StaticPrefList.yaml at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/modules/libpref/init/StaticPrefList.yaml#L18637) — Mozilla, 2026. Rank 1. Backs: §3 the 20 µs unconditional clamp (lines 18637–18644) and the 1000 µs default precision (line 18729). [^br-ff-prefs]
- [nsRFPService.cpp at FIREFOX_161_0_RELEASE](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/toolkit/components/resistfingerprinting/nsRFPService.cpp#L894) — Mozilla, 2026. Rank 1. Backs: §3, §5 cross-origin-isolated pages get 20 µs (lines 894–897). [^br-ff-rfp]
- [PerformanceLongTaskTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-longtask]
- [PerformanceLongAnimationFrameTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-loaf]
- [PerformanceEventTiming: browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support (Chrome 76, Firefox 89, Safari 26.2). [^br-mdn-event]
- [Scheduler.yield(): browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield#browser_compatibility) — MDN (Mozilla), living. Rank 3. Backs: §2 support. [^br-mdn-yield]
- [Interaction to Next Paint (INP)](https://web.dev/articles/inp) — web.dev (Google), 2022, updated 2025-09-02. Rank 4. Backs: §3 the INP definition. [^br-inp]
- Lab: `research/javascript/event-loop-blocking/browser/` (page scripts, `input-run.mjs`, `pass.sh`, outputs in `out/`, traces in `big/`), Phase 2 pass of 2026-12-03. Runs and builds:
  - headless Chrome 158.0.8127.108 and Edge 158.0.4370.45, 03:42 to 08:07 (support-chrome-1 re-run 09:51);
  - windowed Chrome (focused tab and visible window) and WebKit (Playwright build 2311, WebKit 625.1.21, visible window), 09:41 to 09:47;
  - Firefox 161.0.1, headless and visible window, 09:59 to 10:04; the first attempt on Firefox 161.0 hung in its updater and is not evidence.

  macOS 26.1, Apple M2; one run at a time under the lab lock; one-minute load 1.65 to 3.23 for every timing run quoted, except
  three support runs whose load gate was not reached (3.32 to 5.87; they measure clock steps and API presence, not time).
  Firefox runs set `privacy.reduceTimerPrecision=false` (20 µs clock), except the two `defaultprefs` runs. Backs: every
  ✅[^br-lab]. [^br-lab]

## Notes for the assembler

- **Terms defined here:** rendering opportunity, "update the rendering", long task, LoAF, `blockingDuration`, Event Timing,
  INP, trusted input, cross-origin isolation, rAF gap, `MessageChannel` heartbeat. Abbreviations spelled out here: rAF, LoAF,
  INP, WICG; the text says "DevTools protocol" instead of CDP. W1 (`node`) also defines "heartbeat" and "microtask". Keep
  W1's heartbeat definition and add the 4 ms page clamp from here.
- **Cross-area facts to line up:**
  - Heartbeat floors belong in one table: pages 4.5 ms (Chrome and Edge), 4.06 ms (Firefox) and 8 ms (WebKit), next to W1's
    macOS and container floors and W2's Bun and Deno floors.
  - The `scheduler.yield()` priority effect is the page counterpart of W1's `setImmediate` yielding.
  - The worker table pairs with W1's worker ELU (event-loop utilization).
  - W5 (download-browser) uses the same LoAF and heartbeat meters; it should cite this calibration table, not restate it.
- **Phase 2 changed these Phase 1 conclusions:**
  1. **Headless Event Timing understates presentation.** A visible Chrome window added 20 to 48 ms to the same handlers
     (Phase 1 had no windowed run). INP: 256 headless, 288 windowed.
  2. **50 ms blocks:** the rAF placement got a `longtask` entry in 2 of 3 runs (Phase 1: 3 of 3). No placement is reliable
     at 50 ms.
  3. **Firefox main thread beside a busy worker:** Phase 1 (161.0, load 2.8 to 8.8) saw unrelated 23 to 30 ms gaps in 4 of 5
     runs. Phase 2 (161.0.1, load 2.34 to 2.64) had a main heartbeat max of 5.0 to 14.0 ms in 3 of 3 runs, so that pitfall is
     dropped.
  4. **Firefox keydown of 50 ms** gave 48 ms headless in Phase 2 (Phase 1: 56 ms, once 48). The difference is within the
     8 ms step.
  5. **WebKit results are new** (windowed only): no `longtask`, LoAF or `scheduler`; a 1 ms clock; a timer floor of 8 ms;
     181,317 `MessageChannel` messages per run without starving rendering; a worker invisible on the main thread (heartbeat
     max 9 ms).
- **For the merged Summary:** "In a page, LoAF answers *which script* (Chrome and Edge only). Event Timing with trusted input
  answers *how long the user waited*; judge it in a real window, not headless. A timer heartbeat (1 ms or more) or rAF gaps
  are the cross-browser fallback. Calibrate with 100 ms blocks. A busy worker does not block the page."
- **Snippets** in §4 are verbatim excerpts of lab files that ran in every Phase 2 run. No standalone version was run, because
  this step forbade browser runs. Run one once before the merged doc presents a standalone snippet.
