---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Docs only (none of these crates was built in a lab): versions read on docs.rs on 2026-12-12: tauri 2.13.0, egui 0.38.0, eframe 0.38.0, bevy 0.20.1, wasm-bindgen 0.2.130, leptos 0.8.23, dioxus 0.7.10, embassy-executor 0.10.0", "Official guides read on 2026-12-12: Tauri v2 docs, the wasm-bindgen Guide, the Leptos README"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, gui, tauri, egui, bevy, ecs, wasm, wasm-bindgen, leptos, dioxus, embedded, embassy, no-std]
ranked-sources: true
---

# Rust GUI, WebAssembly and embedded frameworks

## Summary
**TL;DR:** Outside backend servers, Rust's framework ecosystem splits cleanly by target and rendering model. For desktop and mobile apps, `tauri` v2 pairs a Rust backend with the OS's native webview and declarative capability permissions ✅[^tauri], `egui` draws immediate-mode UIs every frame for tools and overlays ✅[^egui], and `bevy` drives 2D/3D games and simulations with a parallel Entity-Component-System (ECS) ✅[^bevy]. In the browser, `wasm-bindgen` bridges Rust and JavaScript across WebAssembly linear memory ✅[^wasm-bindgen], powering `leptos` (fine-grained reactive signals, no Virtual DOM, SSR) and `dioxus` (`rsx!` and signals across web, desktop and mobile) ✅[^leptos] ✅[^leptos-readme] ✅[^dioxus]. On bare-metal microcontrollers, `embassy` brings zero-allocation `async`/`await` to `no_std`, sleeping the CPU between hardware interrupts ✅[^embassy]. Nothing in this doc was built or run in a lab: every claim comes from the crates' docs and official guides as read on 2026-12-12 (versions in `applies-to`).
**Use this when:** you choose a Rust UI, web-frontend, game or embedded async framework, or need the architectural model behind `tauri`, `egui`, `bevy`, `wasm-bindgen`, `leptos`, `dioxus` or `embassy`.
**Not this doc:** bare `#![no_std]`, `core`/`alloc`, panic handlers and raw `wasm32-unknown-unknown` binary sizes → [no-std-embedded-and-webassembly.md](no-std-embedded-and-webassembly.md); terminal UIs (`ratatui`) → [cli-tui-and-configuration.md](cli-tui-and-configuration.md).

## Problem
Choosing a Rust client or embedded framework by popularity alone leads to architecture mismatches: putting a heavy retained DOM tree into an immediate-mode tool (`egui`) or vice versa, paying per-call JS ↔ WASM string copy overhead across `wasm-bindgen` in tight loops, shipping an Electron-style security model when `tauri` v2 scopes plugin permissions per window through capability files, or spinning busy-loops on a microcontroller when `embassy` could sleep in microamps.

## Mental model
**Analogy:** `tauri` is an embassy building where the web frontend sits in the reception lobby (OS webview) and must show a security pass (v2 capability) to request work from the Rust staff behind the glass (IPC). `egui` is a flipbook artist who redraws the entire page from current state on every frame. `bevy` is a factory floor where parts (Components) sit in contiguous bins and independent crews (Systems) process non-overlapping bins in parallel. `embassy` is a microcontroller receptionist who naps (`WFE` on Cortex-M) until a hardware interrupt rings the bell (`Waker`) and wakes the exact `async` task waiting on that pin or timer.

**Artifact:** the four core programming models side by side ✅[^tauri] ✅[^egui] ✅[^bevy] ✅[^embassy]:
```rust
// 1. Tauri v2 IPC command (Rust backend called from OS webview)
#[tauri::command]
fn greet(name: &str) -> String { format!("Hello, {name}!") }

// 2. egui immediate-mode frame closure (state lives in your struct, UI redrawn each frame)
ui.heading("Inspector");
if ui.button("Reset").clicked() { self.count = 0; }

// 3. Bevy ECS system (scheduler runs disjoint Queries in parallel automatically)
fn move_units(time: Res<Time>, mut query: Query<(&Velocity, &mut Transform)>) {
    for (v, mut tf) in &mut query { tf.translation += v.0 * time.delta_secs(); }
}

// 4. Embassy zero-alloc no_std async task (statically allocated, interrupt-woken)
#[embassy_executor::task]
async fn blink(mut led: Output<'static>) {
    loop { led.toggle(); Timer::after_millis(500).await; }
}
```

