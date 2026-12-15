//! RabbitMQ driver (lapin 4.13.0 against rabbitmq on 127.0.0.1:56472).
//!   rabbit-lab reset                        fresh database, durable queue rsvc.orders
//!   rabbit-lab publish                      3 persistent messages, each confirmed by the broker
//!   rabbit-lab consume [--crash-before-ack] manual acknowledgements
//!   rabbit-lab state                        what the database holds
use brokerlab::{fresh_db, handle, open_db, print_state, sample_events};
use futures_util::StreamExt;
use lapin::options::{BasicAckOptions, BasicConsumeOptions, BasicPublishOptions, BasicQosOptions, ConfirmSelectOptions, QueueDeclareOptions};
use lapin::types::FieldTable;
use lapin::{BasicProperties, Connection, ConnectionProperties};
use std::time::Duration;

const AMQP: &str = "amqp://lab:lab@127.0.0.1:56472/%2f";
const QUEUE: &str = "rsvc.orders";
const DB: &str = "rsvc_rabbit";

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mode = args.first().map(String::as_str);
    if mode == Some("state") {
        print_state(&open_db(DB).await).await;
        return Ok(());
    }
    let conn = Connection::connect(AMQP, ConnectionProperties::default()).await?;
    let channel = conn.create_channel().await?;
    channel.queue_declare(QUEUE.into(), QueueDeclareOptions::durable(), FieldTable::default()).await?;
    match mode {
        Some("reset") => {
            fresh_db(DB).await;
            println!("database {DB} recreated, queue {QUEUE} declared durable");
        }
        Some("publish") => {
            channel.confirm_select(ConfirmSelectOptions::default()).await?; // publisher confirms on
            for event in sample_events() {
                let persistent = BasicProperties::default().with_delivery_mode(2).with_message_id(event.event_id.clone().into());
                let confirm = channel
                    .basic_publish("".into(), QUEUE.into(), BasicPublishOptions::default(), event.to_json().as_bytes(), persistent)
                    .await?
                    .await?;
                println!("published {}: broker confirmed = {}", event.event_id, confirm.is_ack());
            }
        }
        Some("consume") => {
            let crash = args.iter().any(|a| a == "--crash-before-ack");
            let pool = open_db(DB).await;
            channel.basic_qos(10, BasicQosOptions::default()).await?; // at most 10 unacknowledged deliveries at a time
            let mut consumer = channel.basic_consume(QUEUE.into(), "rsvc-worker".into(), BasicConsumeOptions::default(), FieldTable::default()).await?; // no_ack = false: manual acknowledgements
            let mut unacked = Vec::new();
            while let Ok(Some(next)) = tokio::time::timeout(Duration::from_secs(2), consumer.next()).await {
                let delivery = next?;
                let payload = String::from_utf8_lossy(&delivery.data).into_owned();
                let outcome = handle(&pool, "rabbit-payments", &payload).await?; // step 1: the database commit
                println!("delivery tag {} redelivered={}: {outcome}", delivery.delivery_tag, delivery.redelivered);
                if crash {
                    unacked.push(delivery);
                    continue;
                }
                delivery.ack(BasicAckOptions::default()).await?; // step 2: the acknowledgement
                println!("acknowledged delivery tag {}", delivery.delivery_tag);
            }
            if crash {
                println!("CRASH now: {} delivery(ies) are committed in the database and not acknowledged", unacked.len());
                std::process::exit(87);
            }
        }
        _ => eprintln!("usage: rabbit-lab reset|publish|consume [--crash-before-ack]|state"),
    }
    conn.close(200, "bye".into()).await?;
    Ok(())
}
