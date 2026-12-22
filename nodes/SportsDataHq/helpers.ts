import type { IDataObject } from 'n8n-workflow';

const ALL_SPORTS_HOST = 'https://api.sportsdatahq.com';

/** The URL one tool is called at: the all-sports host or the brand's own host. */
export function buildUrl(keyFor: string, sport: string, tool: string): string {
	if (keyFor === 'sportsdatahq') return `${ALL_SPORTS_HOST}/v1/${sport}/${tool}`;
	return `https://mcp.${keyFor}.com/v1/${tool}`;
}

/**
 * Picks the rows out of a response's `data`: an array as is, otherwise the property that holds the
 * longest array of objects (standings, games, props). Anything else is one row.
 */
export function extractRows(data: unknown, rowsField?: string): IDataObject[] {
	const toRows = (arr: unknown[]): IDataObject[] =>
		arr.map((v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as IDataObject) : { value: v as never }));
	if (Array.isArray(data)) return toRows(data);
	if (data === null || typeof data !== 'object') return data === undefined ? [] : [{ value: data as never }];
	const obj = data as IDataObject;
	if (rowsField) {
		const field = obj[rowsField];
		return Array.isArray(field) ? toRows(field) : [];
	}
	let best: unknown[] | undefined;
	for (const value of Object.values(obj)) {
		if (Array.isArray(value) && (!best || value.length > best.length)) best = value;
	}
	if (best) return toRows(best);
	// An object of arrays keyed by group (line movement by bookmaker): one row per entry, key in _group.
	for (const value of Object.values(obj)) {
		if (value === null || typeof value !== 'object' || Array.isArray(value)) continue;
		const groups = Object.entries(value as IDataObject);
		if (groups.length > 0 && groups.every(([, v]) => Array.isArray(v))) {
			return groups.flatMap(([group, rows]) =>
				toRows(rows as unknown[]).map((row) => ({ _group: group, ...row })),
			);
		}
	}
	return [obj];
}
