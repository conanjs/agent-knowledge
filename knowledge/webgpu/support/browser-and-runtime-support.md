---
schema: knowledge-doc/v1
type: reference
topic: webgpu/support
status: verified
applies-to: ["WebGPU W3C Candidate Recommendation Draft, 16 November 2026", "WGSL W3C Candidate Recommendation Draft, 28 November 2026", "gpuweb Implementation Status wiki as edited 2 October 2026", "Chrome and Edge 113 to 159", "Firefox 141 to 162.0.1", "Safari 26.0 and 27.3", "npm webgpu 0.6.2", "wgpu 30.0.2 and 31.0.1", "Deno 2.9.9", "Bun 1.4.5", "Node.js 26.15.0", "lab observation: Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1 on Windows 11 x64, Intel UHD Graphics, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [webgpu, wgsl, browser-support, chrome, edge, firefox, safari, nodejs, deno, bun, dawn, wgpu, w3c, candidate-recommendation, flags]
derived-from: [webgpu/support/support-and-webgl2-deep-dive.md]
ranked-sources: true
---

# WebGPU browser and runtime support, and the W3C status of the specifications

## Summary
**TL;DR:** On 2026-12-16 WebGPU is on by default in Chromium browsers (Chrome, Edge) from version 113 on Mac, Windows x86/x64 and ChromeOS, and later per graphics card on Android and Linux; in Firefox from 141 on Windows and from 145 or 147 on Apple-silicon Macs; and in Safari 26 ✅[^impl-status]. Node.js gets it from the npm package `webgpu`, and Deno exposes `navigator.gpu` itself ✅[^node-webgpu][^deno-gpu]. Both specifications are W3C Candidate Recommendation Drafts, not Recommendations ✅[^w3c-webgpu][^w3c-wgsl].
**Use this when:** deciding whether a browser, operating system and graphics card combination runs WebGPU without a flag; writing a support statement or a release note; choosing a JavaScript runtime for GPU work outside a browser; citing the standards status of WebGPU or WGSL; checking which page to re-read before repeating a number from this doc.
**Not this doc:** the code that detects support and falls back → `webgpu/support/detect-support-and-fall-back.md`; how WebGPU differs from WebGL 2 → `webgpu/support/webgpu-vs-webgl2.md`; Deno's unstable flags and its lab results → `deno/releases-stability-and-support.md`.

## Scope
This catalog covers four browsers (Chrome, Edge, Firefox, Safari), three JavaScript runtimes (Node.js, Deno, Bun), the engines behind them, and the publication status of the two specifications. Every value was read on 2026-12-16 from the page its footnote names; the last table of the Catalog lists the page to re-read for each group of values. It does not cover what the API does, or which optional features each browser supports.

Abbreviations: GPU = graphics processing unit, the chip that draws and runs massively parallel computation. WebGPU is the web API (application programming interface) for it. WGSL = WebGPU Shading Language, the language of the programs that run on the GPU. W3C = World Wide Web Consortium, the body that publishes both specifications. OS = operating system. npm = the package registry of Node.js. LTS = long-term support.

Terms, each with a picture and an example:

- **On by default.** The feature works in a normal installation with no setting changed, like a phone feature that works out of the box. Example: Chrome 113 on Windows x86/x64 ✅[^impl-status].
- **Behind a flag.** The code is in the browser but switched off until the user turns on a named setting, like a feature hidden in a "developer options" screen. Example: `chrome://flags/#enable-unsafe-webgpu` on Windows ARM64 ✅[^impl-status].
- **Release channel.** A separate edition of the same browser, like the test kitchen and the dining room of one restaurant: a dish is tried in one before it is served in the other. Example: Firefox on Linux has WebGPU on by default in Nightly but not in Stable or Beta ✅[^impl-status].
- **Engine (implementation).** The library that turns WebGPU calls into calls to the operating system's graphics API, like one car engine fitted to several car models. Example: Dawn, written in C++, is the engine of Chromium ✅[^impl-status].
- **Runtime.** A program that runs JavaScript outside a browser. Example: Node.js.
- **Maturity stage.** A label W3C puts on a specification to say how far it is on the way to a standard, like "draft", "final review" and "published" on a book manuscript. Example: "W3C Candidate Recommendation Draft, 16 November 2026" ✅[^w3c-webgpu].

MDN (Mozilla Developer Network) Web Docs labels the WebGPU API "Limited availability": not Baseline, because it does not work in some of the most widely used browsers ✅[^mdn-webgpu].

## Catalog

### Browsers: first version with WebGPU on by default
x86/x64 and ARM64 are processor families; "Apple silicon" is Apple's own ARM64 processors. A dash in the date column means no page read for this doc gives a date for that version.

| Browser | Platform | First version on by default | Date a page gives | Conditions |
|---|---|---|---|---|
| Chrome (Chromium) | Mac, Windows (x86/x64), ChromeOS | 113 ✅[^impl-status] | The Chrome 113 post was last updated 2023-04-26; it gives no release date ✅[^chrome-113] | The post calls it the first release of WebGPU available by default in Chrome on ChromeOS, macOS and Windows ✅[^chrome-113] |
| Chrome (Chromium) | Android | 121 ✅[^impl-status] | — | ARM, Qualcomm or Intel GPU, Android 12+ ✅[^impl-status] |
| Chrome (Chromium) | Android | 139 ✅[^impl-status] | — | Imagination GPU, Android 16+ ✅[^impl-status] |
| Chrome (Chromium) | Linux | 144 ✅[^impl-status] | The Chrome 144 post was published 7 January 2026 ✅[^chrome-144] | Intel Gen12+ GPU ✅[^impl-status]; WebGPU uses Vulkan while the rest of Chromium stays on OpenGL ✅[^chrome-144] |
| Chrome (Chromium) | Linux | 147 ✅[^impl-status] | — | NVIDIA GPU with driver 535.183.01+, under Wayland ✅[^impl-status] |
| Edge | Same engine and table as Chrome | The status page lists one table under "Chromium (Chrome, Edge, etc.)" ✅[^impl-status] | — | web.dev names Chrome and Edge 113 together for Windows (with Direct3D 12), macOS and ChromeOS ✅[^webdev] |
| Firefox | Windows | 141 ✅[^impl-status] | 141.0 was first offered to Release channel users on 22 July 2025 ✅[^ff-141] | The release notes say the WebGPU API was enabled on Windows ✅[^ff-141] |
| Firefox | Mac (Apple silicon) | 145 ✅[^impl-status] | — | macOS 26+ only ✅[^impl-status] |
| Firefox | Mac (Apple silicon) | 147 ✅[^impl-status] | 147.0 was first offered to Release channel users on 13 January 2026 ✅[^ff-147] | All macOS versions ✅[^impl-status]; the release notes say "all supported macOS versions" ✅[^ff-147] |
| Safari | macOS, iOS and iPadOS, visionOS | 26 ✅[^impl-status] | WebKit's post on Safari 26.0 is dated 15 September 2025 ✅[^safari-26] | The status page says WebGPU is supported and enabled by default in macOS Tahoe 26, iOS 26, iPadOS 26 and visionOS 26 ✅[^impl-status]; for older macOS see Lookup notes |

### Browsers: platforms where WebGPU is not on by default
Source for every row: ✅[^impl-status]

| Browser | Platform | State | How to turn it on, or what the page expects |
|---|---|---|---|
| Chromium | Windows (ARM64) | Behind a flag | `chrome://flags/#enable-unsafe-webgpu` or the `--enable-unsafe-webgpu` command-line flag |
| Chromium | Linux, any GPU other than the two rows above | Behind a flag | Launch from the command line with `--enable-unsafe-webgpu --ozone-platform=x11 --use-angle=vulkan --enable-features=Vulkan,VulkanFromANGLE` |
| Chromium | Android, Samsung Xclipse GPU, Android 12+ | TBD (to be decided) | No version given |
| Chromium | Android, other GPUs | TBD | No version given |
| Firefox | Mac (other than Apple silicon) | Nightly only | Enabled by default in Nightly, but not Stable or Beta; additional Mac platforms are TBD |
| Firefox | Linux | Nightly only | Enabled by default in Nightly, but not Stable or Beta; Mozilla expects to ship on Linux in 2026 |
| Firefox | Android | Behind a flag | Disabled by default; use Firefox Beta or Nightly and set the `about:config` setting `gfx.webgpu.ignore-blocklist`; Mozilla expects to do work on Android in 2026 |
| Servo | — | Work in progress | Enabled by the `dom.webgpu.enabled` pref |

### Engines
| Engine | Language | Used by |
|---|---|---|
| Dawn | C++ | Chromium (Chrome, Edge and others) ✅[^impl-status]; the npm `webgpu` package, which builds Dawn's Node.js plugin and publishes it on npm ✅[^node-webgpu] |
| wgpu | Rust | Firefox and Servo ✅[^impl-status]; wgpu's README calls it the core of the WebGPU integration in Firefox, Servo and Deno ✅[^wgpu] |
| Safari's | Not named on the pages read for this doc | Safari; the status page sends Safari bug reports to the WebKit bug tracker ✅[^impl-status] |

### JavaScript runtimes
| Runtime | How WebGPU is reached | Engine | What it can and cannot do | First version with WebGPU |
|---|---|---|---|---|
| Node.js | Install the npm package (`npm install --save webgpu`), then build the entry object yourself: `const navigator = { gpu: create([]) }`, after copying the package's `globals` onto `globalThis` ✅[^node-webgpu] | Dawn ✅[^node-webgpu] | It can render to textures and read them back, and run compute shaders and read their results; it has no integration with the web platform, so no rendering to an `HTMLCanvasElement` and no import from `HTMLVideoElement`, `VideoFrame` or `HTMLImageElement` ✅[^node-webgpu]. The build targets are win64, macOS Intel, macOS ARM and Linux ✅[^node-webgpu] | Not a built-in Node.js feature on any page read for this doc; see Lookup notes |
| Deno | The global `navigator.gpu`: Deno's API reference calls `GPU` the entry point to WebGPU in Deno ✅[^deno-gpu] | wgpu ✅[^wgpu] | `requestAdapter()` is typed `Promise<GPUAdapter \| null>`, and the reference's example exits when `navigator.gpu` is missing or no adapter comes back ✅[^deno-gpu] | No page read for this doc gives it; whether a flag is still needed is an open conflict, see Lookup notes |
| Bun | No first-party page read for this doc says | — | — | See Lookup notes |

### Current releases on 2026-12-16
These rows fix the date of this doc against the version numbers of that day. A release page that does not mention WebGPU backs only its version and date, and says nothing about WebGPU in that release.

| Product | Current release | What else the page gives | Mentions WebGPU? |
|---|---|---|---|
| Chrome, Stable channel, Windows | Milestone 159; the feed's two newest entries are 159.0.8154.60 and 159.0.8154.108 ✅[^chrome-feed] | Both entries carry the same `time` value, 1797371064246 milliseconds, which is 2026-12-15 21:44 UTC; each entry lists a `dawn` commit hash among its component hashes ✅[^chrome-feed] | No |
| Firefox | 162.0.1 (`LATEST_FIREFOX_VERSION`) ✅[^ff-versions] | `LAST_RELEASE_DATE` 2026-12-08, `NEXT_RELEASE_DATE` 2027-01-08; Extended Support Release 153.9.0esr; Developer Edition 163.0b4; Nightly 164.0a1 ✅[^ff-versions] | No |
| Safari | 27.3, build 20626.1.29, "Released December 14, 2026" ✅[^safari-notes] | The same index lists Safari 27 as released on 14 September 2026, 27.1 on 23 October 2026 and 27.2 on 26 October 2026 ✅[^safari-notes] | No |
| npm package `webgpu` | 0.6.2 ✅[^npm-webgpu] | Description "WebGPU for node"; repository `dawn-gpu/node-webgpu` ✅[^npm-webgpu] | Yes, by name only |
| wgpu | v31.0.1, published 2026-12-05 ✅[^wgpu-latest] | The release notes list one compile fix for `wgpu-sync` ✅[^wgpu-latest] | No |
| Deno | v2.9.9, marked "Latest"; the changelog heading reads "2.9.9 / 2026.12.07" and the page says released "09 Dec" ✅[^deno-299] | — | No |
| Bun | v1.4.5, marked "Latest"; the page says released "19 Nov" and shows no year ✅[^bun-145] | — | No |
| Node.js | v26.15.0 is "Latest LTS"; v27.0.0-alpha.0.3.0 is "Latest Alpha" ✅[^node-releases] | v26 "Lithium": first released 5 May 2026, last updated 7 December 2026, status LTS; v24 "Krypton" and v22 "Jod" are also LTS ✅[^node-releases] | No |

### Specification status
| Specification | Status line | This version | Previous version |
|---|---|---|---|
| WebGPU | W3C Candidate Recommendation Draft, 16 November 2026 ✅[^w3c-webgpu] | `https://www.w3.org/TR/2026/CRD-webgpu-20261116/` ✅[^w3c-webgpu] | `https://www.w3.org/TR/2026/CRD-webgpu-20260915/` ✅[^w3c-webgpu] |
| WGSL | W3C Candidate Recommendation Draft, 28 November 2026 ✅[^w3c-wgsl] | `https://www.w3.org/TR/2026/CRD-WGSL-20261128/` ✅[^w3c-wgsl] | `https://www.w3.org/TR/2026/CRD-WGSL-20261126/` ✅[^w3c-wgsl] |

| Statement in the status section | WebGPU | WGSL |
|---|---|---|
| Published by the GPU for the Web Working Group as a Candidate Recommendation Draft using the Recommendation track | ✅[^w3c-webgpu] | ✅[^w3c-wgsl] |
| "This document will remain a Candidate Recommendation at least until 28 February 2025." | ✅[^w3c-webgpu] | ✅[^w3c-wgsl] |
| The group expects to demonstrate implementation of each feature in at least two deployed browsers on top of modern GPU system APIs | ✅[^w3c-webgpu] | ✅[^w3c-wgsl] |
| Publication as a Candidate Recommendation does not imply endorsement by W3C and its Members | ✅[^w3c-webgpu] | ✅[^w3c-wgsl] |
| Governed by the 18 August 2025 W3C Process Document | ✅[^w3c-webgpu] | ✅[^w3c-wgsl] |

### W3C maturity stages
Source for every row: ✅[^w3c-process]

| Stage | Abbreviation | What the Process Document says |
|---|---|---|
| Working Draft | WD | Published for review by the community, the public and other technical organizations; it does not necessarily represent a consensus of the Working Group, and implies no endorsement by W3C or its members beyond agreement to work on a general area of technology |
| Candidate Recommendation | CR | Satisfies the technical requirements of the Working Group that produced it and has already received wide review; advancing to it indicates the document is considered complete and fit for purpose, though additional features might be expected in a later revision |
| Candidate Recommendation Snapshot | CRS | One of the two forms of a CR publication; it corresponds to a Patent Review Draft in the W3C Patent Policy, and publishing one triggers a Call for Exclusions; it should not be published more often than approximately once every 6 months |
| Candidate Recommendation Draft | CRD | The other form; published to solicit review of intended changes from the previous Snapshot; it gives no exclusion opportunity and is considered a Working Draft for the purpose of the W3C Patent Policy |
| W3C Recommendation | REC | After extensive consensus-building, has received the endorsement of W3C and its Members; W3C recommends the wide deployment of its Recommendations as standards for the Web |
| Proposed Recommendation | — | A retired term, last defined in the 2023 Process |

### Pages to re-read
Every row was read on 2026-12-16.

| Values | Page to re-read | What to look at |
|---|---|---|
| First default-on versions, flags, engines | The WebGPU Implementation Status wiki [^impl-status] | The "edited this page" date (2 October 2026 when read ✅[^impl-status]) and the per-browser tables |
| Chrome release dates and Linux rollout | The "What's New in WebGPU" posts [^chrome-113][^chrome-144] | The post for the version in question |
| Firefox release dates | The Firefox release notes of that version [^ff-141][^ff-147] | The "first offered to Release channel users" line |
| Safari | WebKit's post on the Safari release [^safari-26] | The WebGPU section and the list of operating systems the release runs on |
| Current Chrome, Firefox, Safari, npm `webgpu`, wgpu, Deno, Bun and Node.js versions | The feeds and release pages [^chrome-feed][^ff-versions][^safari-notes][^npm-webgpu][^wgpu-latest][^deno-299][^bun-145][^node-releases] | The newest entry |
| Specification status | The two specifications [^w3c-webgpu][^w3c-wgsl] | The status line under the title and the "This version" link |
| Stage definitions | The W3C Process Document [^w3c-process] | The maturity stages section |

## Lookup notes
- ⚖️ open conflict **Safari 26 on macOS older than Tahoe.** The status page says WebGPU is supported and enabled by default "In macOS Tahoe 26, iOS 26, iPadOS 26, and visionOS 26" ✅[^impl-status]. WebKit's post says WebGPU is shipping in Safari 26.0 for macOS, iOS, iPadOS and visionOS with no condition on the OS version, and that Safari 26.0 is also available on macOS Sequoia and macOS Sonoma ✅[^safari-26]. Both pages are Rank 1 and no page read for this doc says whether WebGPU is on by default in Safari 26 on Sequoia or Sonoma. Test on those systems before promising support.
- ⚖️ open conflict **Deno's `--unstable-webgpu` flag.** Deno's 2.0 Release Candidate post, dated 19 September 2024, says WebGPU APIs no longer require the `--unstable-webgpu` flag ✅[^deno-2rc]. Deno's unstable-flags reference, last updated 2 July 2026, still lists `--unstable-webgpu` and describes it as enabling the WebGPU API in the global scope ✅[^deno-flags]. Both are Rank 1. A lab observation of `navigator.gpu` with and without the flag is recorded in `deno/releases-stability-and-support.md`, and the API surface in `deno/fundamentals/web-platform-apis.md`.
- **A "last updated" date is not a release date.** The 2023-04-26 date on the Chrome 113 post is the page's own date ✅[^chrome-113]. No page read for this doc gives the day Chrome 113 reached the Stable channel, so this doc gives none.
- **"Windows" in the Chrome 113 post means x86/x64.** The post says ChromeOS, macOS and Windows ✅[^chrome-113]; the status page, edited later, narrows Windows to x86/x64 and lists Windows ARM64 as behind a flag ✅[^impl-status].
- **The Chrome 144 post names only Intel on Linux.** It starts the rollout with Intel Gen12+ GPUs and mentions a tentative plan to expand to more devices (AMD, NVIDIA) ✅[^chrome-144]; the status page adds NVIDIA on Wayland at 147 and keeps the others behind a flag ✅[^impl-status]. The two fit: the status page is the later statement.
- **A November 2025 summary is older than the status page.** web.dev's post, published 25 November 2025, lists Android support from Chrome 121 only for Qualcomm and ARM GPUs, Linux support as in progress, and Firefox on macOS Tahoe 26 on ARM64 machines from 145 ✅[^webdev]. The status page of October 2026 adds Intel GPUs on Android, the two Linux rows and Firefox 147 ✅[^impl-status]. The post itself points to the status page for later updates ✅[^webdev].
- **Plans slip.** Mozilla's graphics team wrote in July 2025 that it planned to ship WebGPU on Mac and Linux "in the coming months", and finally on Android ✅[^moz-gfx]; the status page of October 2026 still lists Linux as Nightly only ✅[^impl-status]. Treat an "expects to ship" line as a plan, not a version.
- **"At least until 28 February 2025" is a lower bound that has passed.** Both specifications still carry the sentence in drafts dated November 2026 ✅[^w3c-webgpu][^w3c-wgsl]. It does not say when either becomes a Recommendation.
- **A Candidate Recommendation Draft is not a finished standard.** For the Patent Policy it counts as a Working Draft, and only a Recommendation has received the endorsement of W3C and its Members ✅[^w3c-process]. Cite the stage and the date together.
- **wgpu's README is out of date on the stage.** At tag v30.0.2 it says WebGPU and WGSL are both still in the "Working Draft" phase ✅[^wgpu]. The W3C pages are the Rank 1 source for their own status and say Candidate Recommendation Draft ✅[^w3c-webgpu][^w3c-wgsl]; the README is Rank 1 only for wgpu itself.
- **Node.js core has no WebGPU.** The Node.js issue "Expose WebGPU?" was closed as not planned on 1 May 2023, and a commenter there says whoever wants WebGPU in Node.js should use Dawn's Node.js module, dawn.node ✅[^node-issue]. This is a Rank 6 source: it shows the state of that discussion, not a project policy. The package built from that module is the `webgpu` row of the runtimes table.
- **Bun has no first-party statement here.** A Bun pull request that would have added `navigator.gpu`, closed unmerged as stale on 4 December 2026, says "Bun has no navigator.gpu", and that with the released Bun its WebGPU test file fails at the first line because `navigator.gpu` is undefined ✅[^bun-pr]. This is a Rank 6 source, and the Bun v1.4.5 release page does not mention WebGPU ✅[^bun-145]. Check `typeof navigator.gpu` in the Bun version you run.
- **One observation of the Node.js package.** In a lab run on 2026-12-16, the npm package `webgpu` 0.6.2 under Node.js 24.22.1 on Windows 11 x64 returned an adapter for Intel UHD Graphics on the Direct3D 12 backend ✅[^lab]. That is one machine; it shows the win64 build working there, nothing more.
- **One observation in browsers.** In a lab run on 2026-12-16 on Windows 11 x64 with Intel UHD Graphics, WebGPU worked without flags in Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each on a new profile. Chrome and Edge reported 19 adapter features, 13 WGSL language features, and `adapter.info` vendor `intel` and architecture `gen-9`; Firefox reported 13 features, 3 WGSL language features and empty `adapter.info` strings ✅[^lab-browsers]. The same caution applies: one machine.
- **Edge has no row of its own on the status page.** Its versions follow Chromium's because the page groups them under one heading ✅[^impl-status]; no page read for this doc gives an Edge-specific version for Android or Linux.
- **The Chrome feed shows two version numbers for one milestone.** Both are milestone 159 in the Stable channel on Windows ✅[^chrome-feed]; quote the milestone unless a full build number is needed, and the feed does not say what its `time` field marks.

## Takeaways
- State support as browser + version + OS + GPU, never as a browser name alone. [rule-candidate]
- Before repeating a version from this doc, re-read the Implementation Status wiki and note its "edited" date next to the number. [rule-candidate]
- Cite WebGPU and WGSL as "W3C Candidate Recommendation Draft" with the draft's date, not as "a W3C standard". [rule-candidate]
- Outside a browser, plan on Deno's built-in `navigator.gpu` or the npm `webgpu` package under Node.js, and on no canvas in the latter.
- Treat the two open conflicts (Safari 26 on Sequoia and Sonoma, Deno's flag) as things to test on the target system, not as facts to quote.

## Verification status
- Verified: 106 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `webgpu/support/support-and-webgl2-deep-dive.md` — the deep dive this doc was distilled from.
- `research/webgpu/lab-2026-12-16/README.md` — lab run of 2026-12-16 (`lab.mjs`, output in `out-lab.txt`): npm package `webgpu` 0.6.2 (Dawn bindings for Node.js), Node.js 24.22.1, Windows 11 x64, Intel UHD Graphics on the Direct3D 12 backend. The header table names the adapter the package returned. [^lab]
- `research/webgpu/lab-browsers-2026-12-16/README.md` — browser lab run of 2026-12-16 (`page/lab.js`, `server.mjs`, output in `out-*.json`): Chrome 159.0.8154.59, Edge 159.0.4402.55 and Firefox 162.0.1, each once with a new profile, on Windows 11 x64 with Intel UHD Graphics (Direct3D 12). Its "Environment the pages reported" line gives the feature counts and adapter information. [^lab-browsers]
- [WebGPU, W3C Candidate Recommendation Draft, 16 November 2026](https://www.w3.org/TR/webgpu/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: the WebGPU status line, version links and status-section statements. [^w3c-webgpu]
- [WebGPU Shading Language, W3C Candidate Recommendation Draft, 28 November 2026](https://www.w3.org/TR/WGSL/) — W3C GPU for the Web Working Group, 2026. Rank 1. Backs: the WGSL status line, version links and status-section statements. [^w3c-wgsl]
- [W3C Process Document](https://www.w3.org/policies/process/) — W3C, 2025. Rank 1. Backs: the maturity stages table. [^w3c-process]
- [WebGPU Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) — gpuweb project wiki, 2026. Rank 1. Backs: first default-on versions per platform, flags, engines, the page's edit date. [^impl-status]
- [What's New in WebGPU (Chrome 113)](https://developer.chrome.com/blog/new-in-webgpu-113?hl=en) — Chrome for Developers, 2023. Rank 1. Backs: the first default-on release in Chrome, the page date. [^chrome-113]
- [What's New in WebGPU (Chrome 144)](https://developer.chrome.com/blog/new-in-webgpu-144?hl=en) — Chrome for Developers, 2026. Rank 1. Backs: the Linux rollout and its publication date. [^chrome-144]
- [Chromium Dash: Stable releases for Windows](https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Windows&num=2) — Chromium project, 2026. Rank 1. Backs: the current Chrome Stable milestone and build numbers. [^chrome-feed]
- [Firefox 141.0 release notes](https://www.firefox.com/en-US/firefox/141.0/releasenotes/) — Mozilla, 2025. Rank 1. Backs: the Firefox 141 date, WebGPU on Windows. [^ff-141]
- [Firefox 147.0 release notes](https://www.firefox.com/en-US/firefox/147.0/releasenotes/) — Mozilla, 2026. Rank 1. Backs: the Firefox 147 date, Apple silicon on all supported macOS versions. [^ff-147]
- [Firefox versions (product-details)](https://product-details.mozilla.org/1.0/firefox_versions.json) — Mozilla, 2026. Rank 1. Backs: the current Firefox versions and release dates. [^ff-versions]
- [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) — WebKit, 2025. Rank 1. Backs: WebGPU shipping in Safari 26.0, the post's date, the operating systems Safari 26.0 runs on. [^safari-26]
- [Safari Release Notes (Apple Developer Documentation data)](https://developer.apple.com/tutorials/data/documentation/safari-release-notes.json) — Apple, 2026. Rank 1. Backs: the current Safari version, its build number and release date, and the dates of 27, 27.1 and 27.2. [^safari-notes]
- [dawn-gpu/node-webgpu](https://github.com/dawn-gpu/node-webgpu) — Dawn project, living. Rank 1. Backs: the npm `webgpu` package, its usage, limits and build targets. [^node-webgpu]
- [webgpu, latest version (npm registry)](https://registry.npmjs.org/webgpu/latest) — npm registry record of the Dawn project's package, 2026. Rank 1. Backs: the package's current version. [^npm-webgpu]
- [wgpu README (v30.0.2)](https://github.com/gfx-rs/wgpu/blob/v30.0.2/README.md) — gfx-rs, living. Rank 1. Backs: wgpu's users, its out-of-date "Working Draft" wording. [^wgpu]
- [wgpu, latest release (GitHub API)](https://api.github.com/repos/gfx-rs/wgpu/releases/latest) — gfx-rs, 2026. Rank 1. Backs: the current wgpu release and its date. [^wgpu-latest]
- [GPU (Deno API reference)](https://docs.deno.com/api/web/gpu) — Deno, living. Rank 1. Backs: `navigator.gpu` in Deno, the reference's example. [^deno-gpu]
- [Unstable feature flags](https://docs.deno.com/runtime/reference/cli/unstable_flags/) — Deno, 2026. Rank 1. Backs: the `--unstable-webgpu` listing and the page's update date. [^deno-flags]
- [Deno 2.0 Release Candidate](https://deno.com/blog/v2.0-release-candidate) — Deno, 2024. Rank 1. Backs: WebGPU APIs no longer requiring the flag. [^deno-2rc]
- [Release v2.9.9, denoland/deno](https://github.com/denoland/deno/releases/tag/v2.9.9) — Deno, 2026. Rank 1. Backs: the current Deno release and its date. [^deno-299]
- [Release Bun v1.4.5, oven-sh/bun](https://github.com/oven-sh/bun/releases/tag/bun-v1.4.5) — Bun, 2026. Rank 1. Backs: the current Bun release. [^bun-145]
- [Node.js Releases](https://nodejs.org/en/about/previous-releases) — Node.js project, 2026. Rank 1. Backs: the current Node.js LTS and Alpha versions, the release table. [^node-releases]
- [WebGPU API](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) — MDN Web Docs, living. Rank 3. Backs: the "Limited availability" label. [^mdn-webgpu]
- [WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers) — web.dev, 2025. Rank 4. Backs: Chrome and Edge 113 together, the November 2025 platform state. [^webdev]
- [Shipping WebGPU on Windows in Firefox 141](https://mozillagfx.wordpress.com/2025/07/15/shipping-webgpu-on-windows-in-firefox-141/) — Mozilla Graphics Team, 2025. Rank 4. Backs: Firefox's platform plans of July 2025. [^moz-gfx]
- [Add WebGPU (navigator.gpu) on wgpu-core, oven-sh/bun #42768](https://github.com/oven-sh/bun/pull/42768) — Bun contributors, 2026. Rank 6. Backs: Bun having no `navigator.gpu`, the pull request's closing. [^bun-pr]
- [Expose WebGPU?, nodejs/node #42896](https://github.com/nodejs/node/issues/42896) — Node.js contributors, 2023. Rank 6. Backs: the issue's closing as not planned, the pointer to dawn.node. [^node-issue]

## Related
- `webgpu/support/detect-support-and-fall-back.md` — the detection and fallback code that this table makes necessary.
- `webgpu/support/webgpu-vs-webgl2.md` — what changes when a WebGL 2 renderer is ported.
- `webgpu/model/` — the adapter and device that a support check requests; limits and features.
- `webgpu/resources-and-pipelines/`, `webgpu/wgsl/`, `webgpu/compute-and-performance/` — what to build once WebGPU is available.
- `webgpu/best-practices.md` — the topic's rules of thumb.
- `deno/releases-stability-and-support.md` — Deno's unstable flags, including `--unstable-webgpu`, and a lab observation of `navigator.gpu`.
- `deno/fundamentals/web-platform-apis.md` — the web APIs Deno exposes, including `navigator.gpu` and `OffscreenCanvas`.
- `threejs/`, `babylonjs/` — engines that choose between WebGPU and WebGL 2 for you.
