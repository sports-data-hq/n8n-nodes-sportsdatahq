import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { BRANDS } from '../nodes/SportsDataHq/tools.generated';

// The cheapest call each brand offers (1 credit, no required arguments), used to check a key.
const TEST_TOOL: Record<string, string> = {
	nhl: 'list_teams',
	nfl: 'list_teams',
	nba: 'list_teams',
	mlb: 'list_teams',
	soccer: 'list_teams',
	tennis: 'list_tournaments',
	golf: 'list_tournaments',
	mma: 'list_events',
	cricket: 'list_teams',
};

const brandStems = BRANDS.map((b) => b.domain.replace('.com', ''));

// Expression pieces, evaluated by n8n when the credential is tested.
const testUrl =
	'={{ $credentials.keyFor === "sportsdatahq" ? "/v1/nba/list_teams" : ' +
	`({${BRANDS.map((b) => `"${b.domain.replace('.com', '')}": "/v1/${TEST_TOOL[b.sport]}"`).join(', ')}})[$credentials.keyFor] }}`;

export class SportsDataHqApi implements ICredentialType {
	name = 'sportsDataHqApi';

	displayName = 'SportsDataHQ API';

	icon: Icon = { light: 'file:../icons/sportsdatahq.svg', dark: 'file:../icons/sportsdatahq.dark.svg' };

	documentationUrl = 'https://sportsdatahq.com';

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

	// Costs 1 credit.
	test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{ $credentials.keyFor === "sportsdatahq" ? "https://api.sportsdatahq.com" : "https://mcp." + $credentials.keyFor + ".com" }}',
			url: testUrl,
			method: 'POST',
			body: {},
		},
	};
}
