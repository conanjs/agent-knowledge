//! Password hashing, constant-time comparison, randomness and secret wrappers.
use argon2::{Algorithm, Argon2, Params, PasswordHash, PasswordHasher, PasswordVerifier, Version};
use rand::rngs::SysRng;
use rand::TryRng;
use secrecy::{ExposeSecret, SecretString};
use std::time::Instant;
use subtle::ConstantTimeEq;
use zeroize::{Zeroize, Zeroizing};

fn main() {
    let profile = if cfg!(debug_assertions) { "dev" } else { "release" };
    println!("build profile: {profile}");
    println!("Params::DEFAULT m_cost={} KiB t_cost={} p_cost={} output_len={}",
        Params::DEFAULT_M_COST, Params::DEFAULT_T_COST, Params::DEFAULT_P_COST, Params::DEFAULT_OUTPUT_LEN);

    let a = Argon2::default();
    let phc = a.hash_password(b"correct horse").unwrap().to_string();
    println!("PHC string: {phc}");
    let parsed = PasswordHash::new(&phc).unwrap();
    println!("verify(correct horse) = {:?}", a.verify_password(b"correct horse", &parsed));
    println!("verify(wrong) = {:?}", a.verify_password(b"wrong", &parsed));
    // Verification reads the parameters from the PHC string, not from the instance.
    let other = Argon2::new(Algorithm::Argon2id, Version::V0x13, Params::new(8, 1, 1, None).unwrap());
    println!("verify with a different-params instance = {:?}", other.verify_password(b"correct horse", &parsed));

    let runs = 7;
    for (label, m, t, p) in [
        ("default / OWASP 1 (19 MiB, t=2, p=1)", 19 * 1024, 2, 1),
        ("OWASP 2 (46 MiB, t=1, p=1)", 46 * 1024, 1, 1),
        ("RFC 9106 2nd (64 MiB, t=3, p=4)", 64 * 1024, 3, 4),
    ] {
        let h = Argon2::new(Algorithm::Argon2id, Version::V0x13, Params::new(m, t, p, None).unwrap());
        let mut ms: Vec<f64> = (0..runs)
            .map(|_| {
                let t0 = Instant::now();
                let _ = h.hash_password(b"correct horse").unwrap();
                t0.elapsed().as_secs_f64() * 1000.0
            })
            .collect();
        ms.sort_by(|x, y| x.partial_cmp(y).unwrap());
        println!("argon2id {label}: median {:.1} ms over {runs} run(s) (min {:.1}, max {:.1})", ms[ms.len() / 2], ms[0], ms[ms.len() - 1]);
    }

    let expected = b"tok_3f9a0c";
    for given in [&b"tok_3f9a0c"[..], &b"tok_3f9a0d"[..], &b"tok"[..]] {
        println!("ct_eq({:?}) = {}", String::from_utf8_lossy(given), bool::from(expected.as_slice().ct_eq(given)));
    }

    let mut key = [0u8; 32];
    getrandom::fill(&mut key).unwrap();
    println!("getrandom::fill 32 bytes, nonzero bytes = {}", key.iter().filter(|b| **b != 0).count());
    let mut rng = SysRng;
    let mut token = [0u8; 16];
    rng.try_fill_bytes(&mut token).unwrap();
    println!("SysRng try_fill_bytes: 16-byte token, hex length = {}", token.iter().map(|b| format!("{b:02x}")).collect::<String>().len());

    let db_password = SecretString::from("hunter2".to_string());
    println!("SecretString Debug: {db_password:?}");
    println!("expose_secret().len() = {}", db_password.expose_secret().len());
    let mut buf = Zeroizing::new(vec![0xAAu8; 8]);
    buf[0] = 1;
    println!("Zeroizing<Vec<u8>> before drop: {:?}", &buf[..]);
    let mut raw = [7u8; 4];
    raw.zeroize();
    println!("[7;4].zeroize() -> {raw:?}");
    let mut v = vec![9u8; 4];
    v.zeroize();
    println!("vec![9;4].zeroize() -> len={} capacity={}", v.len(), v.capacity());
}
