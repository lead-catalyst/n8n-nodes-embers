import test from 'node:test';
import assert from 'node:assert/strict';

import {
	cleanPayload,
	extractArrayResults,
	normalizeBaseUrl,
} from '../dist/nodes/Embers/GenericFunctions.js';

test('normalizeBaseUrl trims whitespace and trailing slashes', () => {
	assert.equal(normalizeBaseUrl('https://api.useembers.com/'), 'https://api.useembers.com');
	assert.equal(normalizeBaseUrl('  https://api.useembers.com/// '), 'https://api.useembers.com');
	assert.equal(normalizeBaseUrl(''), 'https://api.useembers.com');
});

test('cleanPayload removes empty strings and undefined values while preserving booleans and numbers', () => {
	assert.deepEqual(
		cleanPayload({
			status: 'contacted',
			note: '',
			follow_up_date: undefined,
			is_icp: false,
			min_score: 0,
		}),
		{
			status: 'contacted',
			is_icp: false,
			min_score: 0,
		},
	);
});

test('extractArrayResults handles DRF paginated results, raw arrays, and named keys', () => {
	assert.deepEqual(extractArrayResults([{ uuid: '1' }]), [{ uuid: '1' }]);
	assert.deepEqual(extractArrayResults({ count: 1, results: [{ uuid: '2' }] }), [{ uuid: '2' }]);
	assert.deepEqual(extractArrayResults({ accounts: [{ uuid: '3' }] }), [{ uuid: '3' }]);
	assert.deepEqual(extractArrayResults({ detail: 'empty' }), []);
});
