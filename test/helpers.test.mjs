// Run with: node --experimental-strip-types --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUrl, extractRows } from '../nodes/SportsDataHq/helpers.ts';

test('buildUrl uses the all-sports host or the brand host', () => {
	assert.equal(buildUrl('sportsdatahq', 'nba', 'get_standings'), 'https://api.sportsdatahq.com/v1/nba/get_standings');
	assert.equal(buildUrl('dunkapi', 'nba', 'get_standings'), 'https://mcp.dunkapi.com/v1/get_standings');
});

test('extractRows takes an array as is', () => {
	assert.deepEqual(extractRows([{ a: 1 }, 2]), [{ a: 1 }, { value: 2 }]);
});

test('extractRows picks the longest array, or the named field', () => {
	const data = { teams: [{ id: 1 }], games: [{ id: 1 }, { id: 2 }] };
	assert.equal(extractRows(data).length, 2);
	assert.equal(extractRows(data, 'teams').length, 1);
	assert.deepEqual(extractRows(data, 'missing'), []);
});

test('extractRows flattens an object of arrays into rows with _group', () => {
	const rows = extractRows({ lines: { bookA: [{ p: 1 }], bookB: [{ p: 2 }, { p: 3 }] } });
	assert.equal(rows.length, 3);
	assert.equal(rows[0]._group, 'bookA');
});

test('extractRows handles scalars and a plain object', () => {
	assert.deepEqual(extractRows(undefined), []);
	assert.deepEqual(extractRows(5), [{ value: 5 }]);
	assert.deepEqual(extractRows({ a: 1 }), [{ a: 1 }]);
});
