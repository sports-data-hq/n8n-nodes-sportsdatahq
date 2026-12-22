// Run with: npm test (builds first, then runs these against dist)
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPERATIONS, apiName } from '../dist/nodes/SportsDataHq/v2/operations.js';
import { buildArgs, fetchRows, toolFor, apiError, toHttpResult } from '../dist/nodes/SportsDataHq/v2/request.js';
import { buildProperties, fieldSports, pagedSports } from '../dist/nodes/SportsDataHq/v2/description.js';
import { SCHEMA } from '../dist/nodes/SportsDataHq/v2/schema.generated.js';

const op = (resource, value) => OPERATIONS.find((o) => o.resource === resource && o.value === value);
const ok = (data, headers = {}) => ({ status: 200, body: { data }, headers });
const fail = (status, error, headers = {}) => ({ status, body: { error }, headers });
const noSleep = async () => {};

/** A send function that answers from a queue and records every request body. */
function mockSend(responses) {
	const calls = [];
	const send = async (args) => {
		calls.push(args);
		const next = responses.shift();
		if (!next) throw new Error('unexpected extra request');
		return next;
	};
	return { send, calls };
}

// 1. Every operation, every sport: tool exists and every field maps to a real argument.

test('every field is offered for at least one sport', () => {
	for (const o of OPERATIONS) {
		for (const f of [...o.required, ...o.additional]) {
			assert.notDeepEqual(fieldSports(o, f), [], `${o.resource}.${o.value}: field ${f.name} fits no sport`);
		}
	}
});

test('every operation maps to real tools and real arguments in every sport it offers', () => {
	let checked = 0;
	for (const o of OPERATIONS) {
		for (const [sport, tool] of Object.entries(o.tools)) {
			const schema = SCHEMA[sport]?.[tool];
			assert.ok(schema, `${o.resource}.${o.value}: ${sport} has no tool ${tool}`);
			for (const f of [...o.required, ...o.additional]) {
				const shown = fieldSports(o, f);
				if (shown && !shown.includes(sport)) continue;
				const arg = apiName(f, sport);
				assert.ok(arg in schema.params, `${o.resource}.${o.value} ${sport}.${tool}: no argument ${arg} for field ${f.name}`);
				checked++;
			}
			// A required tool argument must be covered by a required field.
			for (const req of schema.required) {
				const covered = o.required.some((f) => (fieldSports(o, f) ?? [sport]).includes(sport) && apiName(f, sport) === req);
				assert.ok(covered, `${o.resource}.${o.value} ${sport}.${tool}: required argument ${req} has no required field`);
			}
		}
	}
	assert.ok(checked > 300);
});

test('request building for every operation and sport succeeds with sample values', () => {
	for (const o of OPERATIONS) {
		for (const sport of Object.keys(o.tools)) {
			const required = {};
			for (const f of o.required) if ((fieldSports(o, f) ?? [sport]).includes(sport)) required[f.name] = f.kind === 'number' ? 1 : 'x1';
			const additional = {};
			for (const f of o.additional) {
				if (!(fieldSports(o, f) ?? [sport]).includes(sport)) continue;
				additional[f.name] = f.kind === 'boolean' ? true : f.kind === 'number' ? 2 : f.kind === 'dateTime' ? '2025-12-04T00:00:00.000-05:00' : f.options ? f.options[0].value : 'v';
			}
			const args = buildArgs(o, sport, { required, additional });
			const schema = SCHEMA[sport][o.tools[sport]];
			for (const key of Object.keys(args)) assert.ok(key in schema.params, `${sport} ${o.resource}.${o.value}: ${key}`);
		}
	}
});

// 2. Specific request building rules.

test('game get many: nfl ranges use date_from and date_to, dates lose their time', () => {
	const args = buildArgs(op('game', 'getMany'), 'nfl', {
		required: {},
		additional: { from: '2025-09-01T00:00:00.000Z', to: '2025-09-30', season: '2025', week: 3 },
	});
	assert.deepEqual(args, { date_from: '2025-09-01', date_to: '2025-09-30', season: '2025', week: 3 });
	assert.equal(toolFor(op('game', 'getMany'), 'nba').tool, 'list_games');
	assert.equal(toolFor(op('game', 'getMany'), 'tennis').tool, 'get_matches');
});

