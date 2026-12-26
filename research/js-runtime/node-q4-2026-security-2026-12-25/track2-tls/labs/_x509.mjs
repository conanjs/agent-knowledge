// Pure Node.js (node:crypto) X.509 v3 certificate generator for ephemeral TLS labs.
// Generates keys/certs strictly in memory; zero external binaries or stored secrets.
import crypto from 'node:crypto';

function derLen(len) {
  if (len < 0x80) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag, content) {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(...items) {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(...items) {
  return derTag(0x31, Buffer.concat(items));
}

function derInt(bufOrNum) {
  let buf = typeof bufOrNum === 'number'
    ? Buffer.from(bufOrNum.toString(16).padStart(2, '0'), 'hex')
    : Buffer.from(bufOrNum);
  // Strip leading 0x00 bytes except last
  let i = 0;
  while (i < buf.length - 1 && buf[i] === 0) i++;
  buf = buf.subarray(i);
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0x00]), buf]);
  return derTag(0x02, buf);
}

function derBitString(buf) {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

function derOctetString(buf) {
  return derTag(0x04, buf);
}

function derNull() {
  return Buffer.from([0x05, 0x00]);
}

function derOid(oidStr) {
  const parts = oidStr.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const enc = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      enc.unshift((v & 0x7f) | 0x80);
      v >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
}

function derUtf8(str) {
  return derTag(0x0c, Buffer.from(str, 'utf8'));
}

function derUtcTime(date) {
  const p = (n) => String(n).padStart(2, '0');
  const s =
    p(date.getUTCFullYear() % 100) +
    p(date.getUTCMonth() + 1) +
    p(date.getUTCDate()) +
    p(date.getUTCHours()) +
    p(date.getUTCMinutes()) +
    p(date.getUTCSeconds()) +
    'Z';
  return derTag(0x17, Buffer.from(s, 'ascii'));
}

function derExplicit(tagNum, inner) {
  return derTag(0xa0 | tagNum, inner);
}

function derName(cn) {
  return derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8(cn))));
}

function ipToBytes(ip) {
  if (ip.includes(':')) {
    // IPv6
    const [left, right] = ip.split('::');
    const l = left ? left.split(':').map((x) => parseInt(x, 16)) : [];
    const r = right ? right.split(':').map((x) => parseInt(x, 16)) : [];
    const missing = 8 - l.length - r.length;
    const words = [...l, ...Array(missing).fill(0), ...r];
    const buf = Buffer.alloc(16);
    for (let i = 0; i < 8; i++) buf.writeUInt16BE(words[i], i * 2);
    return buf;
  }
  return Buffer.from(ip.split('.').map(Number));
}

function toPem(label, der) {
  const b64 = der.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----\n`;
}

// ecdsa-with-SHA256 = 1.2.840.10045.4.3.2
const SIG_ALG_ECDSA_SHA256 = derSeq(derOid('1.2.840.10045.4.3.2'));

export function createCert({
  cn,
  issuer = null, // { cn, key } or null for self-signed
  isCA = false,
  dnsNames = [],
  ipAddresses = [],
  serial = crypto.randomBytes(12),
}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const keyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });

  const now = new Date();
  const notBefore = new Date(now.getTime() - 60_000);
  const notAfter = new Date(now.getTime() + 86_400_000 * 30);

  const extensions = [];
  // BasicConstraints (2.5.29.19), critical=true
  const bcVal = isCA
    ? derSeq(Buffer.from([0x01, 0x01, 0xff]))
    : derSeq();
  extensions.push(derSeq(
    derOid('2.5.29.19'),
    Buffer.from([0x01, 0x01, 0xff]), // critical = TRUE
    derOctetString(bcVal),
  ));

  // SubjectAltName (2.5.29.17)
  if (dnsNames.length > 0 || ipAddresses.length > 0) {
    const sanItems = [
      ...dnsNames.map((d) => derTag(0x82, Buffer.from(d, 'utf8'))),
      ...ipAddresses.map((ip) => derTag(0x87, ipToBytes(ip))),
    ];
    extensions.push(derSeq(
      derOid('2.5.29.17'),
      derOctetString(derSeq(...sanItems)),
    ));
  }

  const tbs = derSeq(
    derExplicit(0, derInt(2)), // v3
    derInt(serial),
    SIG_ALG_ECDSA_SHA256,
    derName(issuer ? issuer.cn : cn),
    derSeq(derUtcTime(notBefore), derUtcTime(notAfter)),
    derName(cn),
    spki,
    derExplicit(3, derSeq(...extensions)),
  );

  const signingKey = issuer ? issuer.keyObj : privateKey;
  const sig = crypto.sign('sha256', tbs, signingKey);
  const certDer = derSeq(tbs, SIG_ALG_ECDSA_SHA256, derBitString(sig));
  const certPem = toPem('CERTIFICATE', certDer);

  return {
    cn,
    key: keyPem,
    keyObj: privateKey,
    cert: certPem,
    certDer,
  };
}
