/**
 * Pure-TypeScript Standard Webhooks (HMAC-SHA256) signature verification.
 *
 * Uses zero runtime dependencies and zero Node.js built-in module imports so
 * the package satisfies n8n Cloud verified community node restrictions.
 */

const SHA256_K = new Uint32Array([
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
	0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
	0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
	0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
	0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
	0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
	0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function rotr(x: number, n: number): number {
	return (x >>> n) | (x << (32 - n));
}

export function utf8ToBytes(str: string): Uint8Array {
	const bytes: number[] = [];
	for (let i = 0; i < str.length; i++) {
		let codePoint = str.charCodeAt(i);
		if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < str.length) {
			const next = str.charCodeAt(i + 1);
			if (next >= 0xdc00 && next <= 0xdfff) {
				codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
				i++;
			}
		}
		if (codePoint < 0x80) {
			bytes.push(codePoint);
		} else if (codePoint < 0x800) {
			bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
		} else if (codePoint < 0x10000) {
			bytes.push(
				0xe0 | (codePoint >> 12),
				0x80 | ((codePoint >> 6) & 0x3f),
				0x80 | (codePoint & 0x3f),
			);
		} else {
			bytes.push(
				0xf0 | (codePoint >> 18),
				0x80 | ((codePoint >> 12) & 0x3f),
				0x80 | ((codePoint >> 6) & 0x3f),
				0x80 | (codePoint & 0x3f),
			);
		}
	}
	return new Uint8Array(bytes);
}

export function decodeBase64(input: string): Uint8Array {
	const clean = input.replace(/\s+/g, '');
	if (clean.length === 0 || clean.length % 4 !== 0) {
		return new Uint8Array(0);
	}
	const out: number[] = [];
	for (let i = 0; i < clean.length; i += 4) {
		const a = BASE64_CHARS.indexOf(clean[i]);
		const b = BASE64_CHARS.indexOf(clean[i + 1]);
		const c = clean[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(clean[i + 2]);
		const d = clean[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(clean[i + 3]);
		if (a < 0 || b < 0 || (clean[i + 2] !== '=' && c < 0) || (clean[i + 3] !== '=' && d < 0)) {
			return new Uint8Array(0);
		}
		out.push((a << 2) | (b >> 4));
		if (c !== -1) out.push(((b & 0x0f) << 4) | (c >> 2));
		if (d !== -1) out.push(((c & 0x03) << 6) | d);
	}
	return new Uint8Array(out);
}

export function sha256(message: Uint8Array): Uint8Array {
	const bitLen = message.length * 8;
	const paddedLen = Math.ceil((message.length + 9) / 64) * 64;
	const padded = new Uint8Array(paddedLen);
	padded.set(message);
	padded[message.length] = 0x80;

	const view = new DataView(padded.buffer);
	const highBits = Math.floor(bitLen / 0x100000000);
	const lowBits = bitLen >>> 0;
	view.setUint32(paddedLen - 8, highBits, false);
	view.setUint32(paddedLen - 4, lowBits, false);

	let h0 = 0x6a09e667;
	let h1 = 0xbb67ae85;
	let h2 = 0x3c6ef372;
	let h3 = 0xa54ff53a;
	let h4 = 0x510e527f;
	let h5 = 0x9b05688c;
	let h6 = 0x1f83d9ab;
	let h7 = 0x5be0cd19;

	const w = new Uint32Array(64);

	for (let offset = 0; offset < paddedLen; offset += 64) {
		for (let i = 0; i < 16; i++) {
			w[i] = view.getUint32(offset + i * 4, false);
		}
		for (let i = 16; i < 64; i++) {
			const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
			const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
			w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
		}

		let a = h0;
		let b = h1;
		let c = h2;
		let d = h3;
		let e = h4;
		let f = h5;
		let g = h6;
		let h = h7;

		for (let i = 0; i < 64; i++) {
			const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
			const ch = (e & f) ^ (~e & g);
			const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
			const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
			const maj = (a & b) ^ (a & c) ^ (b & c);
			const temp2 = (S0 + maj) >>> 0;

			h = g;
			g = f;
			f = e;
			e = (d + temp1) >>> 0;
			d = c;
			c = b;
			b = a;
			a = (temp1 + temp2) >>> 0;
		}

		h0 = (h0 + a) >>> 0;
		h1 = (h1 + b) >>> 0;
		h2 = (h2 + c) >>> 0;
		h3 = (h3 + d) >>> 0;
		h4 = (h4 + e) >>> 0;
		h5 = (h5 + f) >>> 0;
		h6 = (h6 + g) >>> 0;
		h7 = (h7 + h) >>> 0;
	}

	const digest = new Uint8Array(32);
	const outView = new DataView(digest.buffer);
	outView.setUint32(0, h0, false);
	outView.setUint32(4, h1, false);
	outView.setUint32(8, h2, false);
	outView.setUint32(12, h3, false);
	outView.setUint32(16, h4, false);
	outView.setUint32(20, h5, false);
	outView.setUint32(24, h6, false);
	outView.setUint32(28, h7, false);
	return digest;
}

export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
	const blockSize = 64;
	const k = new Uint8Array(blockSize);
	if (key.length > blockSize) {
		k.set(sha256(key));
	} else {
		k.set(key);
	}

	const oKeyPad = new Uint8Array(blockSize + 32);
	const iKeyPad = new Uint8Array(blockSize + message.length);
	for (let i = 0; i < blockSize; i++) {
		oKeyPad[i] = k[i] ^ 0x5c;
		iKeyPad[i] = k[i] ^ 0x36;
	}
	iKeyPad.set(message, blockSize);
	const innerHash = sha256(iKeyPad);
	oKeyPad.set(innerHash, blockSize);
	return sha256(oKeyPad);
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length || a.length === 0) {
		return false;
	}
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a[i] ^ b[i];
	}
	return diff === 0;
}

