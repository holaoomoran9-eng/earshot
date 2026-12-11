// Writes root.pem and attestation.json: an App Attest attestation object signed by a test CA,
// shaped like Apple's (x5c leaf + intermediate, nonce extension, authData). Needs the openssl CLI.
// Run once: npx tsx test/fixtures/appattest/generate.ts (from apps/backend). Tests only read the output.
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attestationRequestData } from '@earshot/protocol';

const out = import.meta.dirname;
const dir = mkdtempSync(join(tmpdir(), 'appattest-'));
const f = (name: string) => join(dir, name);
const ssl = (...args: string[]) => execFileSync('openssl', args, { stdio: 'pipe' });
const sha256 = (b: Buffer) => createHash('sha256').update(b).digest();

const appId = 'ABCDE12345.app.earshot.test';
const requestData = attestationRequestData('ios', '1.0.0');

try {
  // Test root and intermediate (P-384, like Apple's), and the attested key (P-256).
  ssl('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', f('root.key'));
  ssl(
    'req',
    '-x509',
    '-new',
    '-key',
    f('root.key'),
    '-subj',
    '/CN=Test App Attestation Root CA',
    '-days',
    '36500',
    '-addext',
    'basicConstraints=critical,CA:TRUE',
    '-addext',
    'keyUsage=critical,keyCertSign',
    '-out',
    f('root.pem'),
  );
  ssl('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', f('int.key'));
  ssl(
    'req',
    '-new',
    '-key',
    f('int.key'),
    '-subj',
    '/CN=Test App Attestation CA 1',
    '-out',
    f('int.csr'),
  );
  writeFileSync(f('int.ext'), 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n');
  ssl(
    'x509',
    '-req',
    '-in',
    f('int.csr'),
    '-CA',
    f('root.pem'),
    '-CAkey',
    f('root.key'),
    '-CAcreateserial',
    '-days',
    '36500',
    '-extfile',
    f('int.ext'),
    '-out',
    f('int.pem'),
  );
  ssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', f('leaf.key'));

  const jwk = createPublicKey(readFileSync(f('leaf.key'))).export({ format: 'jwk' });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x!, 'base64url'),
    Buffer.from(jwk.y!, 'base64url'),
  ]);
  const keyId = sha256(point);

  const credLen = Buffer.alloc(2);
  credLen.writeUInt16BE(keyId.length);
  const authData = Buffer.concat([
    sha256(Buffer.from(appId)),
    Buffer.from([0x40]), // flags: attested credential data included
    Buffer.alloc(4), // counter 0
    Buffer.from('appattestdevelop'),
    credLen,
    keyId,
  ]);
  const nonce = sha256(Buffer.concat([authData, sha256(Buffer.from(requestData))]));
  const ext = `30:24:A1:22:04:20:${[...nonce].map((b) => b.toString(16).padStart(2, '0')).join(':')}`;
  writeFileSync(f('leaf.ext'), `1.2.840.113635.100.8.2=DER:${ext}\n`);
  ssl('req', '-new', '-key', f('leaf.key'), '-subj', '/CN=test-key', '-out', f('leaf.csr'));
  ssl(
    'x509',
    '-req',
    '-in',
    f('leaf.csr'),
    '-CA',
    f('int.pem'),
    '-CAkey',
    f('int.key'),
    '-CAcreateserial',
    '-days',
    '36500',
    '-extfile',
    f('leaf.ext'),
    '-out',
    f('leaf.pem'),
  );

  const der = (pem: string) => ssl('x509', '-in', pem, '-outform', 'DER');
  const object = cborMap([
    ['fmt', cborText('apple-appattest')],
    [
      'attStmt',
      cborMap([
        ['x5c', cborArray([cborBytes(der(f('leaf.pem'))), cborBytes(der(f('int.pem')))])],
        ['receipt', cborBytes(Buffer.from('test receipt'))],
      ]),
    ],
    ['authData', cborBytes(authData)],
  ]);

  writeFileSync(join(out, 'root.pem'), readFileSync(f('root.pem')));
  writeFileSync(
    join(out, 'attestation.json'),
    `${JSON.stringify(
      {
        appId,
        environment: 'development',
        platform: 'ios',
        appVersion: '1.0.0',
        keyId: keyId.toString('base64'),
        token: object.toString('base64'),
      },
      null,
      2,
    )}\n`,
  );
  console.log('wrote root.pem and attestation.json');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(n, 1);
  return b;
}
function cborBytes(b: Buffer): Buffer {
  return Buffer.concat([head(2, b.length), b]);
}
function cborText(s: string): Buffer {
  const b = Buffer.from(s);
  return Buffer.concat([head(3, b.length), b]);
}
function cborArray(items: Buffer[]): Buffer {
  return Buffer.concat([head(4, items.length), ...items]);
}
function cborMap(entries: [string, Buffer][]): Buffer {
  return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, v]) => [cborText(k), v])]);
}
