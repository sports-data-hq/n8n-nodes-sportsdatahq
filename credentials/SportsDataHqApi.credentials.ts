import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { BRANDS } from '../nodes/SportsDataHq/tools.generated';

const brandStems = BRANDS.map((b) => b.domain.replace('.com', ''));

export class SportsDataHqApi implements ICredentialType {
	name = 'sportsDataHqApi';

	displayName = 'SportsDataHQ API';

	icon: Icon = { light: 'file:../icons/sportsdatahq.svg', dark: 'file:../icons/sportsdatahq.dark.svg' };

	documentationUrl = 'https://github.com/sports-data-hq/n8n-nodes-sportsdatahq#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Key For',
			name: 'keyFor',
			type: 'options',
			default: 'sportsdatahq',
			description:
				'An all-sports SportsDataHQ key works for every sport. A brand key (PuckAPI, DunkAPI and the rest) works only for its own sport.',
			options: [
				{ name: 'SportsDataHQ (All Sports)', value: 'sportsdatahq' },
				...BRANDS.map((b, i) => ({
					name: `${b.name} (${b.league} Only)`,
					value: brandStems[i],
				})),
			],
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Create a key in your dashboard. All-sports keys start with sk_sdhq_, brand keys with sk_live_.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'x-api-key': '={{$credentials.apiKey}}',
			},
		},
	};

	// GET /v1/balance is free: it reads the key's credit balance without spending a credit or running a tool.
	test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{ $credentials.keyFor === "sportsdatahq" ? "https://api.sportsdatahq.com" : "https://mcp." + $credentials.keyFor + ".com" }}',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
