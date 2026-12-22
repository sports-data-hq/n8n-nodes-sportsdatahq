/**
 * The operations of version 2. Each one maps a resource and operation to the tool that serves it in
 * every sport that has one, and lists the fields the user can fill in. The tool names and their
 * accepted arguments come from the OpenAPI specs (schema.generated.ts); request building checks every
 * field against them.
 */

export type Sport =
	| 'nhl'
	| 'nfl'
	| 'nba'
	| 'mlb'
	| 'soccer'
	| 'tennis'
	| 'golf'
	| 'mma'
	| 'cricket';

export interface FieldOption {
	name: string;
	value: string;
}

export interface FieldDef {
	/** n8n parameter name. */
	name: string;
	label: string;
	kind: 'string' | 'number' | 'boolean' | 'options' | 'dateTime';
	description: string;
	/** Name of the API argument: one name for every sport, or one per sport. */
	api: string | Partial<Record<Sport, string>>;
	/** Show the field only for these sports. */
	sports?: Sport[];
	options?: FieldOption[];
	loadOptionsMethod?: 'getTeams' | 'getLeagues';
	placeholder?: string;
	minValue?: number;
}

export interface OperationDef {
	/** n8n resource value. */
	resource: string;
	/** n8n operation value. */
	value: 'get' | 'getMany' | 'getStats';
	/** Operation name, Title Case. */
	name: string;
	/** Action string, sentence case, no articles. */
	action: string;
	description: string;
	/** Tool name per sport. A sport that is missing does not offer the operation. */
	tools: Partial<Record<Sport, string>>;
	/** True when the operation returns one item per row. False returns one item with the whole result. */
	list: boolean;
	/** Fields the operation needs, shown at the top level. */
	required: FieldDef[];
	/** Optional fields, shown in the Additional Fields collection. */
	additional: FieldDef[];
}

export interface ResourceDef {
	value: string;
	name: string;
}

export const RESOURCES: ResourceDef[] = [
	{ value: 'game', name: 'Game' },
	{ value: 'injury', name: 'Injury' },
	{ value: 'lineMovement', name: 'Line Movement' },
	{ value: 'odds', name: 'Odds' },
	{ value: 'play', name: 'Play' },
	{ value: 'player', name: 'Player' },
	{ value: 'playerGameLog', name: 'Player Game Log' },
	{ value: 'playerProp', name: 'Player Prop' },
	{ value: 'schedule', name: 'Schedule' },
	{ value: 'standing', name: 'Standing' },
	{ value: 'team', name: 'Team' },
];

const DATE_NOTE = 'Date as YYYY-MM-DD';

