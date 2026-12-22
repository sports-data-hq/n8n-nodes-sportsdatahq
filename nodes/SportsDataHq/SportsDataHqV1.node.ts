import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { BRANDS, TOOLS } from './tools.generated';
import { buildUrl, extractRows } from './helpers';

export { buildUrl, extractRows };

function parseJsonParameters(
	raw: unknown,
	node: IExecuteFunctions,
	itemIndex: number,
): IDataObject {
	if (raw === undefined || raw === null || raw === '') return {};
	if (typeof raw === 'object' && !Array.isArray(raw)) return raw as IDataObject;
	if (typeof raw === 'string') {
		try {
			const parsed: unknown = JSON.parse(raw);
			if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
				return parsed as IDataObject;
			}
		} catch {
			// falls through to the error below
		}
	}
	throw new NodeOperationError(node.getNode(), 'Parameters must be a JSON object', {
		itemIndex,
		description: 'Example: {"season": 2025, "league": "nba"}',
	});
}

/**
 * Version 1 of the node: pick one tool by name and pass its arguments as JSON. Kept unchanged so
 * workflows saved with typeVersion 1 keep working. New workflows get version 2 (resources and operations).
 */
export class SportsDataHqV1 implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SportsDataHQ',
		name: 'sportsDataHq',
		icon: {
			light: 'file:../../icons/sportsdatahq.svg',
			dark: 'file:../../icons/sportsdatahq.dark.svg',
		},
		group: ['input'],
		description: 'Get stats, schedules, play-by-play and odds data for nine sports',
		usableAsTool: true,
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		defaults: {
			name: 'SportsDataHQ',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sportsDataHqApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Sport',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: BRANDS.map((b) => ({
					name: `${b.league} (${b.name})`,
					value: b.sport,
				})),
				default: 'nba',
				description: 'Which sport to get data for',
			},
			{
				displayName: 'Tool Name or ID',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				typeOptions: {
					loadOptionsMethod: 'getTools',
					loadOptionsDependsOn: ['resource'],
				},
				default: 'get_standings',
				hint: 'The credit cost of each tool is shown next to its name',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Parameters (JSON)',
				name: 'parameters',
				type: 'json',
				required: true,
				default: '{}',
				description:
					'Arguments for the tool as a JSON object. The tool list shows which arguments each tool accepts.',
			},
			{
				displayName: 'Common Fields',
				name: 'commonFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				description:
					'Shortcuts for arguments many tools share. They override the same key in the JSON.',
				options: [
					{
						displayName: 'Date',
						name: 'date',
						type: 'string',
						default: '',
						placeholder: '2026-12-04',
						description: 'Day to get, as YYYY-MM-DD',
					},
					{
						displayName: 'Game ID',
						name: 'game_id',
						type: 'string',
						default: '',
						description: 'Game ID as returned by the schedule and games tools',
					},
					{
						displayName: 'League',
						name: 'league',
						type: 'string',
						default: '',
						placeholder: 'wnba',
						description: 'League within the sport, for sports that cover more than one',
					},
					{
						displayName: 'Season',
						name: 'season',
						type: 'string',
						default: '',
						placeholder: '2025',
						description: 'Season, usually as a year',
					},
					{
						displayName: 'Team',
						name: 'team',
						type: 'string',
						default: '',
						placeholder: 'BOS',
						description: 'Team ID or abbreviation',
					},
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Include Credits Remaining',
						name: 'includeCredits',
						type: 'boolean',
						default: false,
						description:
							'Whether to add _credits_used and _credits_remaining to every output item, from the response headers',
					},
					{
						displayName: 'Output',
						name: 'output',
						type: 'options',
						default: 'rows',
						options: [
							{
								name: 'Rows',
								value: 'rows',
								description: 'One item per row of the main data array',
							},
							{
								name: 'Full Response',
								value: 'full',
								description: 'One item holding the whole data object',
							},
						],
					},
					{
						displayName: 'Rows Field',
						name: 'rowsField',
						type: 'string',
						default: '',
						placeholder: 'standings',
						description:
							'Name of the array inside data to use as rows. Leave empty to use the longest array.',
						displayOptions: { show: { output: ['rows'] } },
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getTools(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const sport = this.getCurrentNodeParameter('resource') as string;
				let allSportsKey = false;
				try {
					const credentials = await this.getCredentials('sportsDataHqApi');
					allSportsKey = credentials.keyFor === 'sportsdatahq';
				} catch {
					// no credential chosen yet: list every tool
				}
				return (TOOLS[sport] ?? [])
					.filter((t) => !(allSportsKey && !t.allSports))
					.map((t) => ({
						name: `${t.title} (${t.credits ?? '?'} cr)`,
						value: t.name,
						description: t.params.length ? `${t.name}. Arguments: ${t.params.join(', ')}` : t.name,
					}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('sportsDataHqApi');
		const keyFor = credentials.keyFor as string;

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const sport = this.getNodeParameter('resource', itemIndex) as string;
				const tool = this.getNodeParameter('operation', itemIndex) as string;
				const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
				const common = this.getNodeParameter('commonFields', itemIndex, {}) as IDataObject;

				const brand = BRANDS.find((b) => b.domain === `${keyFor}.com`);
				if (keyFor !== 'sportsdatahq' && brand && brand.sport !== sport) {
					throw new NodeOperationError(
						this.getNode(),
						`This credential is a ${brand.name} key and only works for ${brand.league}`,
						{
							itemIndex,
							description: 'Pick the matching sport, or use an all-sports SportsDataHQ key.',
						},
					);
				}

				const body = parseJsonParameters(
					this.getNodeParameter('parameters', itemIndex, '{}'),
					this,
					itemIndex,
				);
				for (const [key, value] of Object.entries(common)) {
					if (value === '' || value === undefined || value === null) continue;
					body[key] = key === 'season' && /^\d+$/.test(String(value)) ? Number(value) : value;
				}

				const requestOptions: IHttpRequestOptions = {
					method: 'POST',
					url: buildUrl(keyFor, sport, tool),
					body,
					json: true,
					returnFullResponse: true,
				};
				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'sportsDataHqApi',
					requestOptions,
				)) as { body: IDataObject; headers: Record<string, string | string[] | undefined> };

				const data = response.body?.data;
				const rows =
					options.output === 'full'
						? [(data !== null && typeof data === 'object' ? data : { value: data }) as IDataObject]
						: extractRows(data, (options.rowsField as string) || undefined);

				const credits: IDataObject = {};
				if (options.includeCredits) {
					const used = Number(response.headers['x-credits-used']);
					const remaining = Number(response.headers['x-credits-remaining']);
					credits._credits_used = Number.isFinite(used) ? used : null;
					credits._credits_remaining = Number.isFinite(remaining) ? remaining : null;
				}

				for (const row of rows) {
					returnData.push({
						json: { ...row, ...credits },
						pairedItem: { item: itemIndex },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, {
						itemIndex,
						description: error.description ?? undefined,
					});
				}
				throw new NodeApiError(this.getNode(), error as never, { itemIndex });
			}
		}

		return [returnData];
	}
}
