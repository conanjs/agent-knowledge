// interval(100 ms) after a 350 ms stall, with each MissedTickBehavior; paused clock, so times are exact.
use std::time::Duration;
use tokio::time::{self, Instant, MissedTickBehavior};
#[tokio::main(flavor = "current_thread", start_paused = true)]
async fn main() {
    for b in [MissedTickBehavior::Burst, MissedTickBehavior::Delay, MissedTickBehavior::Skip] {
        let start = Instant::now();
        let mut iv = time::interval(Duration::from_millis(100));
        iv.set_missed_tick_behavior(b);
        iv.tick().await; // the first tick completes at once
        time::sleep(Duration::from_millis(350)).await; // the task is busy elsewhere
        let mut at = Vec::new();
        for _ in 0..5 { iv.tick().await; at.push(start.elapsed().as_millis()); }
        println!("{b:?}: ticks after a 350 ms stall at {at:?} ms");
    }
}
