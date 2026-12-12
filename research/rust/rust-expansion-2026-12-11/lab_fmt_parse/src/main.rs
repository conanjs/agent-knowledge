use std::fmt::{self, Write as _};
use std::io::Write as _;
use std::str::FromStr;

// Manual Debug using Formatter helpers (redacting secret + finish_non_exhaustive)
struct ApiKey {
    id: u32,
    label: String,
    secret: String,
}

impl fmt::Debug for ApiKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ApiKey")
            .field("id", &self.id)
            .field("label", &self.label)
            .finish_non_exhaustive()
    }
}

// Display respecting alignment/width with f.pad(...) vs naive write!(f, ...)
struct NaiveCode(&'static str);
impl fmt::Display for NaiveCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "CODE-{}", self.0)
    }
}

struct PaddedCode(&'static str);
impl fmt::Display for PaddedCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut buf = String::with_capacity(5 + self.0.len());
        let _ = write!(buf, "CODE-{}", self.0);
        f.pad(&buf)
    }
}

// Custom Display + FromStr round-trip
#[derive(Debug, PartialEq, Eq)]
struct HostPort {
    host: String,
    port: u16,
}

#[derive(Debug, PartialEq, Eq)]
enum ParseHostPortError {
    MissingColon,
    EmptyHost,
    InvalidPort(std::num::ParseIntError),
}

impl fmt::Display for ParseHostPortError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingColon => f.write_str("missing ':' separator"),
            Self::EmptyHost => f.write_str("host must not be empty"),
            Self::InvalidPort(_) => f.write_str("invalid port number"),
        }
    }
}

impl std::error::Error for ParseHostPortError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::InvalidPort(e) => Some(e),
            _ => None,
        }
    }
}

impl fmt::Display for HostPort {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if f.alternate() {
            write!(f, "tcp://{}:{}", self.host, self.port)
        } else {
            write!(f, "{}:{}", self.host, self.port)
        }
    }
}

impl FromStr for HostPort {
    type Err = ParseHostPortError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (host, port_str) = s.rsplit_once(':').ok_or(ParseHostPortError::MissingColon)?;
        if host.is_empty() {
            return Err(ParseHostPortError::EmptyHost);
        }
        let port = port_str.parse::<u16>().map_err(ParseHostPortError::InvalidPort)?;
        Ok(Self {
            host: host.to_owned(),
            port,
        })
    }
}

// Borrowing view parsed via TryFrom<&'a str> (what FromStr cannot express)
#[derive(Debug, PartialEq, Eq)]
struct BorrowedPair<'a> {
    key: &'a str,
    val: &'a str,
}

impl<'a> TryFrom<&'a str> for BorrowedPair<'a> {
    type Error = &'static str;

    fn try_from(s: &'a str) -> Result<Self, Self::Error> {
        let (key, val) = s.split_once('=').ok_or("missing '='")?;
        Ok(Self { key, val })
    }
}

// Zero-allocation sink accepting fmt::Arguments via format_args!
fn log_to_buf(buf: &mut String, args: fmt::Arguments<'_>) {
    buf.push_str("[LOG] ");
    let _ = buf.write_fmt(args);
    buf.push('\n');
}

fn main() {
    // 1. Format specifiers
    let n = 42u32;
    let pi = 3.14159265f64;
    let width = 8usize;
    let prec = 3usize;
    println!("hex={n:#x} HEX={n:#X} bin={n:#010b} oct={n:#o} exp={pi:.2e}");
    println!("align: left=|{:<8}| center=|{:^8}| right=|{:>8}| fill=|{:*^8}|", "rs", "rs", "rs", "rs");
    println!("dynamic width/prec: |{pi:width$.prec$}| sign={:+}", 7);

    // 2. Manual Debug with finish_non_exhaustive ({:?} and {:#?})
    let key = ApiKey {
        id: 9,
        label: "ci".into(),
        secret: "sk_live_secret".into(),
    };
    println!("compact Debug: {key:?}");
    println!("pretty Debug:\n{key:#?}");

    // 3. f.pad vs naive write!
    println!("naive  |{:>12}|", NaiveCode("7"));
    println!("padded |{:>12}|", PaddedCode("7"));

    // 4. Display + ToString + alternate + FromStr round-trip
    let hp: HostPort = "api.internal:8443".parse().unwrap();
    println!("display={hp} alt={hp:#} to_string={}", hp.to_string());
    let roundtrip: HostPort = hp.to_string().parse().unwrap();
    println!("roundtrip equal={}", hp == roundtrip);
    println!("bad missing colon: {:?}", "localhost".parse::<HostPort>());
    println!("bad port: {:?}", "localhost:99999".parse::<HostPort>());

    // 5. TryFrom<&'a str> zero-copy borrowing
    let raw = String::from("mode=strict");
    let pair = BorrowedPair::try_from(raw.as_str()).unwrap();
    println!("borrowed pair={pair:?}");

    // 6. format_args! zero-allocation into fmt::Write vs io::Write
    let mut s = String::with_capacity(64);
    let cap_before = s.capacity();
    log_to_buf(&mut s, format_args!("user={} count={}", "ana", 3));
    println!("fmt::Write buf={:?} cap_unchanged={}", s, s.capacity() == cap_before);

    let mut bytes: Vec<u8> = Vec::new();
    write!(&mut bytes, "io:{n}").unwrap();
    println!("io::Write bytes={:?}", std::str::from_utf8(&bytes).unwrap());
}
