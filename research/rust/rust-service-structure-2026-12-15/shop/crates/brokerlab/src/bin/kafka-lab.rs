//! Kafka driver (krafka 0.34.0 against apache/kafka on 127.0.0.1:56492).
//!   kafka-lab reset                           fresh database
//!   kafka-lab produce                         3 events to topic rsvc.orders
//!   kafka-lab consume [--crash-before-commit] group "payments", auto-commit off
//!   kafka-lab state                           what the database holds
use brokerlab::{fresh_db, handle, open_db, print_state, sample_events};
use krafka::consumer::AutoOffsetReset;
use krafka::{Kafka, Record};
use std::time::Duration;

const BOOTSTRAP: &str = "127.0.0.1:56492";
const TOPIC: &str = "rsvc.orders";
const GROUP: &str = "payments";
const DB: &str = "rsvc_kafka";

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("reset") => {
            fresh_db(DB).await;
            println!("database {DB} recreated");
        }
        Some("state") => print_state(&open_db(DB).await).await,
        Some("produce") => {
            let kafka = Kafka::builder(BOOTSTRAP).client_id("rsvc-producer").connect().await?;
            let producer = kafka.producer().build().await?;
            for event in sample_events() {
                let meta = producer.send(Record::new(TOPIC, event.to_json()).key(format!("order-{}", event.order_id))).await?;
                println!("produced {} to {}-{} at offset {}", event.event_id, meta.topic, meta.partition, meta.offset);
            }
            producer.close().await?;
        }
        Some("consume") => {
            let crash = args.iter().any(|a| a == "--crash-before-commit");
            let pool = open_db(DB).await;
            let kafka = Kafka::builder(BOOTSTRAP).client_id("rsvc-consumer").connect().await?;
            let consumer = kafka
                .consumer(GROUP)
                .auto_offset_reset(AutoOffsetReset::Earliest) // no committed offset yet: start at the oldest record
                .enable_auto_commit(false) // this program commits offsets itself, after its database commit
                .session_timeout(Duration::from_secs(6))
                .build()
                .await?;
            consumer.subscribe([TOPIC]).await?;
            let (mut handled, mut idle) = (0, 0);
            while handled < 3 && idle < 30 {
                let records = consumer.poll(Duration::from_secs(1)).await?;
                if records.is_empty() {
                    idle += 1;
                    continue;
                }
                for record in &records {
                    let payload = record.value_str().unwrap_or_default();
                    let outcome = handle(&pool, "kafka-payments", payload).await?; // step 1: the database commit
                    println!("consumed {}-{} offset {}: {outcome}", record.topic, record.partition, record.offset);
                    handled += 1;
                }
                if crash {
                    println!("CRASH now: {handled} record(s) are committed in the database, no offset is committed in Kafka");
                    std::process::exit(87);
                }
                consumer.commit().await?; // step 2: the offset commit
                println!("committed the offset after {handled} record(s)");
            }
            consumer.close().await?;
        }
        _ => eprintln!("usage: kafka-lab reset|produce|consume [--crash-before-commit]|state"),
    }
    Ok(())
}