## How it works

### 1. Desktop & native UI: `tauri`, `egui` and `bevy`
- **`tauri` (v2):** runs a Rust core process hosting the OS's own webview (`WebView2` on Windows, `WKWebView` on macOS/iOS, `webkit2gtk` on Linux) instead of bundling a browser engine, which keeps binaries small ✅[^tauri] ✅[^tauri-webview]. Frontend code invokes Rust functions via `#[tauri::command]` IPC (arguments deserialized with `serde`; `Channel`s for streaming, including raw bytes) ✅[^tauri-ipc], and v2's **capabilities** grant or deny permissions per window or webview ✅[^tauri-v2]. By default every command the app itself registers is allowed for all windows; restricting them needs `AppManifest::commands` in `build.rs` ✅[^tauri-v2].
- **`egui`:** an immediate-mode GUI library (`egui` + `eframe` runner) that lays out and renders widgets directly from application state on every frame ✅[^egui]. Because there is no retained widget tree to synchronize, state cannot drift out of sync with UI, and the same Rust code compiles to native desktop and WebAssembly ✅[^egui].
- **`bevy`:** a modular, data-driven game and simulation engine built on an **Entity-Component-System (ECS)** (`World`, `Component`, `Resource`, `Query`, `System`) ✅[^bevy]. Systems declare exact read/write component access in their function signatures so Bevy's scheduler runs non-conflicting systems across CPU threads without manual locking ✅[^bevy].

### 2. WebAssembly & Rust web frontends: `wasm-bindgen`, `leptos` and `dioxus`
- **`wasm-bindgen`:** bridges `wasm32-unknown-unknown` modules and JavaScript by generating JS glue and TypeScript bindings for `#[wasm_bindgen]` functions and structs, alongside raw browser/JS bindings in `web-sys` and `js-sys` ✅[^wasm-bindgen]. A `&str` argument is copied between the JavaScript heap and Wasm linear memory (JS→Rust converts UTF-16 to UTF-8 with `TextEncoder`) ✅[^wasm-bindgen-str], while JS objects stay on the JS side behind `JsValue` handles ✅[^wasm-bindgen].
- **`leptos`:** a full-stack Rust web framework built on **fine-grained reactive signals** rather than a Virtual DOM: components run once and create real DOM nodes, and a changed signal can update a single text node ✅[^leptos] ✅[^leptos-readme]. Supports client-side WASM rendering, server-side rendering (SSR) with hydration, and `#[server]` RPC functions sharing Rust types between server and browser ✅[^leptos].
- **`dioxus`:** a portable UI framework using the `rsx!` macro and signals-based state (its docs compare it with React, Solid and Svelte) that targets web, desktop, mobile and more from one codebase ✅[^dioxus].

### 3. Async embedded (`no_std`): `embassy`
- Traditional `no_std` embedded code uses blocking polls, raw interrupts with global statics, or a preemptive RTOS paying a separate stack per thread.
- **`embassy`** compiles each `#[embassy_executor::task]` `async fn` into a statically allocated state machine (no heap allocator required) and polls tasks cooperatively when hardware peripheral interrupts wake their `Waker` ✅[^embassy].
- When no task is ready, the CPU sleeps until an interrupt or event wakes it (`WFE`/`SEV` for the Cortex-M thread executor, NVIC interrupts for the interrupt executor; `WFI` on RISC-V and AVR) ✅[^embassy]. Async HALs (`embassy-stm32`, `embassy-nrf`, `embassy-rp`), `embassy-time` (timers) and `embassy-net` (async TCP/IP) complete the stack ✅[^embassy].

