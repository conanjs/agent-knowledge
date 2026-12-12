use std::sync::LazyLock;
use std::time::Instant;

use bytes::{BufMut, BytesMut};
use chrono::{DateTime, Utc};
use itertools::{Itertools, izip};
use jiff::{ToSpan, civil};
use regex::{Regex, RegexSet};
use url::Url;
use uuid::Uuid;
use winnow::ModalResult;
use winnow::Parser;
use winnow::combinator::separated_pair;
use winnow::token::take_while;

static LOG_LINE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(?P<level>INFO|WARN|ERROR): (?P<msg>.+)$").unwrap());

fn parse_kv<'i>(input: &mut &'i str) -> ModalResult<(&'i str, &'i str)> {
    separated_pair(
        take_while(1.., |c: char| c.is_ascii_alphanumeric() || c == '_'),
        '=',
        take_while(1.., |c: char| !c.is_ascii_whitespace()),
    )
    .parse_next(input)
}

fn main() {
    // 1. regex: LazyLock, RegexSet, and linear-time ReDoS safety
    let caps = LOG_LINE.captures("WARN: disk at 92%").unwrap();
    println!("regex captures: level={} msg={}", &caps["level"], &caps["msg"]);

    let set = RegexSet::new([r"\berror\b", r"\btimeout\b", r"\bretry\b"]).unwrap();
    let matches: Vec<_> = set.matches("request timeout; will retry").into_iter().collect();
    println!("regex set matches: {matches:?}");

    let n = 25usize;
    let pattern = format!("{}{}", "a?".repeat(n), "a".repeat(n));
    let text = "a".repeat(n);
    let re = Regex::new(&pattern).unwrap();
    let t0 = Instant::now();
    let matched = re.is_match(&text);
    println!("regex adversarial a?^{n}a^{n}: matched={matched} elapsed_us={}", t0.elapsed().as_micros());

    // 2. winnow 1.0: zero-copy mutable stream parser
    let src = "region=ap-southeast-1 rest";
    let mut cursor = src;
    let (k, v) = parse_kv.parse_next(&mut cursor).unwrap();
    println!(
        "winnow parsed: key={k} val={v} remaining={cursor:?} zero_copy={}",
        k.as_ptr() == src.as_ptr()
    );

    // 3. jiff 1.0 vs chrono 0.4
    let ts: jiff::Timestamp = "2026-03-08T06:30:00Z".parse().unwrap();
    let ny = ts.in_tz("America/New_York").unwrap();
    let plus_1h = ny.checked_add(1.hour()).unwrap();
    // Spring-forward gap: 2026-03-08 02:30 does not exist in America/New_York
    let gap = civil::date(2026, 3, 8).at(2, 30, 0, 0).in_tz("America/New_York").unwrap();
    println!("jiff ny={ny} +1h={plus_1h} gap_resolved={gap}");

    let c_dt: DateTime<Utc> = "2026-03-08T06:30:00Z".parse().unwrap();
    println!("chrono utc={c_dt}");

    // 4. bytes: zero-copy split_to & freeze
    let mut buf = BytesMut::with_capacity(64);
    buf.put_slice(b"HEADER:PAYLOAD");
    let head = buf.split_to(7).freeze();
    let tail = buf.freeze();
    let shared_backing = unsafe { tail.as_ptr().offset_from(head.as_ptr()) == 7 };
    println!(
        "bytes head={:?} tail={:?} contiguous_same_alloc={shared_backing}",
        std::str::from_utf8(&head).unwrap(),
        std::str::from_utf8(&tail).unwrap()
    );

    // 5. uuid v4 vs time-ordered v7
    let u4 = Uuid::new_v4();
    let u7_a = Uuid::now_v7();
    let u7_b = Uuid::now_v7();
    println!(
        "uuid v4_ver={} v7_ver={} v7_ordered={}",
        u4.get_version_num(),
        u7_a.get_version_num(),
        u7_a <= u7_b
    );

    // 6. url: WHATWG parsing & relative join
    let base = Url::parse("https://api.example.com/v1/items?page=2#top").unwrap();
    let joined = base.join("../health").unwrap();
    let pairs: Vec<_> = base.query_pairs().collect();
    println!("url host={:?} joined={joined} query={pairs:?}", base.host_str());

    // 7. itertools: unique, join, izip
    let dedup = [3, 1, 3, 2, 1].into_iter().unique().join(", ");
    let zipped: Vec<_> = izip!(["a", "b"], [10, 20]).collect();
    println!("itertools unique_join={dedup:?} izip={zipped:?}");
}
