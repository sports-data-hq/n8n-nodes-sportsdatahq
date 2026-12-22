import type { IDataObject, IN8nHttpFullResponse } from 'n8n-workflow';
import { extractRows } from '../helpers';
import { apiName, type FieldDef, type OperationDef, type Sport } from './operations';
import { SCHEMA, type ToolSchema } from './schema.generated';

/** An error with the API's own text, raised for any failed call or invalid input. */
export class SdhqError extends Error {
	description?: string;

	status?: number;

	constructor(message: string, description?: string, status?: number) {
		super(message);
		this.name = 'SdhqError';
		this.description = description;
		this.status = status;
	}
}

export const SPORT_NAMES: Record<string, string> = {
	nhl: 'NHL',
	nfl: 'NFL',
	nba: 'NBA',
	mlb: 'MLB',
	soccer: 'soccer',
	tennis: 'tennis',
	golf: 'golf',
	mma: 'UFC',
	cricket: 'cricket',
};

export interface HttpResult {
	status: number;
	body: unknown;
	headers: Record<string, string | string[] | undefined>;
}

/** n8n's full response calls the status `statusCode`. */
export function toHttpResult(response: Pick<IN8nHttpFullResponse, 'statusCode' | 'body' | 'headers'>): HttpResult {
	return {
		status: response.statusCode,
		body: response.body,
		headers: response.headers as HttpResult['headers'],
	};
}

export type Send = (args: IDataObject) => Promise<HttpResult>;
export type Sleep = (ms: number) => Promise<void>;

export interface FetchResult {
	rows: IDataObject[];
	creditsUsed: number | null;
	creditsRemaining: number | null;
	requests: number;
}

/** The tool that serves an operation in a sport, or an error that lists the sports that have one. */
export function toolFor(op: OperationDef, sport: Sport): { tool: string; schema: ToolSchema } {
	const tool = op.tools[sport];
	const schema = tool ? SCHEMA[sport]?.[tool] : undefined;
	if (!tool || !schema) {
		const available = (Object.keys(op.tools) as Sport[]).map((s) => SPORT_NAMES[s]).join(', ');
		throw new SdhqError(
			`${op.action} is not available for ${SPORT_NAMES[sport] ?? sport}`,
			`It is available for: ${available}.`,
		);
	}
	return { tool, schema };
}

function formatDate(value: unknown): string {
	const text = String(value);
	const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
	return match ? match[1] : text;
}

function coerce(field: FieldDef, jsonType: string, value: unknown): unknown {
	if (field.kind === 'dateTime') return formatDate(value);
	if (jsonType === 'integer' || jsonType === 'number') {
		if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
			return Number(value);
		return value;
	}
	if (jsonType === 'boolean') return typeof value === 'string' ? value === 'true' : Boolean(value);
	if (jsonType === 'string' && typeof value === 'number') return String(value);
	return value;
}

function isBlank(value: unknown): boolean {
	return value === undefined || value === null || value === '';
}

/**
 * Turns the node's parameter values into the API arguments of one operation and sport. Every value is
 * checked against the tool's real arguments, so a field the sport does not take is an error, not a
 * silently ignored filter.
 */
export function buildArgs(
	op: OperationDef,
	sport: Sport,
	values: { required: IDataObject; additional: IDataObject },
): IDataObject {
	const { tool, schema } = toolFor(op, sport);
	const args: IDataObject = {};
	const applies = (f: FieldDef) => !f.sports || f.sports.includes(sport);

	for (const field of op.required.filter(applies)) {
		const raw = values.required[field.name];
		if (isBlank(raw)) throw new SdhqError(`${field.label} is required for ${op.action}`);
		const arg = apiName(field, sport);
		if (!(arg in schema.params)) {
			throw new SdhqError(
				`${field.label} is not available for ${op.action} in ${SPORT_NAMES[sport]}`,
			);
		}
		args[arg] = coerce(field, schema.params[arg], raw) as never;
	}
	for (const field of op.additional.filter(applies)) {
		const raw = values.additional[field.name];
		if (isBlank(raw)) continue;
		const arg = apiName(field, sport);
		if (!(arg in schema.params)) {
			throw new SdhqError(
				`${field.label} is not available for ${op.action} in ${SPORT_NAMES[sport]}`,
				`The ${tool} tool does not take it. Remove it from Additional Fields.`,
			);
		}
		args[arg] = coerce(field, schema.params[arg], raw) as never;
	}
	return args;
}

const STATUS_LABELS: Record<number, string> = {
	400: 'Invalid arguments',
	401: 'Invalid API key',
	402: 'Out of credits',
	403: 'Access denied',
	429: 'Rate limit reached',
};

const STATUS_FALLBACK: Record<number, string> = {
	402: 'Not enough credits for this call.',
	403: 'This key is not allowed to make this call.',
	429: 'Too many requests. Wait a moment and try again.',
};

function headerValue(headers: HttpResult['headers'], name: string): string | undefined {
	const v = headers[name];
	return Array.isArray(v) ? v[0] : v;
}

function secondsHeader(headers: HttpResult['headers'], name: string): number | null {
	const v = headerValue(headers, name);
	if (v === undefined) return null;
	const n = Number(v);
	return Number.isFinite(n) && n >= 0 ? n : null;
}

