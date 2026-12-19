---
schema: knowledge-doc/v1
type: concept
topic: gcp
status: verified
applies-to: ["Google Cloud Pub/Sub (pull and streaming pull subscriptions)", "Redis Pub/Sub (channels)"]
last-verified: 2026-12-17
last-updated: 2026-12-18
tags: [pubsub, redis, fan-out, competing-consumers, at-least-once, kubernetes, replicas]
---

# Pub/Sub topics, subscriptions and replicas: who receives a message

## Summary
**TL;DR:** In Google Cloud Pub/Sub a client never reads a topic; it reads a subscription. Each subscription gets every message, but clients that share one subscription split the messages between them. Redis Pub/Sub has no subscriptions: every client on a channel gets every message, and nothing is stored.
**Use this when:** several replicas (pods) of one service consume a Pub/Sub topic and each replica must react to every message, or when someone expects Google Cloud Pub/Sub to behave like Redis Pub/Sub.
**Not this doc:** ordering keys, exactly-once delivery and dead-letter topics (see the Pub/Sub docs).

## Problem
A service runs 3 pods behind one subscription. A browser holds a long-lived connection (for example Server-Sent Events) to pod A. A message about that browser's data arrives at pod C, and the browser hears nothing. The team expected "everyone who subscribes to the topic gets the message", which is true for Redis Pub/Sub but not for pods sharing one Google Cloud Pub/Sub subscription.

## Mental model
**Analogy:** a topic is a radio station. A subscription is a mailbox that records the station. Every mailbox gets a full copy of the broadcast. People who share one mailbox take letters out of it, so each letter is read by one person. Redis Pub/Sub is a loudspeaker: everyone standing in the room hears every word, and anyone outside the room misses it for good.
**Artifact:**
```text
Topic T ──► subscription S1 ──► pod A ┐
        │                    ──► pod B ├─ split: each message goes to one of A, B, C
        │                    ──► pod C ┘
        └─► subscription S2 ──► service X   (gets its own copy of every message)

Redis channel ch ──► pod A, pod B, pod C   (each gets every message; nothing stored)
```

## How it works
1. A Google Cloud Pub/Sub subscriber receives messages through a subscription attached to the topic, not from the topic itself ✅[^1]
2. When a topic has several subscriptions, each subscription receives a copy of every message (fan-out) ✅[^2]
3. When several subscriber clients pull from the same subscription, each gets a subset of the messages and no two get the same subset (load balancing) ✅[^2]
4. While a message is outstanding to one subscriber, Pub/Sub does not try to deliver it to another subscriber on the same subscription; after the acknowledgement deadline passes it can be delivered again ✅[^2]
5. Delivery is at least once by default, so any message can be delivered more than once ✅[^1]
6. A subscription with no subscriber activity expires after 31 days by default ✅[^1]
7. In Redis Pub/Sub, a message published to a channel is pushed to all clients subscribed to it ✅[^3]
8. Redis Pub/Sub delivers at most once: a subscriber that cannot handle the message loses it for good ✅[^3]

## Worked example
A payment service publishes message M about order `B-1001` to topic `PAYMENT_CREATED`. A watcher service runs pods A, B and C on one subscription `PAYMENT_CREATED-sub`. The browser that cares about `B-1001` is connected to pod A.

| Step | One shared subscription + Redis fan-out | One subscription per pod |
|---|---|---|
| 1 | Pub/Sub gives M to one pod, say C | Pub/Sub gives a copy of M to A, B and C |
| 2 | C checks a Redis key `msg:{M.id}`; not seen | Each pod looks up `B-1001` in its own memory |
| 3 | C publishes M on Redis channel `watch-events` | A finds the browser and sends the event |
| 4 | A, B and C all receive it from Redis; only A holds `B-1001`, so A sends the event | B and C ignore it |
| 5 | C sets `msg:{M.id}` with a 24 h expiry, then acks M | Each pod acks its own copy |

If the Redis publish in step 3 fails, C nacks M and Pub/Sub delivers it again, maybe to another pod.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two pods handle the same redelivered message at once | The event is published twice | At-least-once delivery; make the final consumer drop duplicates by message id |
| The pod holding the browser is disconnected from Redis at publish time | That pod misses the event | Redis Pub/Sub stores nothing (at most once); keep a fallback such as polling |
| One subscription per pod, pod deleted by autoscaling or a deploy | Its subscription is left behind and keeps collecting messages | Subscriptions outlive clients; the default expiry is 31 days of inactivity |
| The topic is in another team's project | Every new subscription per pod is attached to a topic that team owns | Agree the naming and clean-up with the topic owner first |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| One shared subscription + Redis fan-out | One fixed subscription; no lifecycle per pod | Needs Redis; a dedupe key; at-most-once on the Redis hop |
| One subscription per pod | No Redis hop; every pod sees every message | Create and delete subscriptions with pods; access agreed with the topic owner; leftover subscriptions |

## Takeaways
- Replicas sharing one subscription compete for messages; they do not each get a copy. [rule-candidate]
- When every replica must react, either fan out after receiving (Redis, another topic) or give each replica its own subscription.
- Drop duplicates by message id at the last hop, because Pub/Sub delivers at least once.

## Verification status
- Verified: 8 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- [Pub/Sub subscription overview](https://cloud.google.com/pubsub/docs/subscription-overview) — Google Cloud, living, checked 2026-12-17. Backs: a subscription is needed to receive messages, at-least-once delivery, redelivery, default 31-day expiry. [^1]
- [Pub/Sub basics](https://cloud.google.com/pubsub/docs/pubsub-basics) — Google Cloud, living, checked 2026-12-17. Backs: each subscription receives a copy (fan-out), the load-balanced pattern where no two subscribers get the same subset, outstanding messages not sent to another subscriber. [^2]
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living, checked 2026-12-17. Backs: messages pushed to all subscribed clients, at-most-once delivery. [^3]

[^1]: https://cloud.google.com/pubsub/docs/subscription-overview
[^2]: https://cloud.google.com/pubsub/docs/pubsub-basics
[^3]: https://redis.io/docs/latest/develop/pubsub/

## Related
- [../software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md) — at-least-once vs at-most-once, ack/nack, and whether a dedupe key is worth it
- [storage-copy-preconditions.md](storage-copy-preconditions.md) — another Google Cloud service whose default behaviour surprises callers
