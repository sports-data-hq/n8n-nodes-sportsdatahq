#!/usr/bin/env node
// One live call through the version 1 node's execute() with a small stand-in for n8n's runtime.
//   node scripts/live-test.cjs <key-file> <brand-domain-stem> <sport> <tool>
// Example (2 credits): node scripts/live-test.cjs ./dunkapi.txt dunkapi nba get_standings
// The key is read inside this process and never printed.
const fs = require('node:fs');
const { SportsDataHqV1 } = require('../dist/nodes/SportsDataHq/SportsDataHqV1.node.js');

const [keyFile, keyFor, sport, tool] = process.argv.slice(2);
if (!keyFile || !keyFor || !sport || !tool) {
	console.error('usage: live-test.cjs <key-file> <keyFor> <sport> <tool>');
	process.exit(2);
}
const apiKey = fs.readFileSync(keyFile, 'utf8').trim();

const params = {
	resource: sport,
	operation: tool,
	parameters: '{}',
	commonFields: {},
	options: { includeCredits: true },
};

const ctx = {
	getInputData: () => [{ json: {} }],
	getNode: () => ({ name: 'SportsDataHQ', type: 'sportsDataHq' }),
	getCredentials: async () => ({ keyFor, apiKey }),
	getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
	continueOnFail: () => false,
	helpers: {
		httpRequestWithAuthentication: async (_cred, opts) => {
			const res = await fetch(opts.url, {
				method: opts.method,
				headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
				body: JSON.stringify(opts.body ?? {}),
			});
			const text = await res.text();
			if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
			return {
				body: JSON.parse(text),
				headers: Object.fromEntries(res.headers.entries()),
				statusCode: res.status,
			};
		},
	},
};

(async () => {
	const node = new SportsDataHqV1();
	const [out] = await node.execute.call(ctx);
	const first = out[0] ? out[0].json : {};
	const { _credits_used, _credits_remaining } = first;
	console.log(`items: ${out.length}`);
	console.log(`first item keys: ${Object.keys(first).slice(0, 8).join(', ')}`);
	console.log(`credits used: ${_credits_used}, remaining: ${_credits_remaining}`);
})().catch((e) => {
	console.error('FAILED:', e.message);
	process.exit(1);
});
