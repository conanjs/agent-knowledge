import crypto from 'node:crypto';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);

const api = args.api || 'createPublicKey';
const tag = (args.tag || 'PUBLIC KEY').replace(/_/g, ' ');
const touchStdin = args.touchStdin === 'true';

// IMPORTANT: Do NOT access `process.stdin` unless --touchStdin=true.
// In Node.js on POSIX, reading `process.stdin` lazily creates a libuv Pipe/TTY
// handle on fd 0 and sets O_NONBLOCK, which causes OpenSSL's fgets(stdin) to
// fail immediately with EAGAIN instead of blocking! Most Node.js HTTP/RPC
// servers never touch process.stdin, leaving fd 0 in blocking mode.
let stdinInfo = 'untouched';
if (touchStdin) {
  stdinInfo = `touched(isTTY=${Boolean(process.stdin.isTTY)})`;
}

const craftedPem = [
  `-----BEGIN ${tag}-----`,
  'Proc-Type: 4,ENCRYPTED',
  'DEK-Info: AES-128-CBC,00112233445566778899AABBCCDDEEFF',
  '',
  'AAAAAAAAAAAAAAAAAAAAAA==',
  `-----END ${tag}-----`,
  '',
].join('\n');

let ticks = 0;
const timer = setInterval(() => {
  ticks++;
  process.stdout.write(`[CHILD] heartbeat tick=${ticks}\n`);
}, 150);
timer.unref();

const t0 = Date.now();
process.stdout.write(
  `[CHILD] node=${process.version} api=${api} tag="${tag}" stdin=${stdinInfo}\n`,
);

function finish(label, detail) {
  const dt = Date.now() - t0;
  process.stdout.write(`[CHILD] ${label} elapsed_ms=${dt} ticks=${ticks} detail=${detail}\n`);
  clearInterval(timer);
  process.exit(0);
}

try {
  if (api === 'createPublicKey') {
    crypto.createPublicKey(craftedPem);
    finish('UNEXPECTED_SUCCESS', 'key parsed');
  } else if (api === 'verify-sync') {
    crypto.verify('sha256', Buffer.from('hello'), craftedPem, Buffer.alloc(64));
    finish('UNEXPECTED_SUCCESS', 'verified');
  } else if (api === 'verify-async') {
    crypto.verify('sha256', Buffer.from('hello'), craftedPem, Buffer.alloc(64), (err, ok) => {
      finish('ASYNC_CALLBACK', err ? `${err.code}: ${err.message}` : `ok=${ok}`);
    });
  } else if (api === 'Verify-instance') {
    const v = crypto.createVerify('sha256');
    v.update('hello');
    v.verify(craftedPem, Buffer.alloc(64));
    finish('UNEXPECTED_SUCCESS', 'verified');
  } else if (api === 'publicEncrypt') {
    crypto.publicEncrypt(craftedPem, Buffer.from('hello'));
    finish('UNEXPECTED_SUCCESS', 'encrypted');
  } else if (api === 'publicDecrypt') {
    crypto.publicDecrypt(craftedPem, Buffer.alloc(64));
    finish('UNEXPECTED_SUCCESS', 'decrypted');
  } else if (api === 'encapsulate-async') {
    crypto.encapsulate(craftedPem, (err) => {
      finish('ASYNC_CALLBACK', err ? `${err.code}: ${err.message}` : 'ok');
    });
  } else {
    throw new Error(`Unknown api: ${api}`);
  }
} catch (err) {
  finish(
    'CAUGHT_SYNC_ERROR',
    JSON.stringify({
      name: err.name,
      code: err.code,
      library: err.library,
      reason: err.reason,
      message: err.message,
    }),
  );
}