/** An error built from a failed response, using the text the API sent. */
export function apiError(res: HttpResult): SdhqError {
	const body = (res.body ?? {}) as IDataObject;
	const text = typeof body.error === 'string' ? body.error : STATUS_FALLBACK[res.status];
	const label = STATUS_LABELS[res.status] ?? 'Request failed';
	const message = text ? `${label} (HTTP ${res.status}): ${text}` : `${label} (HTTP ${res.status})`;
	let description: string | undefined;
	if (res.status === 429) {
		const wait =
			secondsHeader(res.headers, 'retry-after') ?? secondsHeader(res.headers, 'x-ratelimit-reset');
		description = wait === null ? undefined : `Retry after ${wait} seconds.`;
	} else if (typeof body.keys_url === 'string') {
		description = `Keys: ${body.keys_url}`;
	}
	return new SdhqError(message, description, res.status);
}

const MAX_RETRY_WAIT_MS = 60_000;
const MAX_RETRIES = 3;
const MAX_REQUESTS = 1000;

/** Sends one request. A 429 waits for the time the API asks for and retries, up to three times. */
async function sendChecked(send: Send, sleep: Sleep, args: IDataObject): Promise<HttpResult> {
	for (let attempt = 0; ; attempt++) {
		const res = await send(args);
		if (res.status >= 200 && res.status < 300) return res;
		if (res.status === 429 && attempt < MAX_RETRIES) {
			const wait =
				secondsHeader(res.headers, 'retry-after') ??
				secondsHeader(res.headers, 'x-ratelimit-reset') ??
				5;
			await sleep(Math.min(Math.max(wait, 1) * 1000, MAX_RETRY_WAIT_MS));
			continue;
		}
		throw apiError(res);
	}
}

function pageSignature(rows: IDataObject[]): string {
	return `${rows.length}:${JSON.stringify(rows[0] ?? null)}:${JSON.stringify(rows[rows.length - 1] ?? null)}`;
}

export interface FetchParams {
	op: OperationDef;
	schema: ToolSchema;
	args: IDataObject;
	returnAll: boolean;
	limit: number;
	send: Send;
	sleep: Sleep;
}

/**
 * Runs an operation. A list is paged with the API's offset and next_offset: Return All keeps asking
 * for the next page until next_offset is empty, a page repeats the one before it, or a page is
 * empty. Without Return All it asks for just enough pages to reach Limit. Tools that do not page
 * make one request and Limit trims the rows.
 */
export async function fetchRows(p: FetchParams): Promise<FetchResult> {
	const { op, schema, send, sleep } = p;
	const result: FetchResult = { rows: [], creditsUsed: null, creditsRemaining: null, requests: 0 };

	const track = (res: HttpResult) => {
		result.requests++;
		const used = secondsHeader(res.headers, 'x-credits-used');
		const remaining = secondsHeader(res.headers, 'x-credits-remaining');
		if (used !== null) result.creditsUsed = (result.creditsUsed ?? 0) + used;
		if (remaining !== null) result.creditsRemaining = remaining;
	};
	const dataOf = (res: HttpResult): unknown => (res.body as IDataObject | undefined)?.data;

	if (!op.list) {
		const res = await sendChecked(send, sleep, p.args);
		track(res);
		const data = dataOf(res);
		result.rows = [
			data !== null && typeof data === 'object' && !Array.isArray(data)
				? (data as IDataObject)
				: { value: data as never },
		];
		return result;
	}

	const hasLimit = 'limit' in schema.params;
	const maxPage = schema.limitMax ?? 200;

	if (!schema.pages) {
		const args = { ...p.args };
		if (hasLimit && !p.returnAll) args.limit = Math.min(p.limit, maxPage);
		else if (hasLimit && p.returnAll) args.limit = maxPage;
		const res = await sendChecked(send, sleep, args);
		track(res);
		const rows = extractRows(dataOf(res));
		result.rows = p.returnAll ? rows : rows.slice(0, p.limit);
		return result;
	}

	let offset = 0;
	let previous = '';
	while (result.requests < MAX_REQUESTS) {
		const want = p.returnAll ? maxPage : Math.min(p.limit - result.rows.length, maxPage);
		const res = await sendChecked(send, sleep, { ...p.args, limit: want, offset });
		track(res);
		const data = dataOf(res);
		const rows = extractRows(data);
		const signature = pageSignature(rows);
		if (rows.length === 0 || signature === previous) break;
		previous = signature;
		result.rows.push(...rows);

		const next = (data as IDataObject | undefined)?.next_offset;
		if (typeof next !== 'number' || next <= offset) break;
		if (!p.returnAll && result.rows.length >= p.limit) break;
		offset = next;

		// Out of requests for this window: wait for it to reset before asking for the next page.
		if (secondsHeader(res.headers, 'x-ratelimit-remaining') === 0) {
			const reset = secondsHeader(res.headers, 'x-ratelimit-reset') ?? 1;
			await sleep(Math.min(Math.max(reset, 1) * 1000, MAX_RETRY_WAIT_MS));
		}
	}
	if (!p.returnAll) result.rows = result.rows.slice(0, p.limit);
	return result;
}
