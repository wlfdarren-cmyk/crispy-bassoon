'use strict';

const assert = require('node:assert');
const { deriveSigningKey, presignGetUrl, encodeRfc3986 } = require('../server/s3');

const key = deriveSigningKey(
  'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
  '20120215',
  'us-east-1',
  'iam'
);
assert.strictEqual(
  key.toString('hex'),
  'f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d',
  'clé de signature SigV4 conforme au vecteur AWS'
);

assert.strictEqual(encodeRfc3986('a b+c!'), 'a%20b%2Bc%21');

const url = presignGetUrl({
  endpoint: 'https://account.r2.cloudflarestorage.com',
  bucket: 'crispy-audio',
  key: 'tracks/1699-file.mp3',
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
  region: 'auto',
  expiresIn: 600,
});
assert.ok(url.startsWith('https://account.r2.cloudflarestorage.com/crispy-audio/tracks/1699-file.mp3?'));
assert.ok(url.includes('X-Amz-Algorithm=AWS4-HMAC-SHA256'));
assert.ok(url.includes('X-Amz-Expires=600'));
assert.ok(url.includes('X-Amz-Signature='));
assert.ok(url.includes('UNSIGNED-PAYLOAD') === false, 'payload signé ne doit pas figurer dans l URL');

console.log('s3.test.js : SigV4 OK (vecteur AWS + forme URL présignée)');
