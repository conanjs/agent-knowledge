//! What a secret looks like in `{:?}` output: a plain String, a hand-written
//! wrapper (envcfg::Secret) and secrecy::SecretString.
use secrecy::{ExposeSecret, SecretString};

#[derive(Debug)]
#[allow(dead_code)]
struct PlainConfig {
    url: String,
    api_key: String,
}

#[derive(Debug)]
#[allow(dead_code)]
struct WrappedConfig {
    url: String,
    api_key: envcfg::Secret,
}

#[derive(Debug)]
#[allow(dead_code)]
struct SecrecyConfig {
    url: String,
    api_key: SecretString,
}

fn main() {
    let key = "sk_test_lab_0123456789";
    println!(
        "derive(Debug), String field:        {:?}",
        PlainConfig {
            url: "http://127.0.0.1".into(),
            api_key: key.into()
        }
    );
    let wrapped = WrappedConfig {
        url: "http://127.0.0.1".into(),
        api_key: envcfg::Secret::new(key),
    };
    println!("derive(Debug), envcfg::Secret:      {wrapped:?}");
    println!("  Display of envcfg::Secret:        {}", wrapped.api_key);
    println!("  .expose() has {} characters", wrapped.api_key.expose().len());
    let secrecy = SecrecyConfig {
        url: "http://127.0.0.1".into(),
        api_key: SecretString::from(key),
    };
    println!("derive(Debug), secrecy::SecretString: {secrecy:?}");
    println!("  .expose_secret() has {} characters", secrecy.api_key.expose_secret().len());

    #[cfg(feature = "lab-secrecy-display")]
    println!("  Display of secrecy::SecretString: {}", secrecy.api_key);
}