export interface WebhookVerificationInput {
	signingSecret: string;
	webhookId: string;
	webhookTimestamp: string;
	webhookSignature: string;
	rawBody: Uint8Array;
	toleranceSeconds?: number;
	nowSeconds?: number;
}

export interface WebhookVerificationResult {
	valid: boolean;
	reason?: string;
}

export function verifyEmbersWebhookSignature(
	input: WebhookVerificationInput,
): WebhookVerificationResult {
	const tolerance = input.toleranceSeconds ?? 300;
	const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);

	if (!input.webhookId || !input.webhookTimestamp || !input.webhookSignature) {
		return { valid: false, reason: 'Missing required Embers webhook headers' };
	}

	const ts = Number(input.webhookTimestamp);
	if (!Number.isFinite(ts) || Math.abs(now - ts) > tolerance) {
		return { valid: false, reason: 'Webhook timestamp is missing or outside allowed tolerance' };
	}

	const secretB64 = input.signingSecret.trim().replace(/^whsec_/, '');
	const keyBytes = decodeBase64(secretB64);
	if (keyBytes.length === 0) {
		return { valid: false, reason: 'Invalid Embers signing secret format' };
	}

	const prefixBytes = utf8ToBytes(`${input.webhookId}.${input.webhookTimestamp}.`);
	const signedPayload = new Uint8Array(prefixBytes.length + input.rawBody.length);
	signedPayload.set(prefixBytes, 0);
	signedPayload.set(input.rawBody, prefixBytes.length);

	const expected = hmacSha256(keyBytes, signedPayload);

	const entries = input.webhookSignature
		.split(/\s+/)
		.map((entry) => entry.trim())
		.filter(Boolean);

	for (const entry of entries) {
		const commaIdx = entry.indexOf(',');
		if (commaIdx <= 0) continue;
		const version = entry.slice(0, commaIdx);
		if (version !== 'v1') continue;
		const received = decodeBase64(entry.slice(commaIdx + 1));
		if (constantTimeEqual(received, expected)) {
			return { valid: true };
		}
	}

	return { valid: false, reason: 'Embers webhook signature did not match' };
}