test('player ids follow the tool: nhl takes an integer, ufc calls it fighter_id', () => {
	assert.deepEqual(buildArgs(op('playerGameLog', 'getMany'), 'nhl', { required: { playerId: '8478402' }, additional: {} }), { player_id: 8478402 });
	assert.deepEqual(buildArgs(op('player', 'get'), 'mma', { required: { playerId: 'abc' }, additional: {} }), { fighter_id: 'abc' });
	assert.equal(toolFor(op('playerGameLog', 'getMany'), 'golf').tool, 'get_player_results');
});

test('game id maps to match, event, bout or tournament ids', () => {
	assert.deepEqual(buildArgs(op('game', 'get'), 'tennis', { required: { gameId: 'm1' }, additional: {} }), { match_id: 'm1' });
	assert.deepEqual(buildArgs(op('game', 'get'), 'mma', { required: { gameId: 'e1' }, additional: {} }), { event_id: 'e1' });
	assert.deepEqual(buildArgs(op('lineMovement', 'getMany'), 'mma', { required: { gameId: 'b1' }, additional: { bookmaker: 'x' } }), { bout_id: 'b1', provider: 'x' });
	assert.deepEqual(buildArgs(op('lineMovement', 'getMany'), 'nhl', { required: { gameId: 'g' }, additional: { bookmaker: 'x' } }), { game_id: 'g', bookmaker: 'x' });
	assert.deepEqual(buildArgs(op('odds', 'getMany'), 'golf', { required: {}, additional: { gameId: 't1' } }), { tournament_id: 't1' });
});

test('required top-level fields apply to the sports that need them', () => {
	assert.deepEqual(buildArgs(op('team', 'getStats'), 'nhl', { required: { team: 'BOS' }, additional: { season: '20252026' } }), { team: 'BOS', season: '20252026' });
	assert.deepEqual(buildArgs(op('team', 'getStats'), 'nba', { required: {}, additional: { team: 'BOS' } }), { team: 'BOS' });
	assert.throws(() => buildArgs(op('team', 'getStats'), 'nhl', { required: { team: '' }, additional: {} }), /Team Name or ID is required/);
	assert.deepEqual(buildArgs(op('standing', 'getMany'), 'golf', { required: { tournamentId: 't9' }, additional: {} }), { tournament_id: 't9' });
	assert.deepEqual(buildArgs(op('player', 'getStats'), 'golf', { required: { playerId: 'p', season: '2025' }, additional: {} }), { player_id: 'p', season: '2025' });
});

test('a field a sport does not take is an error, not a silent filter', () => {
	assert.throws(() => buildArgs(op('game', 'getMany'), 'nhl', { required: {}, additional: { status: 'final' } }), /Status is not available/);
	assert.throws(() => buildArgs(op('game', 'getMany'), 'tennis', { required: {}, additional: { team: 'x' } }), /Team Name or ID is not available/);
});

test('an operation a sport lacks says which sports have it', () => {
	assert.throws(() => toolFor(op('injury', 'getMany'), 'golf'), (e) => /not available for golf/.test(e.message) && /NFL/.test(e.description));
	assert.throws(() => toolFor(op('playerProp', 'getMany'), 'tennis'), /not available/);
});

test('boolean false is kept, blank values are dropped', () => {
	assert.deepEqual(buildArgs(op('player', 'getMany'), 'nhl', { required: { searchTerm: 'mc' }, additional: { active: false, position: '' } }), { query: 'mc', active: false });
});

// 3. Pagination.

const page = (n, next, start = 0) => ok({ games: Array.from({ length: n }, (_, i) => ({ id: start + i })), count: n, next_offset: next }, { 'x-credits-used': '5', 'x-credits-remaining': '100' });

test('return all follows next_offset to the end and sums credits', async () => {
	const { send, calls } = mockSend([page(200, 200, 0), page(200, 400, 200), page(50, null, 400)]);
	const r = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: { season: '2025' }, returnAll: true, limit: 50, send, sleep: noSleep });
	assert.equal(r.rows.length, 450);
	assert.equal(r.requests, 3);
	assert.deepEqual(calls.map((c) => c.offset), [0, 200, 400]);
	assert.ok(calls.every((c) => c.limit === 500 && c.season === '2025'));
	assert.equal(r.creditsUsed, 15);
	assert.equal(r.creditsRemaining, 100);
});