const season: FieldDef = {
	name: 'season',
	label: 'Season',
	kind: 'string',
	api: 'season',
	placeholder: '2025',
	description: 'Season, usually as the starting year',
};
const team: FieldDef = {
	name: 'team',
	label: 'Team Name or ID',
	kind: 'options',
	loadOptionsMethod: 'getTeams',
	api: 'team',
	description:
		'Team to filter by. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};
const league: FieldDef = {
	name: 'league',
	label: 'League Name or ID',
	kind: 'options',
	loadOptionsMethod: 'getLeagues',
	api: 'league',
	description:
		'League within the sport, for sports that cover more than one. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};
const date: FieldDef = {
	name: 'date',
	label: 'Date',
	kind: 'dateTime',
	api: 'date',
	description: 'Day to get. Only the date part is used',
};
const from: FieldDef = {
	name: 'from',
	label: 'From',
	kind: 'dateTime',
	api: { nfl: 'date_from' },
	description: `First day of a range. ${DATE_NOTE}`,
};
const to: FieldDef = {
	name: 'to',
	label: 'To',
	kind: 'dateTime',
	api: { nfl: 'date_to' },
	description: `Last day of a range. ${DATE_NOTE}`,
};
const week: FieldDef = {
	name: 'week',
	label: 'Week',
	kind: 'number',
	api: 'week',
	sports: ['nfl'],
	minValue: 1,
	description: 'Week of the season',
};
const bookmaker: FieldDef = {
	name: 'bookmaker',
	label: 'Bookmaker',
	kind: 'string',
	api: 'bookmaker',
	description: 'Only data from this bookmaker',
};
const seasonType: FieldDef = {
	name: 'seasonType',
	label: 'Season Type',
	kind: 'string',
	api: 'season_type',
	placeholder: 'regular',
	description:
		'Part of the season, such as regular or playoffs. The accepted values depend on the sport',
};

/** Argument that names a game in each sport: tennis and cricket call it a match, UFC an event. */
const GAME_ID_API: Partial<Record<Sport, string>> = {
	nhl: 'game_id',
	nfl: 'game_id',
	nba: 'game_id',
	mlb: 'game_id',
	soccer: 'game_id',
	tennis: 'match_id',
	cricket: 'match_id',
	mma: 'event_id',
};
const GAME_ID_NOTE =
	'ID as returned by Game > Get Many. For tennis and cricket this is the match ID, for UFC the event ID';

const playerId: FieldDef = {
	name: 'playerId',
	label: 'Player ID',
	kind: 'string',
	api: {
		mma: 'fighter_id',
		nhl: 'player_id',
		nfl: 'player_id',
		nba: 'player_id',
		mlb: 'player_id',
		soccer: 'player_id',
		tennis: 'player_id',
		golf: 'player_id',
		cricket: 'player_id',
	},
	description: 'ID as returned by Player > Get Many. For UFC this is the fighter ID',
};

export const OPERATIONS: OperationDef[] = [
	{
		resource: 'game',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many games',
		description:
			'Retrieve a list of games with scores and teams. Tennis and cricket return matches, UFC events, golf tournaments.',
		tools: {
			nhl: 'get_games',
			nfl: 'get_games',
			mlb: 'get_games',
			nba: 'list_games',
			soccer: 'list_games',
			tennis: 'get_matches',
			cricket: 'get_matches',
			mma: 'list_events',
			golf: 'list_tournaments',
		},
		list: true,
		required: [],
		additional: [
			date,
			from,
			to,
			season,
			week,
			{
				name: 'status',
				label: 'Status',
				kind: 'string',
				api: 'status',
				placeholder: 'final',
				description: 'Only games in this status. The accepted values depend on the sport',
			},
			team,
			league,
		],
	},
	{
		resource: 'game',
		value: 'get',
		name: 'Get',
		action: 'Get game',
		description:
			'Retrieve a game with its detail. Tennis and cricket return a match, UFC an event. Not available for golf.',
		tools: {
			nhl: 'get_game_detail',
			nfl: 'get_game_detail',
			nba: 'get_game',
			mlb: 'get_game',
			soccer: 'get_game',
			tennis: 'get_match',
			cricket: 'get_match',
			mma: 'get_event',
		},
		list: false,
		required: [
			{
				name: 'gameId',
				label: 'Game ID',
				kind: 'string',
				api: GAME_ID_API,
				description: GAME_ID_NOTE,
			},
		],
		additional: [league],
	},
	{
		resource: 'schedule',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many scheduled games',
		description: 'Retrieve a list of upcoming games, by default for the next 7 days',
		tools: {
			nhl: 'get_schedule',
			nfl: 'get_schedule',
			nba: 'get_schedule',
			mlb: 'get_schedule',
			soccer: 'get_schedule',
			tennis: 'get_schedule',
			golf: 'get_schedule',
			mma: 'get_schedule',
			cricket: 'get_schedule',
		},
		list: true,
		required: [],
		additional: [
			date,
			from,
			to,
			{
				name: 'days',
				label: 'Days',
				kind: 'number',
				api: 'days',
				minValue: 1,
				description: 'How many days ahead to look',
			},
			week,
			team,
			league,
		],
	},
	{
		resource: 'standing',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many standings',
		description:
			'Retrieve a list of standings. Tennis returns the rankings, golf the leaderboard of a tournament.',
		tools: {
			nhl: 'get_standings',
			nfl: 'get_standings',
			nba: 'get_standings',
			mlb: 'get_standings',
			soccer: 'get_standings',
			tennis: 'get_rankings',
			golf: 'get_leaderboard',
		},
		list: true,
		required: [
			{
				name: 'tournamentId',
				label: 'Tournament ID',
				kind: 'string',
				api: 'tournament_id',
				sports: ['golf'],
				description: 'Tournament to get the leaderboard for, as returned by Game > Get Many',
			},
		],
		additional: [
			season,
			{
				name: 'conference',
				label: 'Conference',
				kind: 'string',
				api: 'conference',
				sports: ['nhl', 'nfl', 'nba'],
				description: 'Only this conference',
			},
			{
				name: 'division',
				label: 'Division',
				kind: 'string',
				api: 'division',
				sports: ['nhl', 'nfl'],
				description: 'Only this division',
			},
			league,
		],
	},
	{
		resource: 'team',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many teams',
		description: 'Retrieve a list of teams',
		tools: {
			nhl: 'list_teams',
			nfl: 'list_teams',
			nba: 'list_teams',
			mlb: 'list_teams',
			soccer: 'list_teams',
			cricket: 'list_teams',
		},
		list: true,
		required: [],
		additional: [
			season,
			{
				name: 'conference',
				label: 'Conference',
				kind: 'string',
				api: 'conference',
				sports: ['nhl', 'nfl'],
				description: 'Only this conference',
			},
			{
				name: 'division',
				label: 'Division',
				kind: 'string',
				api: 'division',
				sports: ['nhl', 'nfl'],
				description: 'Only this division',
			},
			league,
		],
	},
	{
		resource: 'team',
		value: 'getStats',
		name: 'Get Stats',
		action: 'Get team stats',
		description: 'Retrieve season stats for teams',
		tools: {
			nhl: 'get_team_stats',
			nfl: 'get_team_stats',
			nba: 'get_team_stats',
			mlb: 'get_team_stats',
			soccer: 'get_team_stats',
		},
		list: true,
		required: [
			{
				...team,
				sports: ['nhl', 'nfl'],
				description:
					'Team to get stats for. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
		],
		additional: [
			{ ...team, sports: ['nba', 'mlb', 'soccer'] },
			season,
			{ ...seasonType, sports: ['nfl', 'nba'] },
			league,
		],
	},
	{
		resource: 'player',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many players',
		description: 'Search players by name. UFC searches fighters.',
		tools: {
			nhl: 'search_players',
			nfl: 'search_players',
			nba: 'search_players',
			mlb: 'search_players',
			soccer: 'search_players',
			tennis: 'search_players',
			golf: 'search_players',
			cricket: 'search_players',
			mma: 'search_fighters',
		},
		list: true,
		required: [
			{
				name: 'searchTerm',
				label: 'Search Term',
				kind: 'string',
				api: 'query',
				placeholder: 'Connor',
				description: 'Part of the player name to search for',
			},
		],
		additional: [
			{ ...team, sports: ['nhl', 'nfl', 'soccer'] },
			{
				name: 'position',
				label: 'Position',
				kind: 'string',
				api: 'position',
				sports: ['nhl', 'nfl'],
				description: 'Only players in this position',
			},
			{
				name: 'active',
				label: 'Active',
				kind: 'boolean',
				api: 'active',
				sports: ['nhl', 'nfl'],
				description: 'Whether to return only active players',
			},
			{
				name: 'country',
				label: 'Country',
				kind: 'string',
				api: 'country',
				sports: ['tennis'],
				description: 'Only players from this country',
			},
			{
				name: 'weightClass',
				label: 'Weight Class',
				kind: 'string',
				api: 'weight_class',
				sports: ['mma'],
				description: 'Only fighters in this weight class',
			},
			league,
		],
	},
	{
		resource: 'player',
		value: 'get',
		name: 'Get',
		action: 'Get player',
		description: 'Retrieve a player profile. UFC returns a fighter. Not available for NHL and NFL.',
		tools: {
			nba: 'get_player',
			mlb: 'get_player',
			soccer: 'get_player',
			tennis: 'get_player',
			golf: 'get_player',
			cricket: 'get_player',
			mma: 'get_fighter',
		},
		list: false,
		required: [playerId],
		additional: [league],
	},
	{
		resource: 'player',
		value: 'getStats',
		name: 'Get Stats',
		action: 'Get player stats',
		description: 'Retrieve stats for a player. Not available for NBA, MLB, soccer and UFC.',
		tools: {
			nhl: 'get_player_stats',
			nfl: 'get_player_stats',
			tennis: 'get_player_stats',
			golf: 'get_player_stats',
			cricket: 'get_player_stats',
		},
		list: false,
		required: [
			playerId,
			{ ...season, sports: ['golf'], description: 'Season to get stats for, as the starting year' },
		],
		additional: [
			{ ...season, sports: ['nfl', 'tennis', 'cricket'] },
			{ ...seasonType, sports: ['nfl'] },
			{
				name: 'career',
				label: 'Career',
				kind: 'boolean',
				api: 'career',
				sports: ['nfl'],
				description: 'Whether to return career totals',
			},
			{
				name: 'format',
				label: 'Format',
				kind: 'string',
				api: 'format',
				sports: ['cricket'],
				placeholder: 't20',
				description: 'Match format to get stats for',
			},
			league,
		],
	},
	{
		resource: 'playerGameLog',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many player game logs',
		description:
			'Retrieve a list of the games a player took part in. Tennis and cricket return matches, UFC fights, golf tournament results.',
		tools: {
			nhl: 'get_player_game_log',
			nba: 'get_player_games',
			mlb: 'get_player_games',
			soccer: 'get_player_games',
			tennis: 'get_player_matches',
			cricket: 'get_player_matches',
			mma: 'get_fighter_fights',
			golf: 'get_player_results',
		},
		list: true,
		required: [playerId],
		additional: [
			season,
			{ ...seasonType, api: { nhl: 'game_type' }, sports: ['nhl', 'nba', 'mlb'] },
			{
				name: 'opponent',
				label: 'Opponent',
				kind: 'string',
				api: 'opponent',
				sports: ['nhl', 'nba', 'soccer'],
				description: 'Only games against this opponent',
			},
			{
				name: 'order',
				label: 'Order',
				kind: 'options',
				api: 'order',
				sports: ['nhl'],
				options: [
					{ name: 'Newest First', value: 'desc' },
					{ name: 'Oldest First', value: 'asc' },
				],
				description: 'Order of the games',
			},
			league,
		],
	},
	{
		resource: 'injury',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many injuries',
		description: 'Retrieve a list of injury reports',
		tools: {
			nhl: 'get_injuries',
			nfl: 'get_injuries',
			nba: 'get_injuries',
			mlb: 'get_injuries',
			soccer: 'get_injuries',
		},
		list: true,
		required: [],
		additional: [
			team,
			{ ...date, sports: ['nhl', 'nba', 'mlb'] },
			{ ...season, sports: ['nfl'] },
			week,
			{
				name: 'status',
				label: 'Status',
				kind: 'string',
				api: 'status',
				sports: ['nfl'],
				description: 'Only players with this injury status',
			},
			{
				name: 'player',
				label: 'Player',
				kind: 'string',
				api: 'player',
				sports: ['nhl', 'nfl', 'nba'],
				description: 'Only this player, by name',
			},
			league,
		],
	},
	{
		resource: 'odds',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many odds',
		description:
			'Retrieve a list of market odds snapshots by game. Prices are market data, not advice. Golf returns outright winner odds.',
		tools: {
			nhl: 'get_odds',
			nfl: 'get_odds',
			nba: 'get_odds',
			mlb: 'get_odds',
			soccer: 'get_odds',
			tennis: 'get_odds',
			mma: 'get_odds',
			cricket: 'get_odds',
			golf: 'get_winner_odds',
		},
		list: true,
		required: [],
		additional: [
			{
				name: 'gameId',
				label: 'Game ID',
				kind: 'string',
				api: { ...GAME_ID_API, golf: 'tournament_id' },
				description: `${GAME_ID_NOTE}. For golf this is the tournament ID`,
			},
			date,
			{
				name: 'endDate',
				label: 'End Date',
				kind: 'dateTime',
				api: 'end_date',
				description: `Last day of a range that starts at Date. ${DATE_NOTE}`,
			},
			{ ...season, sports: ['nhl', 'nfl', 'soccer', 'cricket', 'golf'] },
			{ ...team, sports: ['nhl', 'nfl', 'soccer'] },
			{ ...bookmaker, sports: ['nhl', 'nfl', 'golf'] },
			league,
		],
	},
	{
		resource: 'playerProp',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many player props',
		description:
			'Retrieve a list of player prop lines posted by bookmakers. Prices are market data, not advice.',
		tools: {
			nhl: 'get_player_props',
			nfl: 'get_player_props',
			nba: 'get_player_props',
			mlb: 'get_player_props',
			soccer: 'get_player_props',
		},
		list: true,
		required: [],
		additional: [
			{
				name: 'gameId',
				label: 'Game ID',
				kind: 'string',
				api: 'game_id',
				description: 'Only props for this game, as returned by Game > Get Many',
			},
			{
				name: 'playerId',
				label: 'Player ID',
				kind: 'string',
				api: 'player_id',
				description: 'Only props for this player, as returned by Player > Get Many',
			},
			{
				name: 'market',
				label: 'Market',
				kind: 'string',
				api: 'market',
				placeholder: 'points',
				description: 'Only this market. The accepted values depend on the sport',
			},
			bookmaker,
			{
				name: 'fromDate',
				label: 'From Date',
				kind: 'dateTime',
				api: 'from_date',
				sports: ['nhl', 'nba', 'mlb', 'soccer'],
				description: `First day of a range. ${DATE_NOTE}`,
			},
			{
				name: 'toDate',
				label: 'To Date',
				kind: 'dateTime',
				api: 'to_date',
				sports: ['nhl', 'nba', 'mlb', 'soccer'],
				description: `Last day of a range. ${DATE_NOTE}`,
			},
			{ ...season, sports: ['nfl'] },
			{
				name: 'snapshotType',
				label: 'Snapshot Type',
				kind: 'string',
				api: 'snapshot_type',
				placeholder: 'closing',
				description:
					'Which snapshot of each line to return. The accepted values depend on the sport',
			},
			league,
		],
	},
	{
		resource: 'lineMovement',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many line movements',
		description:
			'Retrieve a list of how market lines for a game moved over time. Prices are market data, not advice.',
		tools: {
			nhl: 'get_line_movement',
			nfl: 'get_line_movement',
			nba: 'get_line_movement',
			mlb: 'get_line_movement',
			soccer: 'get_line_movement',
			mma: 'get_line_movement',
			cricket: 'get_line_movement',
		},
		list: true,
		required: [
			{
				name: 'gameId',
				label: 'Game ID',
				kind: 'string',
				api: { ...GAME_ID_API, mma: 'bout_id' },
				description:
					'ID as returned by Game > Get Many. For tennis and cricket this is the match ID, for UFC the bout ID',
			},
		],
		additional: [
			{
				...bookmaker,
				api: {
					nhl: 'bookmaker',
					nfl: 'bookmaker',
					cricket: 'bookmaker',
					nba: 'provider',
					mlb: 'provider',
					soccer: 'provider',
					mma: 'provider',
				},
			},
			{
				name: 'allSnapshots',
				label: 'All Snapshots',
				kind: 'boolean',
				api: 'all_snapshots',
				sports: ['nfl', 'nba', 'mlb', 'soccer', 'mma'],
				description: 'Whether to return every snapshot instead of a summary',
			},
			league,
		],
	},
	{
		resource: 'play',
		value: 'getMany',
		name: 'Get Many',
		action: 'Get many plays',
		description: 'Retrieve a list of play-by-play events. Available for NHL, NFL and NBA.',
		tools: { nhl: 'get_plays', nfl: 'get_plays', nba: 'get_plays' },
		list: true,
		required: [],
		additional: [
			{
				name: 'gameId',
				label: 'Game ID',
				kind: 'string',
				api: 'game_id',
				description: 'Only plays of this game, as returned by Game > Get Many',
			},
			season,
			week,
			{ ...team, sports: ['nhl', 'nba'] },
			{
				name: 'playerId',
				label: 'Player ID',
				kind: 'string',
				api: 'player_id',
				sports: ['nhl', 'nba'],
				description: 'Only plays of this player, as returned by Player > Get Many',
			},
			{
				name: 'period',
				label: 'Period',
				kind: 'number',
				api: 'period',
				sports: ['nhl', 'nba'],
				minValue: 1,
				description: 'Only plays in this period',
			},
			{
				name: 'playType',
				label: 'Play Type',
				kind: 'string',
				api: 'play_type',
				sports: ['nfl'],
				placeholder: 'pass',
				description: 'Only plays of this type',
			},
			league,
		],
	},
];

export function findOperation(resource: string, operation: string): OperationDef | undefined {
	return OPERATIONS.find((o) => o.resource === resource && o.value === operation);
}

/** The API argument a field maps to in a sport: its per-sport name, else the snake_case of its parameter name. */
export function apiName(field: FieldDef, sport: Sport): string {
	if (typeof field.api === 'string') return field.api;
	return field.api[sport] ?? snake(field.name);
}

function snake(s: string): string {
	return s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}
