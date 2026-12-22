import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	JsonObject,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';
import { buildUrl } from './helpers';
import { BRANDS } from './tools.generated';
import { buildProperties } from './v2/description';
import { findOperation, type Sport } from './v2/operations';
import { buildArgs, fetchRows, SdhqError, toHttpResult, toolFor, type Send } from './v2/request';
import { LEAGUES, SCHEMA } from './v2/schema.generated';

/** Version 2 of the node: resources and operations with typed fields. */
export class SportsDataHqV2 implements INodeType {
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
		version: 2,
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
		properties: buildProperties(),
	};

	methods = {
		loadOptions: {
			async getLeagues(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const sport = this.getCurrentNodeParameter('sport') as string;
				return (LEAGUES[sport] ?? []).map((l) => ({ name: l.toUpperCase(), value: l }));
			},

			async getTeams(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const sport = this.getCurrentNodeParameter('sport') as Sport;
				if (!SCHEMA[sport]?.list_teams) return [];
				const credentials = await this.getCredentials('sportsDataHqApi');
				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'sportsDataHqApi',
					{
						method: 'POST',
						url: buildUrl(credentials.keyFor as string, sport, 'list_teams'),
						body: {},
						json: true,
					},
				)) as { data?: IDataObject };
				const teams = Object.values(response.data ?? {}).find(Array.isArray) as
					| IDataObject[]
					| undefined;
				return (teams ?? [])
					.map((t) => {
						const value = String(t.abbrev ?? t.abbreviation ?? t.id ?? '');
						return { name: String(t.name ?? value), value };
					})
					.filter((o) => o.value !== '')
					.sort((a, b) => a.name.localeCompare(b.name));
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
				const sport = this.getNodeParameter('sport', itemIndex) as Sport;
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const op = findOperation(resource, operation);
				if (!op)
					throw new NodeOperationError(
						this.getNode(),
						`Unknown operation ${resource}: ${operation}`,
						{ itemIndex },
					);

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

				const required: IDataObject = {};
				for (const field of op.required) {
					if (field.sports && !field.sports.includes(sport)) continue;
					required[field.name] = this.getNodeParameter(field.name, itemIndex, '') as never;
				}
				const additional = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
				const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
				const returnAll = this.getNodeParameter('returnAll', itemIndex, false) as boolean;
				const limit = this.getNodeParameter('limit', itemIndex, 50) as number;

				const { tool, schema } = toolFor(op, sport);
				const args = buildArgs(op, sport, { required, additional });

				const send: Send = async (body) => {
					const request: IHttpRequestOptions = {
						method: 'POST',
						url: buildUrl(keyFor, sport, tool),
						body,
						json: true,
						returnFullResponse: true,
						ignoreHttpStatusErrors: true,
					};
					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'sportsDataHqApi',
						request,
					)) as IN8nHttpFullResponse;
					return toHttpResult(response);
				};

				const result = await fetchRows({
					op,
					schema,
					args,
					returnAll,
					limit,
					send,
					sleep,
				});

				const credits: IDataObject = {};
				if (options.includeCredits) {
					credits._credits_used = result.creditsUsed;
					credits._credits_remaining = result.creditsRemaining;
				}
				for (const row of result.rows) {
					returnData.push({ json: { ...row, ...credits }, pairedItem: { item: itemIndex } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				if (error instanceof SdhqError || error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, {
						itemIndex,
						description: error.description ?? undefined,
					});
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
			}
		}

		return [returnData];
	}
}
