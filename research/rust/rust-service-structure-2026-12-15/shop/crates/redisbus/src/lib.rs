//! redisbus: Redis used as a message broker. Carries text payloads; it does
//! not know what an order is.
//!
//! Two different Redis features with different delivery guarantees:
//! - Pub/Sub (`publish`, `subscribe`): a message goes to whoever is connected
//!   at that moment and is not stored.
//! - Streams with a consumer group (`append`, `read_new`, `read_pending`,
//!   `ack`): entries are stored; an entry read by a consumer stays in the
//!   group's pending list until that consumer acknowledges it.
use futures_util::StreamExt;
use redis::aio::{MultiplexedConnection, PubSub};
use redis::streams::{StreamReadOptions, StreamReadReply};

/// What this crate reads from the environment (prefix `REDIS_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    pub url: String,
    pub stream: String,
    pub group: String,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let url: Option<String> = r.required("REDIS_URL");
        r.check("REDIS_URL", url.as_ref().is_none_or(|u| u.starts_with("redis://")), "a redis:// URL");
        let stream = r.or_default("REDIS_STREAM", "shop.events".to_owned());
        let group = r.or_default("REDIS_GROUP", "payments".to_owned());
        Some(Self {
            url: url?,
            stream: stream?,
            group: group?,
        })
    }
}

pub type Error = redis::RedisError;

/// One stream entry handed to a consumer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Delivery {
    pub id: String,
    pub payload: String,
}

pub struct Bus {
    client: redis::Client,
    con: MultiplexedConnection,
}

impl Bus {
    pub async fn connect(url: &str) -> Result<Self, Error> {
        let client = redis::Client::open(url)?;
        let con = client.get_multiplexed_async_connection().await?;
        Ok(Self { client, con })
    }

    // ---- Pub/Sub ------------------------------------------------------------

    /// PUBLISH. Returns how many subscribers received the message.
    pub async fn publish(&mut self, channel: &str, payload: &str) -> Result<i64, Error> {
        redis::cmd("PUBLISH").arg(channel).arg(payload).query_async(&mut self.con).await
    }

    /// SUBSCRIBE on a connection of its own.
    pub async fn subscribe(&self, channel: &str) -> Result<Subscription, Error> {
        let mut pubsub = self.client.get_async_pubsub().await?;
        pubsub.subscribe(channel).await?;
        Ok(Subscription { pubsub })
    }

    // ---- Streams --------------------------------------------------------------

    /// XADD with one field, `payload`. Returns the entry id Redis assigned.
    pub async fn append(&mut self, stream: &str, payload: &str) -> Result<String, Error> {
        redis::cmd("XADD").arg(stream).arg("*").arg("payload").arg(payload).query_async(&mut self.con).await
    }

    /// XGROUP CREATE ... MKSTREAM from the start of the stream; an existing group is fine.
    pub async fn ensure_group(&mut self, stream: &str, group: &str) -> Result<(), Error> {
        let made: Result<String, Error> = redis::cmd("XGROUP").arg("CREATE").arg(stream).arg(group).arg("0").arg("MKSTREAM").query_async(&mut self.con).await;
        match made {
            Ok(_) => Ok(()),
            Err(e) if e.to_string().contains("BUSYGROUP") => Ok(()),
            Err(e) => Err(e),
        }
    }

    /// XREADGROUP with id `>`: entries never delivered to any consumer of the group.
    pub async fn read_new(&mut self, stream: &str, group: &str, consumer: &str, count: usize, block_ms: usize) -> Result<Vec<Delivery>, Error> {
        self.read_group(stream, group, consumer, count, Some(block_ms), ">").await
    }

    /// XREADGROUP with id `0`: this consumer's own entries that it read and never acknowledged.
    pub async fn read_pending(&mut self, stream: &str, group: &str, consumer: &str, count: usize) -> Result<Vec<Delivery>, Error> {
        self.read_group(stream, group, consumer, count, None, "0").await
    }

    async fn read_group(&mut self, stream: &str, group: &str, consumer: &str, count: usize, block_ms: Option<usize>, id: &str) -> Result<Vec<Delivery>, Error> {
        let mut opts = StreamReadOptions::default().group(group, consumer).count(count);
        if let Some(ms) = block_ms {
            opts = opts.block(ms);
        }
        let reply: Option<StreamReadReply> = redis::AsyncCommands::xread_options(&mut self.con, &[stream], &[id], &opts).await?;
        let mut out = Vec::new();
        for key in reply.map(|r| r.keys).unwrap_or_default() {
            for entry in key.ids {
                let payload: String = entry.get("payload").unwrap_or_default();
                out.push(Delivery { id: entry.id, payload });
            }
        }
        Ok(out)
    }

    /// XACK: removes the entry from the group's pending list.
    pub async fn ack(&mut self, stream: &str, group: &str, id: &str) -> Result<i64, Error> {
        redis::cmd("XACK").arg(stream).arg(group).arg(id).query_async(&mut self.con).await
    }

    /// XPENDING summary: how many entries the group has delivered and not acknowledged.
    pub async fn pending_count(&mut self, stream: &str, group: &str) -> Result<i64, Error> {
        let reply: redis::Value = redis::cmd("XPENDING").arg(stream).arg(group).query_async(&mut self.con).await?;
        match reply {
            redis::Value::Array(items) => match items.first() {
                Some(redis::Value::Int(n)) => Ok(*n),
                _ => Ok(0),
            },
            _ => Ok(0),
        }
    }

    /// XLEN: entries stored in the stream.
    pub async fn stream_len(&mut self, stream: &str) -> Result<i64, Error> {
        redis::cmd("XLEN").arg(stream).query_async(&mut self.con).await
    }

    pub async fn delete_key(&mut self, key: &str) -> Result<i64, Error> {
        redis::cmd("DEL").arg(key).query_async(&mut self.con).await
    }
}

pub struct Subscription {
    pubsub: PubSub,
}

impl Subscription {
    /// The next message on the channel, or `None` when nothing arrives in `wait_ms`.
    pub async fn next(&mut self, wait_ms: u64) -> Option<String> {
        let mut stream = self.pubsub.on_message();
        match tokio_timeout(wait_ms, stream.next()).await {
            Some(Some(msg)) => msg.get_payload::<String>().ok(),
            _ => None,
        }
    }
}

async fn tokio_timeout<F: std::future::Future>(ms: u64, fut: F) -> Option<F::Output> {
    tokio::time::timeout(std::time::Duration::from_millis(ms), fut).await.ok()
}
