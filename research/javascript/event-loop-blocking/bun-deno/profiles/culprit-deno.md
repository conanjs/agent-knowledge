# CPU Profile

| Duration | Samples | Interval | Functions |
| --- | --- | --- | --- |
| 730.38ms | 646 | 1000us | 58 |

**Top 10:** `checksumAll` 96.5%, `op_now` 0.6%, `loadExtScript` 0.6%, `processTimers` 0.4%, `dispatchEvent` 0.2%, `get` 0.2%, `enabledHooksExist` 0.2%, `listOnTimeout` 0.2%, `L_remove` 0.2%, `SafeRegExp` 0.2%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
| ---: | ---: | ---: | ---: | --- | --- |
| 96.5% | 496.00ms | 96.9% | 498.00ms | `checksumAll` | bun-deno/culprit.mjs:7 |
| 0.6% | 3.00ms | 0.6% | 3.00ms | `op_now` | [native code] |
| 0.6% | 3.00ms | 0.8% | 4.00ms | `loadExtScript` | ext:core/01_core.js:986 |
| 0.4% | 2.00ms | 98.4% | 506.00ms | `processTimers` | ext:core/02_timers.js:235 |
| 0.2% | 1.00ms | 0.4% | 2.00ms | `dispatchEvent` | ext:deno_web/02_event.js:1 |
| 0.2% | 1.00ms | 1.0% | 5.00ms | `get` | ext:core/01_core.js:882 |
| 0.2% | 1.00ms | 0.2% | 1.00ms | `enabledHooksExist` | internal/async_hooks.ts:1 |
| 0.2% | 1.00ms | 98.1% | 504.00ms | `listOnTimeout` | ext:core/02_timers.js:270 |
| 0.2% | 1.00ms | 0.2% | 1.00ms | `L_remove` | ext:core/02_timers.js:38 |
| 0.2% | 1.00ms | 0.2% | 1.00ms | `SafeRegExp` | ext:core/00_primordials.js:492 |
| 0.2% | 1.00ms | 98.6% | 507.00ms | `__processTimers` | ext:core/01_core.js:447 |
| 0.2% | 1.00ms | 97.7% | 502.00ms | `invokeCallback` | internal/timers.mjs:4 |
| 0.2% | 1.00ms | 97.1% | 499.00ms | `handleReport` | bun-deno/culprit.mjs:13 |
| 0.2% | 1.00ms | 0.2% | 1.00ms | `assertBranded` | ext:deno_webidl/00_webidl.js:1 |
| 0.0% | 0.00ms | 0.2% | 1.00ms | `Timeout` | internal/timers.mjs:1 |
| 0.0% | 0.00ms | 0.8% | 4.00ms | `op_lazy_load_esm` | [native code] |
| 0.0% | 0.00ms | 0.8% | 4.00ms | `op_load_ext_script` | [native code] |
| 0.0% | 0.00ms | 0.6% | 3.00ms | `now` | ext:deno_web/15_performance.js:1 |
| 0.0% | 0.00ms | 1.0% | 5.00ms | `startHeartbeat` | lib/probe.mjs:49 |
| 0.0% | 0.00ms | 0.2% | 1.00ms | `setTimeout` | ext:deno_node/timers.ts:1 |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
| ---: | ---: | ---: | ---: | --- | --- |
| 1.0% | 5.00ms | 0.0% | 0.00ms | `(anonymous)` | bun-deno/culprit.mjs:1 |
| 1.0% | 5.00ms | 0.0% | 0.00ms |   `startHeartbeat` | lib/probe.mjs:49 |
| 0.2% | 1.00ms | 0.0% | 0.00ms |     `now` | ext:deno_web/15_performance.js:1 |
| 0.2% | 1.00ms | 0.0% | 0.00ms |       `now` | ext:deno_web/15_performance.js:1 |
| 0.2% | 1.00ms | 0.2% | 1.00ms |         `op_now` | [native code] |
| 0.8% | 4.00ms | 0.0% | 0.00ms |     `get` | ext:core/01_core.js:882 |
| 0.8% | 4.00ms | 0.0% | 0.00ms |       `lazyLoad` | ext:core/01_core.js:961 |
| 0.8% | 4.00ms | 0.0% | 0.00ms |         `op_lazy_load_esm` | [native code] |
| 0.8% | 4.00ms | 0.0% | 0.00ms |           `(anonymous)` | node:timers:1 |
| 0.8% | 4.00ms | 0.0% | 0.00ms |             `loadExtScript` | ext:core/01_core.js:986 |
| 20.8% | 107.00ms | 0.2% | 1.00ms | `__processTimers` | ext:core/01_core.js:447 |
| 20.6% | 106.00ms | 0.4% | 2.00ms |   `processTimers` | ext:core/02_timers.js:235 |
| 20.2% | 104.00ms | 0.2% | 1.00ms |     `listOnTimeout` | ext:core/02_timers.js:270 |
| 19.8% | 102.00ms | 0.0% | 0.00ms |       `cb` | internal/timers.mjs:4 |
| 19.8% | 102.00ms | 0.2% | 1.00ms |         `invokeCallback` | internal/timers.mjs:4 |
| 0.4% | 2.00ms | 0.0% | 0.00ms |           `tick` | lib/probe.mjs:52 |
| 0.2% | 1.00ms | 0.0% | 0.00ms |             `setTimeout` | ext:deno_node/timers.ts:1 |
| 0.2% | 1.00ms | 0.2% | 1.00ms |             `get` | ext:core/01_core.js:882 |
| 19.3% | 99.00ms | 0.0% | 0.00ms |           `(anonymous)` | bun-deno/culprit.mjs:18 |
| 19.3% | 99.00ms | 0.2% | 1.00ms |             `handleReport` | bun-deno/culprit.mjs:13 |
| 0.2% | 1.00ms | 0.2% | 1.00ms |       `L_remove` | ext:core/02_timers.js:38 |
| 0.2% | 1.00ms | 0.0% | 0.00ms | `dispatchLoadEvent` | js/99_main.js:1 |
| 0.2% | 1.00ms | 0.2% | 1.00ms |   `dispatchEvent` | ext:deno_web/02_event.js:1 |
| 0.0% | 0.00ms | 0.0% | 0.00ms |     `assertBranded` | ext:deno_webidl/00_webidl.js:1 |

