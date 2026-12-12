use std::mem::size_of;
use std::time::Duration;

fn main() {
    // 1. reqwest::Client is an Arc-backed handle (cheap to clone and share)
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(15))
        .build()
        .expect("build client");
    let _cloned = client.clone();
    println!("size_of::<reqwest::Client>() = {}", size_of::<reqwest::Client>());

    // 2. HTTP 404 / 500 responses are Ok(Response) until error_for_status() is called
    let ok_resp: reqwest::Response = http::Response::builder()
        .status(200)
        .body("ok")
        .unwrap()
        .into();
    println!("200 error_for_status is_ok = {}", ok_resp.error_for_status().is_ok());

    let not_found: reqwest::Response = http::Response::builder()
        .status(404)
        .body("missing")
        .unwrap()
        .into();
    let err = not_found.error_for_status().unwrap_err();
    println!(
        "404 error_for_status: is_status={} status={:?}",
        err.is_status(),
        err.status()
    );
}
