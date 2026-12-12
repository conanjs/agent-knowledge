//! jsonwebtoken validation failures.
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD as B64;
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, decode_header, encode, get_current_timestamp};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    aud: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    iss: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    exp: Option<u64>,
}

fn claims(aud: &str, iss: &str, exp_offset: i64) -> Claims {
    Claims {
        sub: "user-42".into(),
        aud: Some(aud.into()),
        iss: Some(iss.into()),
        exp: Some((get_current_timestamp() as i64 + exp_offset) as u64),
    }
}

fn report(label: &str, token: &str, key: &DecodingKey, v: &Validation) {
    match decode::<Claims>(token, key, v) {
        Ok(d) => println!("{label:<44} -> OK sub={} alg={:?}", d.claims.sub, d.header.alg),
        Err(e) => println!("{label:<44} -> Err({:?})", e.kind()),
    }
}

fn main() {
    let mut secret = [0u8; 32];
    getrandom::fill(&mut secret).unwrap();
    let enc = EncodingKey::from_secret(&secret).unwrap();
    let dec = DecodingKey::from_secret(&secret).unwrap();

    let mut v = Validation::new(Algorithm::HS256);
    v.set_audience(&["orders-api"]);
    v.set_issuer(&["https://auth.example"]);
    println!("Validation::new(HS256): leeway={} validate_exp={} validate_nbf={} required={:?}", v.leeway, v.validate_exp, v.validate_nbf, v.required_spec_claims);

    let hs = Header::new(Algorithm::HS256);
    let good = encode(&hs, &claims("orders-api", "https://auth.example", 600), &enc).unwrap();
    report("1 valid HS256", &good, &dec, &v);
    let exp30 = encode(&hs, &claims("orders-api", "https://auth.example", -30), &enc).unwrap();
    report("2 exp 30 s ago (inside 60 s leeway)", &exp30, &dec, &v);
    let exp120 = encode(&hs, &claims("orders-api", "https://auth.example", -120), &enc).unwrap();
    report("3 exp 120 s ago", &exp120, &dec, &v);
    let mut strict = v.clone();
    strict.leeway = 0;
    report("4 exp 30 s ago, leeway = 0", &exp30, &dec, &strict);
    let wrong_aud = encode(&hs, &claims("billing-api", "https://auth.example", 600), &enc).unwrap();
    report("5 aud=billing-api", &wrong_aud, &dec, &v);
    let mut no_aud_cfg = Validation::new(Algorithm::HS256);
    no_aud_cfg.set_issuer(&["https://auth.example"]);
    report("6 token has aud, validation sets none", &good, &dec, &no_aud_cfg);
    let wrong_iss = encode(&hs, &claims("orders-api", "https://evil.example", 600), &enc).unwrap();
    report("7 iss=https://evil.example", &wrong_iss, &dec, &v);
    let no_exp = encode(&hs, &Claims { exp: None, ..claims("orders-api", "https://auth.example", 0) }, &enc).unwrap();
    report("8 no exp claim", &no_exp, &dec, &v);
    let mut tampered = good.clone();
    tampered.push('A');
    report("9 signature tampered", &tampered, &dec, &v);

    // alg "none": header and claims with an empty signature.
    let none = format!(
        "{}.{}.",
        B64.encode(br#"{"alg":"none","typ":"JWT"}"#),
        B64.encode(serde_json::to_vec(&claims("orders-api", "https://auth.example", 600)).unwrap())
    );
    report("10 alg=none, empty signature", &none, &dec, &v);
    println!("{:<44} -> {:?}", "   decode_header(alg=none)", decode_header(&none).map(|h| h.alg).map_err(|e| e.into_kind()));

    // Algorithm confusion: the server verifies ES256 with its public key.
    // rcgen 0.14 KeyPair::generate() makes a P-384 key; ES256 needs P-256.
    let kp = rcgen::KeyPair::generate_for(&rcgen::PKCS_ECDSA_P256_SHA256).unwrap();
    let es_enc = EncodingKey::from_ec_pem(kp.serialize_pem().as_bytes()).unwrap();
    let pub_pem = kp.public_key_pem();
    let es_dec = DecodingKey::from_ec_pem(pub_pem.as_bytes()).unwrap();
    println!("ES256 server holds only the public key: {} ({} bytes PEM)", pub_pem.lines().next().unwrap(), pub_pem.len());
    let mut v_es = Validation::new(Algorithm::ES256);
    v_es.set_audience(&["orders-api"]);
    v_es.set_issuer(&["https://auth.example"]);
    let es_tok = encode(&Header::new(Algorithm::ES256), &claims("orders-api", "https://auth.example", 600), &es_enc).unwrap();
    report("11 valid ES256", &es_tok, &es_dec, &v_es);
    // Attacker signs HS256 using the public key PEM as the HMAC secret.
    let forged = encode(&hs, &claims("orders-api", "https://auth.example", 600), &EncodingKey::from_secret(pub_pem.as_bytes()).unwrap()).unwrap();
    report("12 forged HS256 vs ES256 key+Validation", &forged, &es_dec, &v_es);
    let mut v_both = v_es.clone();
    v_both.algorithms = vec![Algorithm::ES256, Algorithm::HS256];
    report("13 forged, Validation allows ES256+HS256", &forged, &es_dec, &v_both);
    // Vulnerable pattern: the server lets the header choose the algorithm.
    let alg = decode_header(&forged).unwrap().alg;
    let key_from_header = match alg {
        Algorithm::HS256 => DecodingKey::from_secret(pub_pem.as_bytes()).unwrap(),
        _ => es_dec.clone(),
    };
    let mut v_hdr = Validation::new(alg);
    v_hdr.set_audience(&["orders-api"]);
    v_hdr.set_issuer(&["https://auth.example"]);
    report("14 forged, alg+key chosen from header", &forged, &key_from_header, &v_hdr);
}