## Function Details

### `checksumAll`
bun-deno/culprit.mjs:7 | Self: 96.5% (496.00ms) | Total: 96.9% (498.00ms) | Samples: 498

### `op_now`
[native code] | Self: 0.6% (3.00ms) | Total: 0.6% (3.00ms) | Samples: 3

### `loadExtScript`
ext:core/01_core.js:986 | Self: 0.6% (3.00ms) | Total: 0.8% (4.00ms) | Samples: 4

### `processTimers`
ext:core/02_timers.js:235 | Self: 0.4% (2.00ms) | Total: 98.4% (506.00ms) | Samples: 506

### `dispatchEvent`
ext:deno_web/02_event.js:1 | Self: 0.2% (1.00ms) | Total: 0.4% (2.00ms) | Samples: 2

### `get`
ext:core/01_core.js:882 | Self: 0.2% (1.00ms) | Total: 1.0% (5.00ms) | Samples: 5

### `enabledHooksExist`
internal/async_hooks.ts:1 | Self: 0.2% (1.00ms) | Total: 0.2% (1.00ms) | Samples: 1

### `listOnTimeout`
ext:core/02_timers.js:270 | Self: 0.2% (1.00ms) | Total: 98.1% (504.00ms) | Samples: 504

### `L_remove`
ext:core/02_timers.js:38 | Self: 0.2% (1.00ms) | Total: 0.2% (1.00ms) | Samples: 1

### `SafeRegExp`
ext:core/00_primordials.js:492 | Self: 0.2% (1.00ms) | Total: 0.2% (1.00ms) | Samples: 1

