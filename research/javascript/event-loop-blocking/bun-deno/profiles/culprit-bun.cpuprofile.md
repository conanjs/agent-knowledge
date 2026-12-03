# CPU Profile

| Duration | Samples | Interval | Functions |
|----------|---------|----------|----------|
| 725.9ms | 289 | 1.0ms | 7 |

**Top 10:** `checksumAll` 56.6%, `stringify` 28.1%, `push` 15.2%

## Hot Functions (Self Time)

| Self% | Self | Total% | Total | Function | Location |
|------:|-----:|-------:|------:|----------|----------|
| 56.6% | 410.8ms | 56.6% | 410.8ms | `checksumAll` | `/lab/bun-deno/culprit.mjs:10` |
| 28.1% | 204.0ms | 28.1% | 204.0ms | `stringify` | `[native code]` |
| 15.2% | 110.9ms | 15.2% | 110.9ms | `push` | `[native code]` |

## Call Tree (Total Time)

| Total% | Total | Self% | Self | Function | Location |
|-------:|------:|------:|-----:|----------|----------|
| 56.6% | 410.8ms | 0.0% | 0us | `(anonymous)` | `/lab/bun-deno/culprit.mjs:18` |
| 56.6% | 410.8ms | 56.6% | 410.8ms | `checksumAll` | `/lab/bun-deno/culprit.mjs:10` |
| 28.1% | 204.0ms | 0.0% | 0us | `(module)` | `/lab/bun-deno/culprit.mjs:21` |
| 28.1% | 204.0ms | 28.1% | 204.0ms | `stringify` | `[native code]` |
| 28.1% | 204.0ms | 0.0% | 0us | `emit` | `/lab/lib/probe.mjs:83` |
| 15.2% | 110.9ms | 15.2% | 110.9ms | `push` | `[native code]` |
| 15.2% | 110.9ms | 0.0% | 0us | `tick` | `/lab/lib/probe.mjs:54` |

## Function Details

### `checksumAll`
`/lab/bun-deno/culprit.mjs:10` | Self: 56.6% (410.8ms) | Total: 56.6% (410.8ms) | Samples: 287

**Called by:**
- `(anonymous)` (287)

### `stringify`
`[native code]` | Self: 28.1% (204.0ms) | Total: 28.1% (204.0ms) | Samples: 1

**Called by:**
- `emit` (1)

### `push`
`[native code]` | Self: 15.2% (110.9ms) | Total: 15.2% (110.9ms) | Samples: 1

**Called by:**
- `tick` (1)

### `(anonymous)`
`/lab/bun-deno/culprit.mjs:18` | Self: 0.0% (0us) | Total: 56.6% (410.8ms) | Samples: 0

**Calls:**
- `checksumAll` (287)

### `(module)`
`/lab/bun-deno/culprit.mjs:21` | Self: 0.0% (0us) | Total: 28.1% (204.0ms) | Samples: 0

**Calls:**
- `emit` (1)

### `tick`
`/lab/lib/probe.mjs:54` | Self: 0.0% (0us) | Total: 15.2% (110.9ms) | Samples: 0

**Calls:**
- `push` (1)

### `emit`
`/lab/lib/probe.mjs:83` | Self: 0.0% (0us) | Total: 28.1% (204.0ms) | Samples: 0

**Called by:**
- `(module)` (1)

**Calls:**
- `stringify` (1)

## Files

| Self% | Self | File |
|------:|-----:|------|
| 56.6% | 410.8ms | `/lab/bun-deno/culprit.mjs` |
| 43.3% | 314.9ms | `[native code]` |