## Worked example
Choosing a framework for five concrete client/device targets:

| Target product | Best-fit framework | Why it fits |
|---|---|---|
| Cross-platform desktop app with rich CSS/web UI and native OS access | `tauri` v2 (+ web or Rust frontend) | Reuses OS webview for small binaries, Rust backend for heavy logic, v2 capabilities for least-privilege plugin access ✅[^tauri-webview] ✅[^tauri-v2] |
| Engineering tool, debugger overlay or cross-platform inspector | `egui` (`eframe`) | Immediate mode eliminates UI/state sync boilerplate and targets native + WASM identically ✅[^egui] |
| 2D/3D game, CAD viewport or multi-agent simulation | `bevy` | Data-oriented ECS automatically parallelizes systems and cleanly separates simulation data from rendering ✅[^bevy] |
| Full-stack Rust web app sharing domain validation & SSR | `leptos` (or `dioxus`) | Fine-grained signals (`leptos`) or multi-platform `rsx!` (`dioxus`) with shared Rust types across server and WASM ✅[^leptos] ✅[^dioxus] |
| Battery-powered Cortex-M sensor node with BLE/TCP and timers | `embassy` | Zero-alloc static `async` tasks sleep the MCU between interrupts without RTOS stack overhead ✅[^embassy] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Passing thousands of small strings per frame across `wasm-bindgen` | Noticeable JS ↔ WASM marshaling overhead | Each string is copied between the JS heap and linear memory, with UTF-16 → UTF-8 conversion on the way in ✅[^wasm-bindgen-str]; batch work in WASM or pass typed-array views |
| `tauri` v2 frontend calling a plugin command whose permission no capability grants to that window | Call is rejected at the IPC boundary | Capabilities decide which permissions each window or webview gets ✅[^tauri-v2]. The app's own `#[tauri::command]`s are allowed for all windows by default unless restricted with `AppManifest::commands` ✅[^tauri-v2] |
| Complex text layout, OS-native accessibility or RTL styling in `egui` | Harder than HTML/CSS or native toolkits | Immediate-mode custom rendering trades OS-native widgets and full browser layout engines for simplicity (a design trade-off; the egui docs only list immediate-mode artifacts such as windows sizing themselves on the next frame ✅[^egui]) |
| Spawning more instances of a task than its `pool_size` in `embassy` | Spawning fails at runtime with `SpawnError` ("Too many instances of this task are already running"); only a pool that does not fit in RAM is caught at build time, by the linker | `#[embassy_executor::task]` allocates task slots statically (`pool_size` defaults to 1) to stay heap-free in `no_std` ✅[^embassy] |
| Shipping a debug WASM bundle from `leptos` / `dioxus` / `wasm-bindgen` | Multi-megabyte `.wasm` download | Release profile (`opt-level = "z"`, `lto = true`) plus `wasm-opt` are needed to shrink WASM binaries (`rust/ecosystem/no-std-embedded-and-webassembly.md`) ✅[^wasm-bindgen] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `tauri` v2 | Small binaries, full HTML/CSS ecosystem, per-window capability permissions ✅[^tauri-webview] ✅[^tauri-v2] | Webview engine differs across OSes (WebView2 vs WebKit); IPC boundary between JS and Rust |
| `egui` | Single-language Rust, zero retained-state bugs, runs natively and in WASM ✅[^egui] | Non-native look and feel; less suited to complex document/CSS layouts |
| `bevy` | Automatic ECS parallelism, modular plugins, pure Rust ✅[^bevy] | Rapidly evolving APIs across minor releases; steeper paradigm shift than OOP engines |
| `leptos` vs `dioxus` | `leptos`: fine-grained DOM updates without VDOM ✅[^leptos-readme]; `dioxus`: one codebase across web, desktop and mobile ✅[^dioxus] | WASM initial download size and Rust compile times compared to lightweight JS frontends |
| `embassy` | Cooperative `async`/`await` on microcontrollers with zero heap and low power sleep ✅[^embassy] | Static task counts (`pool_size`); cooperative tasks must not busy-block the executor |

