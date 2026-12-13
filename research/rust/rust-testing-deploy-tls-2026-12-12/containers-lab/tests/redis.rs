//! Starts the testcontainers-modules Redis image, talks RESP to it over a plain TCP socket,
//! and lets the container handle drop at the end of the test.
use std::io::{BufRead, BufReader, Write};
use std::net::TcpStream;
use std::time::Instant;
use testcontainers_modules::redis::{REDIS_PORT, Redis};
use testcontainers_modules::testcontainers::runners::SyncRunner;
use testcontainers_modules::testcontainers::Image;

fn command(conn: &mut BufReader<TcpStream>, line: &str) -> String {
    conn.get_mut().write_all(format!("{line}\r\n").as_bytes()).unwrap();
    let mut reply = String::new();
    conn.read_line(&mut reply).unwrap();
    if reply.starts_with('$') {
        // bulk string: length line, then the value line
        let mut value = String::new();
        conn.read_line(&mut value).unwrap();
        reply.push_str(&value);
    }
    reply.trim_end().replace("\r\n", " ")
}

#[test]
fn redis_set_and_get() {
    let image = Redis::default();
    println!("image: {}:{}", image.name(), image.tag());
    let t0 = Instant::now();
    let node = image.start().expect("start the Redis container");
    println!("start() took {:.2} s", t0.elapsed().as_secs_f64());
    println!("container id: {}", node.id());
    let host = node.get_host().unwrap();
    let port = node.get_host_port_ipv4(REDIS_PORT).unwrap();
    println!("mapped to {host}:{port}");

    let mut conn = BufReader::new(TcpStream::connect(format!("{host}:{port}")).unwrap());
    assert_eq!(command(&mut conn, "PING"), "+PONG");
    assert_eq!(command(&mut conn, "SET lab 42"), "+OK");
    assert_eq!(command(&mut conn, "GET lab"), "$2 42");
    println!("PING, SET and GET answered as expected");

    let t1 = Instant::now();
    drop(conn);
    drop(node);
    println!("drop took {:.2} s", t1.elapsed().as_secs_f64());
}
