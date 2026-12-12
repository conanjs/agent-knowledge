//! rustls client/server pair over 127.0.0.1 with a CA and leaf made by rcgen.
use rcgen::{BasicConstraints, CertificateParams, CertifiedIssuer, IsCa, KeyPair};
use rustls::crypto::{CryptoProvider, aws_lc_rs, ring};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, ServerName};
use rustls::{ClientConfig, RootCertStore, ServerConfig};
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio_rustls::{TlsAcceptor, TlsConnector};

fn names(p: &CryptoProvider) -> (Vec<String>, Vec<String>) {
    (
        p.cipher_suites.iter().map(|s| format!("{:?}", s.suite())).collect(),
        p.kx_groups.iter().map(|g| format!("{:?}", g.name())).collect(),
    )
}

async fn attempt(label: &str, client: ClientConfig, server: Arc<ServerConfig>, sni: &str) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let acceptor = TlsAcceptor::from(server);
    let srv = tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        match acceptor.accept(tcp).await {
            Ok(mut tls) => {
                let mut buf = [0u8; 4];
                let _ = tls.read_exact(&mut buf).await;
                let _ = tls.write_all(b"pong").await;
                let _ = tls.shutdown().await;
                "ok".to_string()
            }
            Err(e) => format!("server error: {e}"),
        }
    });
    let tcp = TcpStream::connect(addr).await.unwrap();
    let connector = TlsConnector::from(Arc::new(client));
    let result = connector.connect(ServerName::try_from(sni.to_string()).unwrap(), tcp).await;
    match result {
        Ok(mut tls) => {
            tls.write_all(b"ping").await.unwrap();
            let mut reply = Vec::new();
            tls.read_to_end(&mut reply).await.unwrap();
            let (_, c) = tls.get_ref();
            println!(
                "[{label}] OK reply={} version={:?} suite={:?} alpn={:?} kx={:?}",
                String::from_utf8_lossy(&reply),
                c.protocol_version().unwrap(),
                c.negotiated_cipher_suite().unwrap().suite(),
                c.alpn_protocol().map(|p| String::from_utf8_lossy(p).into_owned()),
                c.negotiated_key_exchange_group().map(|g| g.name()),
            );
        }
        Err(e) => println!("[{label}] client error: {e}"),
    }
    println!("[{label}] server side: {}", srv.await.unwrap());
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    // 1. Both `aws_lc_rs` and `ring` features are on: rustls cannot pick a provider.
    println!("process default provider before install: {:?}", CryptoProvider::get_default().is_some());
    std::panic::set_hook(Box::new(|info| {
        let msg = info.payload().downcast_ref::<String>().cloned().unwrap_or_default();
        println!("PANIC: {}", msg.trim());
    }));
    // `builder()` is deprecated since rustls 0.23.49; the build prints that warning.
    let r = std::panic::catch_unwind(|| ClientConfig::builder());
    println!("ClientConfig::builder() without install_default -> panicked = {}", r.is_err());
    let _ = std::panic::take_hook();

    let (s, k) = names(&aws_lc_rs::default_provider());
    println!("aws-lc-rs provider: suites={s:?}\n  kx_groups={k:?}");
    // ring::default_provider is deprecated since rustls 0.23.48; the build prints that warning.
    let ring_provider = Arc::new(ring::default_provider());
    let (s, k) = names(&ring_provider);
    println!("ring provider: suites={s:?}\n  kx_groups={k:?}");
    aws_lc_rs::default_provider().install_default().unwrap();
    let provider = CryptoProvider::get_default().unwrap().clone();
    let client = || ClientConfig::builder_with_provider(provider.clone()).with_safe_default_protocol_versions().unwrap();
    println!("installed aws-lc-rs as process default: {}", CryptoProvider::get_default().is_some());

    // 2. A private CA and a leaf certificate for "localhost", both from rcgen.
    let mut ca_params = CertificateParams::new(Vec::<String>::new()).unwrap();
    ca_params.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    let ca = CertifiedIssuer::self_signed(ca_params, KeyPair::generate().unwrap()).unwrap();
    let leaf_key = KeyPair::generate().unwrap();
    let leaf = CertificateParams::new(vec!["localhost".to_string()])
        .unwrap()
        .signed_by(&leaf_key, &ca)
        .unwrap();
    println!("rcgen KeyPair::generate() algorithm: {:?}", leaf_key.algorithm());
    let chain: Vec<CertificateDer<'static>> = vec![leaf.der().clone(), ca.der().clone()];
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(leaf_key.serialize_der()));

    let mut server = ServerConfig::builder_with_provider(provider.clone())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth().with_single_cert(chain, key).unwrap();
    server.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
    let server = Arc::new(server);

    let mut trust_ca = RootCertStore::empty();
    trust_ca.add(ca.der().clone()).unwrap();

    // a. Defaults, trusting the private CA, ALPN http/1.1.
    let mut c = client().with_root_certificates(trust_ca.clone()).with_no_client_auth();
    c.alpn_protocols = vec![b"http/1.1".to_vec()];
    attempt("a default+CA", c, server.clone(), "localhost").await;

    // b. Client limited to TLS 1.2.
    let c = ClientConfig::builder_with_provider(provider.clone())
        .with_protocol_versions(&[&rustls::version::TLS12])
        .unwrap()
        .with_root_certificates(trust_ca.clone())
        .with_no_client_auth();
    attempt("b tls12-only", c, server.clone(), "localhost").await;

    // c. Client trusting only the Mozilla roots compiled into webpki-roots.
    let web = RootCertStore { roots: webpki_roots::TLS_SERVER_ROOTS.to_vec() };
    println!("webpki-roots trust anchors: {}", web.len());
    let c = client().with_root_certificates(web).with_no_client_auth();
    attempt("c webpki-roots", c, server.clone(), "localhost").await;

    // d. Trusting the CA but asking for another host name.
    let c = client().with_root_certificates(trust_ca.clone()).with_no_client_auth();
    attempt("d wrong-name", c, server.clone(), "api.example.com").await;

    // e. ALPN with no overlap.
    let mut c = client().with_root_certificates(trust_ca.clone()).with_no_client_auth();
    c.alpn_protocols = vec![b"h3".to_vec()];
    attempt("e alpn-mismatch", c, server.clone(), "localhost").await;

    // f. The ring provider, chosen per config instead of process-wide.
    let c = ClientConfig::builder_with_provider(ring_provider.clone())
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_root_certificates(trust_ca.clone())
        .with_no_client_auth();
    attempt("f ring-client", c, server.clone(), "localhost").await;

    // g. The operating system's store, through rustls-native-certs.
    let native = rustls_native_certs::load_native_certs();
    let mut os = RootCertStore::empty();
    let (added, ignored) = os.add_parsable_certificates(native.certs);
    println!("rustls-native-certs: added={added} ignored={ignored} load_errors={}", native.errors.len());
}