## Takeaways
- Use `tauri` v2 for web-UI desktop/mobile apps with least-privilege capabilities, `egui` for developer tools and overlays, and `bevy` for ECS-driven games or simulations ✅[^tauri-v2] ✅[^egui] ✅[^bevy].
- Minimize fine-grained string chatter across `wasm-bindgen` boundaries and optimize release WASM bundles (`opt-level`, LTO, `wasm-opt`) ✅[^wasm-bindgen]. [rule-candidate]
- Choose `leptos` when fine-grained browser signal reactivity and SSR are primary, and `dioxus` when sharing one `rsx!` component tree across web, desktop and mobile ✅[^leptos] ✅[^dioxus].
- Use `embassy` on `no_std` microcontrollers to replace manual interrupt state machines and busy-loops with statically allocated, interrupt-woken `async` tasks ✅[^embassy].

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- [tauri](https://docs.rs/tauri/) — docs.rs (2.13.0 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §1. [^tauri]
- [Capabilities](https://v2.tauri.app/security/capabilities/) — Tauri v2 docs, Tauri Programme, living. Rank 1. Backs: Summary, How it works §1, Worked example, Edge cases, Trade-offs, Takeaways (per-window permissions; app commands allowed by default unless `AppManifest::commands` restricts them). [^tauri-v2]
- [Webview Versions](https://v2.tauri.app/reference/webview-versions/) — Tauri v2 docs, Tauri Programme, living. Rank 1. Backs: How it works §1, Worked example, Trade-offs (WebView2, WKWebView, webkit2gtk). [^tauri-webview]
- [Calling Rust from the Frontend](https://v2.tauri.app/develop/calling-rust/) — Tauri v2 docs, Tauri Programme, living. Rank 1. Backs: How it works §1 (commands, `serde` arguments, channels). [^tauri-ipc]
- [egui](https://docs.rs/egui/) — docs.rs (0.38.0 on 2026-12-12; eframe 0.38.0), living. Rank 1. Backs: Summary, Artifact, How it works §1, Worked example, Edge cases, Trade-offs, Takeaways. [^egui]
- [bevy](https://docs.rs/bevy/) — docs.rs (0.20.1 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §1, Worked example, Trade-offs, Takeaways. [^bevy]
- [wasm-bindgen](https://docs.rs/wasm-bindgen/) — docs.rs (0.2.130 on 2026-12-12; js-sys and web-sys 0.3.107), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Takeaways. [^wasm-bindgen]
- [str](https://wasm-bindgen.github.io/wasm-bindgen/reference/types/str.html) — The wasm-bindgen Guide, wasm-bindgen project, living. Rank 1. Backs: How it works §2, Edge cases (strings copied between the JS heap and linear memory; UTF-16 → UTF-8). [^wasm-bindgen-str]
- [leptos](https://docs.rs/leptos/) — docs.rs (0.8.23 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §2, Worked example, Trade-offs, Takeaways. [^leptos]
- [Leptos README](https://github.com/leptos-rs/leptos) — Leptos project, living. Rank 1. Backs: How it works §2 (components run once and create real DOM nodes; no virtual DOM overhead). [^leptos-readme]
- [dioxus](https://docs.rs/dioxus/) — docs.rs (0.7.10 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §2, Worked example, Trade-offs, Takeaways. [^dioxus]
- [embassy-executor](https://docs.rs/embassy-executor/) — docs.rs (0.10.0 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §3, Worked example, Edge cases, Trade-offs, Takeaways. [^embassy]

## Related
- [no-std-embedded-and-webassembly.md](no-std-embedded-and-webassembly.md) — `core`/`alloc`, `#![no_std]`, Cortex-M and `wasm32-unknown-unknown` foundations.
- [cli-tui-and-configuration.md](cli-tui-and-configuration.md) — terminal UIs with `ratatui`.
- [crate-landscape-reference.md](crate-landscape-reference.md) — full Rust ecosystem selection matrix.
