---
schema: topic-index/v1
kind: subtopic
topic: webgpu/model
last-updated: 2026-12-16
---

# WebGPU model and validation

The objects a WebGPU program starts from (adapter, device, queue), the limits and features that gate them, how the API sits on Direct3D 12, Metal and Vulkan, and how errors are validated and reported: timelines, error scopes, device loss. Not covered: the resources and pipelines created from a device (see `webgpu/resources-and-pipelines/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [adapter-device-and-queue.md](adapter-device-and-queue.md) | concept | `navigator.gpu`, `requestAdapter()` and when it gives `null`, one device per adapter and the "consumed" and "expired" states, the device as owner, the queue, and how Dawn maps the API onto Direct3D 12, Metal and Vulkan | verified |
| [limits-and-features.md](limits-and-features.md) | reference | The two limit classes, all 36 limits with their defaults, the feature names and dependencies, feature levels, how a device's capabilities are computed, and the `requiredFeatures`/`requiredLimits` rules of `requestDevice()` | verified |
| [validation-timelines-and-errors.md](validation-timelines-and-errors.md) | concept | Why every call is validated, the content, device and queue timelines, invalid objects and contagious invalidity, the three error types, error scopes, `uncapturederror`, and the points where sources disagree | verified |
| [device-loss-and-recovery.md](device-loss-and-recovery.md) | concept | `device.lost` and its two reasons, what `destroy()` does, why calls appear to succeed after a loss, adapter expiry, and recovery from a new adapter | verified |
| [model-and-validation-deep-dive.md](model-and-validation-deep-dive.md) | deep-dive | The device model end to end: adapters, devices, timelines, validation, security and privacy design, errors and device loss, with source conflicts; synthesized into the four docs above | verified |

## References
- [WebGPU](https://www.w3.org/TR/webgpu/) — W3C, 2026. Backs: subtopic scope.

## Related
- `webgpu/learning-path.md` — where this subtopic sits in the reading order.