test('return all stops on a repeated page even if next_offset keeps coming', async () => {
	const { send, calls } = mockSend([page(3, 3, 0), page(3, 6, 0), page(3, 9, 0)]);
	const r = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send, sleep: noSleep });
	assert.equal(r.rows.length, 3);
	assert.equal(calls.length, 2);
});

test('return all stops when next_offset does not advance, and on an empty page', async () => {
	const a = mockSend([page(3, 0, 0)]);
	assert.equal((await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send: a.send, sleep: noSleep })).rows.length, 3);
	const b = mockSend([page(2, 2, 0), page(0, 4, 2)]);
	assert.equal((await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send: b.send, sleep: noSleep })).rows.length, 2);
});

test('limit without return all asks for just enough and returns at most limit', async () => {
	const { send, calls } = mockSend([page(120, 120, 0), page(120, 240, 120)]);
	const r = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nba.list_games, args: {}, returnAll: false, limit: 240, send, sleep: noSleep });
	// nba list_games pages 200 at a time: first page asks for 200, the mock returns 120, then asks for the rest.
	assert.equal(calls[0].limit, 200);
	assert.equal(calls[1].limit, 120);
	assert.equal(r.rows.length, 240);
	const small = mockSend([page(10, 10, 0)]);
	const r2 = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: false, limit: 4, send: small.send, sleep: noSleep });
	assert.equal(r2.rows.length, 4);
	assert.equal(small.calls[0].limit, 4);
	assert.equal(small.calls.length, 1);
});

test('tools that do not page make one request and limit trims the rows', async () => {
	const rows = Array.from({ length: 30 }, (_, i) => ({ i }));
	const a = mockSend([ok({ standings: rows })]);
	const r = await fetchRows({ op: op('standing', 'getMany'), schema: SCHEMA.nba.get_standings, args: {}, returnAll: false, limit: 10, send: a.send, sleep: noSleep });
	assert.equal(r.rows.length, 10);
	assert.equal('limit' in a.calls[0], false);
	// A tool that takes limit but not offset gets the limit as an argument.
	const b = mockSend([ok({ props: rows })]);
	const r2 = await fetchRows({ op: op('playerProp', 'getMany'), schema: SCHEMA.nhl.get_player_props, args: {}, returnAll: false, limit: 7, send: b.send, sleep: noSleep });
	assert.equal(b.calls[0].limit, 7);
	assert.equal(r2.rows.length, 7);
});

test('a get operation returns the whole data object as one row', async () => {
	const { send } = mockSend([ok({ id: 'g1', homeTeam: 'A' })]);
	const r = await fetchRows({ op: op('game', 'get'), schema: SCHEMA.nba.get_game, args: { game_id: 'g1' }, returnAll: false, limit: 50, send, sleep: noSleep });
	assert.deepEqual(r.rows, [{ id: 'g1', homeTeam: 'A' }]);
});

test('paging waits for the rate limit window when no requests are left', async () => {
	const waits = [];
	const { send } = mockSend([
		ok({ games: [{ id: 1 }], next_offset: 1 }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '12' }),
		ok({ games: [{ id: 2 }], next_offset: null }),
	]);
	const r = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send, sleep: async (ms) => waits.push(ms) });
	assert.equal(r.rows.length, 2);
	assert.deepEqual(waits, [12000]);
});

// 4. Errors use the API's text.

test('429 waits for Retry-After and retries, then gives up with the API text', async () => {
	const waits = [];
	const good = mockSend([fail(429, 'Rate limit exceeded: 60 requests per minute.', { 'retry-after': '7' }), ok({ games: [{ id: 1 }], next_offset: null })]);
	const r = await fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send: good.send, sleep: async (ms) => waits.push(ms) });
	assert.equal(r.rows.length, 1);
	assert.deepEqual(waits, [7000]);
	const bad = mockSend(Array.from({ length: 4 }, () => fail(429, 'Rate limit exceeded: 60 requests per minute.', { 'retry-after': '2' })));
	await assert.rejects(
		fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send: bad.send, sleep: noSleep }),
		(e) => e.message === 'Rate limit reached (HTTP 429): Rate limit exceeded: 60 requests per minute.' && e.description === 'Retry after 2 seconds.',
	);
});

