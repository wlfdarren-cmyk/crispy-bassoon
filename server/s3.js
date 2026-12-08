'use strict';

const crypto = require('node:crypto');

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function deriveSigningKey(secret, dateStamp, region, service) {
  const kDate = hmac(`AWS4${secret}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, 'aws4_request');
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function presignGetUrl({ endpoint, bucket, key, accessKeyId, secretAccessKey, region = 'auto', expiresIn = 3600 }) {
  const host = new URL(endpoint).host;
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = `${dateStamp}T000000Z`;
  const scope = `${dateStamp}/${region}/s3/aws4_request`;

  const credential = `${accessKeyId}/${scope}`;
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': credential,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': 'host',
  });
  const canonicalQuery = [...query.entries()]
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');

  const canonicalUri = `/${[bucket, ...key.split('/')].map(encodeRfc3986).join('/')}`;
  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(secretAccessKey, dateStamp, region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return `${endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

async function putObject({ endpoint, bucket, key, body, accessKeyId, secretAccessKey, region = 'auto' }) {
  const url = new URL(`${endpoint}/${bucket}/${key}`);
  const host = url.host;
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const amzDate = `${dateStamp}T000000Z`;
  const payloadHash = sha256Hex(body);
  const scope = `${dateStamp}/${region}/s3/aws4_request`;

  const canonicalRequest = [
    'PUT',
    url.pathname,
    '',
    `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`,
    'host;x-amz-content-sha256;x-amz-date',
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(secretAccessKey, dateStamp, region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Host: host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
    body,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`S3 PUT échoué (${res.status}) : ${detail.slice(0, 200)}`);
  }
}

module.exports = { deriveSigningKey, presignGetUrl, putObject, encodeRfc3986 };
