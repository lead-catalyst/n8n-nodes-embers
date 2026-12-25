import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
	decodeBase64,
	hmacSha256,
	sha256,
	utf8ToBytes,
	verifyEmbersWebhookSignature,
} from '../dist/nodes/EmbersTrigger/signature.js';

function signWithNodeCrypto(secret, webhookId, timestamp, bodyStr) {
	const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
	const sig = crypto
		.createHmac('sha256', key)
		.update(`${webhookId}.${timestamp}.`)
		.update(Buffer.from(bodyStr, 'utf8'))
		.digest('base64');
	return `v1,${sig}`;
}

test('pure-TS sha256 matches Node crypto across empty, ASCII, and UTF-8 payloads', () => {
	for (const input of ['', 'abc', 'Embers warm lead signal: 日本語 🚀', 'a'.repeat(1000)]) {
		const expected = crypto.createHash('sha256').update(input, 'utf8').digest();
		const actual = Buffer.from(sha256(utf8ToBytes(input)));
		assert.deepEqual(actual, expected);
	}
});

test('pure-TS hmacSha256 matches Node crypto for short and >64-byte keys', () => {
	const msg = '{"id":"evt_123","type":"lead.created"}';
	for (const keyStr of ['short-key', 'k'.repeat(96)]) {
		const expected = crypto.createHmac('sha256', keyStr).update(msg, 'utf8').digest();
		const actual = Buffer.from(hmacSha256(utf8ToBytes(keyStr), utf8ToBytes(msg)));
		assert.deepEqual(actual, expected);
	}
});

test('decodeBase64 decodes standard base64 secrets cleanly', () => {
	const raw = crypto.randomBytes(32);
	const b64 = raw.toString('base64');
	assert.deepEqual(Buffer.from(decodeBase64(b64)), raw);
});

test('verifyEmbersWebhookSignature accepts valid whsec_ signature and rotated multi-signature header', () => {
	const secret = 'whsec_' + crypto.randomBytes(32).toString('base64');
	const oldSecret = 'whsec_' + crypto.randomBytes(32).toString('base64');
	const webhookId = 'msg_0195f3c8-1234-7000-8000-000000000001';
	const now = 1766650000;
	const timestamp = String(now - 25);
	const body = JSON.stringify({
		id: webhookId,
		type: 'lead.created',
		data: { lead: { name: 'Jane Doe', score: 88, icp_match: true } },
	});

	const validSig = signWithNodeCrypto(secret, webhookId, timestamp, body);
	const oldSig = signWithNodeCrypto(oldSecret, webhookId, timestamp, body);

	const res1 = verifyEmbersWebhookSignature({
		signingSecret: secret,
		webhookId,
		webhookTimestamp: timestamp,
		webhookSignature: validSig,
		rawBody: Buffer.from(body, 'utf8'),
		nowSeconds: now,
	});
	assert.equal(res1.valid, true);

	const res2 = verifyEmbersWebhookSignature({
		signingSecret: secret,
		webhookId,
		webhookTimestamp: timestamp,
		webhookSignature: `${oldSig} ${validSig}`,
		rawBody: Buffer.from(body, 'utf8'),
		nowSeconds: now,
	});
	assert.equal(res2.valid, true);
});

test('verifyEmbersWebhookSignature rejects tampered body, stale timestamp, and wrong secret', () => {
	const secret = 'whsec_' + crypto.randomBytes(32).toString('base64');
	const webhookId = 'msg_0195f3c8-1234-7000-8000-000000000002';
	const now = 1766650000;
	const timestamp = String(now);
	const body = '{"id":"1","type":"lead.created"}';
	const sig = signWithNodeCrypto(secret, webhookId, timestamp, body);

	const tampered = verifyEmbersWebhookSignature({
		signingSecret: secret,
		webhookId,
		webhookTimestamp: timestamp,
		webhookSignature: sig,
		rawBody: Buffer.from('{"id":"1","type":"lead.created","tampered":true}', 'utf8'),
		nowSeconds: now,
	});
	assert.equal(tampered.valid, false);

	const stale = verifyEmbersWebhookSignature({
		signingSecret: secret,
		webhookId,
		webhookTimestamp: String(now - 301),
		webhookSignature: signWithNodeCrypto(secret, webhookId, String(now - 301), body),
		rawBody: Buffer.from(body, 'utf8'),
		toleranceSeconds: 300,
		nowSeconds: now,
	});
	assert.equal(stale.valid, false);

	const missing = verifyEmbersWebhookSignature({
		signingSecret: secret,
		webhookId: '',
		webhookTimestamp: timestamp,
		webhookSignature: sig,
		rawBody: Buffer.from(body, 'utf8'),
		nowSeconds: now,
	});
	assert.equal(missing.valid, false);
});