test('402 and 403 show the API text with a clear label and no retry', async () => {
	const a = mockSend([fail(402, 'Not enough credits: this call costs 10 and you have 3.')]);
	await assert.rejects(
		fetchRows({ op: op('odds', 'getMany'), schema: SCHEMA.nhl.get_odds, args: {}, returnAll: true, limit: 50, send: a.send, sleep: noSleep }),
		(e) => e.message === 'Out of credits (HTTP 402): Not enough credits: this call costs 10 and you have 3.' && e.status === 402,
	);
	const b = mockSend([fail(403, 'This key cannot use odds.')]);
	await assert.rejects(
		fetchRows({ op: op('odds', 'getMany'), schema: SCHEMA.nhl.get_odds, args: {}, returnAll: false, limit: 5, send: b.send, sleep: noSleep }),
		(e) => e.message === 'Access denied (HTTP 403): This key cannot use odds.',
	);
	assert.equal(b.calls.length, 1);
});

test('a failure on a later page is raised, not swallowed', async () => {
	const { send } = mockSend([page(200, 200, 0), fail(402, 'Not enough credits.')]);
	await assert.rejects(fetchRows({ op: op('game', 'getMany'), schema: SCHEMA.nhl.get_games, args: {}, returnAll: true, limit: 50, send, sleep: noSleep }), /Out of credits/);
});

test('apiError falls back to a plain sentence when the body has no text', () => {
	assert.equal(apiError({ status: 402, body: null, headers: {} }).message, 'Out of credits (HTTP 402): Not enough credits for this call.');
	assert.equal(apiError({ status: 500, body: {}, headers: {} }).message, 'Request failed (HTTP 500)');
});

// 5. The node description.

test('every list operation offers Limit, and Return All where its tools page', () => {
	const props = buildProperties();
	for (const o of OPERATIONS.filter((x) => x.list)) {
		const mine = props.filter((p) => p.displayOptions?.show?.resource?.[0] === o.resource && p.displayOptions?.show?.operation?.[0] === o.value);
		assert.ok(mine.some((p) => p.name === 'limit'), `${o.resource}.${o.value} has no Limit`);
		const paged = pagedSports(o);
		assert.equal(mine.some((p) => p.name === 'returnAll'), paged.length > 0, `${o.resource}.${o.value} Return All`);
		assert.ok(mine.some((p) => p.name === 'additionalFields'));
	}
	for (const o of OPERATIONS.filter((x) => !x.list)) {
		const mine = props.filter((p) => p.displayOptions?.show?.resource?.[0] === o.resource && p.displayOptions?.show?.operation?.[0] === o.value);
		assert.ok(!mine.some((p) => p.name === 'limit' || p.name === 'returnAll'));
	}
});

test('the tools that page are the ones the specs say page', () => {
	assert.deepEqual(pagedSports(op('game', 'getMany')).sort(), ['cricket', 'mlb', 'mma', 'nba', 'nfl', 'nhl', 'soccer', 'tennis', 'golf'].sort());
	assert.deepEqual(pagedSports(op('standing', 'getMany')), []);
	assert.ok(!pagedSports(op('odds', 'getMany')).includes('golf'));
});

test("n8n's full response (statusCode, not status) is read correctly", async () => {
	const send = async () => toHttpResult({ statusCode: 200, body: { data: { teams: [{ abbrev: 'BUF' }] } }, headers: {} });
	const o = op('team', 'getMany');
	const { schema } = toolFor(o, 'nhl');
	const out = await fetchRows({ op: o, schema, args: {}, returnAll: false, limit: 5, send, sleep: noSleep });
	assert.equal(out.rows[0].abbrev, 'BUF');
	assert.match(apiError(toHttpResult({ statusCode: 401, body: { error: 'x' }, headers: {} })).message, /HTTP 401/);
});
