# n8n-nodes-sportsdatahq

An [n8n](https://n8n.io) community node for [SportsDataHQ](https://sportsdatahq.com): stats, play-by-play and odds data for nine sports through one node.

Pick a sport, pick a tool, and every row of the answer becomes an n8n item that flows into the next node.

| Sport | Brand | Docs |
| --- | --- | --- |
| NHL | PuckAPI | https://puckapi.com/docs |
| NFL | EndzoneAPI | https://endzoneapi.com/docs |
| NBA | DunkAPI | https://dunkapi.com/docs |
| MLB | FastballAPI | https://fastballapi.com/docs |
| Soccer | StrikerAPI | https://strikerapi.com/docs |
| Tennis | AcesAPI | https://acesapi.com/docs |
| Golf | BirdieAPI | https://birdieapi.com/docs |
| UFC | FighterAPI | https://fighterapi.com/docs |
| Cricket | YorkerAPI | https://yorkerapi.com/docs |

SportsDataHQ ([sportsdatahq.com](https://sportsdatahq.com)) is the all-sports account: one key and one credit balance for all nine.

## Install

In n8n, go to **Settings > Community Nodes > Install**, enter `n8n-nodes-sportsdatahq` and accept the prompt. See the [n8n community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/) for self-hosted setups and for n8n Cloud.

## Credentials

Create a **SportsDataHQ API** credential:

- **Key For**: `SportsDataHQ (All Sports)` for a key that works on every sport (starts with `sk_sdhq_`), or one brand (for example `DunkAPI (NBA Only)`) for a brand key (starts with `sk_live_`).
- **API Key**: the key from your dashboard. Free accounts get credits every month.

Saving the credential makes one small call (1 credit) to check the key. A brand key only works for its own sport, and the node says so if you pick another.

## The node

| Field | What it does |
| --- | --- |
| Sport | NHL, NFL, NBA, MLB, soccer, tennis, golf, UFC or cricket. |
| Tool | The tool to call, with its credit cost next to its name. The description lists the arguments it accepts. |
| Parameters (JSON) | Arguments as a JSON object, for example `{"season": 2025, "league": "nba"}`. Expressions work. |
| Common Fields | Date, Game ID, League, Season and Team as plain fields. They are sent only when filled in and override the same key in the JSON. |
| Options | Output (rows or the full response), Rows Field, and Include Credits Remaining. |

**Output.** Responses look like `{"data": {...}}`. By default the node outputs one item per row of the main array in `data` (for example `standings`, `games` or `props`): the longest array is used, or the one named in Rows Field. If `data` is an object of arrays grouped by key, such as line movement by bookmaker, each entry becomes a row with the key in `_group`. Choose **Full Response** for one item holding all of `data`.

**Credits.** With Include Credits Remaining on, every item gets `_credits_used` and `_credits_remaining` from the response headers (`x-credits-used`, `x-credits-remaining`).

**Input items.** The node runs once per input item, so an expression such as `{{ $json.game_id }}` in a field fetches one result per upstream row.

## Example workflows

### 1. Daily NBA player props into Google Sheets

1. **Schedule Trigger**: every day at 10:00.
2. **SportsDataHQ**: Sport `NBA`, Tool `Schedule` (2 credits). Output: one item per game, each with a `game_id`.
3. **SportsDataHQ**: Sport `NBA`, Tool `Player props` (10 credits), Game ID `{{ $json.game_id }}`. Output: one item per player, market and sportsbook, with the line and over and under odds.
4. **Google Sheets**: Append rows to your props sheet. Map `player_name`, `market`, `bookmaker`, `line`, `over_odds`, `under_odds`.

Cost per day: 2 credits plus 10 per game on the slate.

### 2. NFL line movement alert

1. **Schedule Trigger**: every 30 minutes on game days.
2. **SportsDataHQ**: Sport `NFL`, Tool `Schedule` (2 credits).
3. **SportsDataHQ**: Sport `NFL`, Tool `Line movement` (25 credits), Game ID `{{ $json.game_id }}`. Output: one row per bookmaker snapshot, with the bookmaker in `_group`.
4. **Code** or **Summarize**: compare the latest snapshot with the earliest one per bookmaker.
5. **IF**: continue when the move is larger than your threshold.
6. **Slack** or **Email**: send the alert.

Line movement is the most expensive tool. Filter step 2 to games kicking off soon, or use `Odds` (10 credits) when you only need the current line.

### 3. NHL standings to Slack

1. **Schedule Trigger**: every morning.
2. **SportsDataHQ**: Sport `NHL`, Tool `Standings` (2 credits). Output: one item per team.
3. **Sort**: by `points`, descending.
4. **Code** or **Aggregate**: build one message from the first eight teams, for example `{{ $json.teamAbbrev }} {{ $json.points }}`.
5. **Slack**: Send a message to your channel.

## Credit costs

Every tool shows its cost in the Tool list.

| Sport | 1 | 2 | 3 | 5 | 10 | 25 |
| --- | --- | --- | --- | --- | --- | --- |
| NHL | 1 | 3 | | 9 | 13 | 3 |
| NFL | 1 | 5 | | 10 | 11 | 3 |
| NBA | 2 | 5 | | 10 | 9 | 2 |
| MLB | 2 | 5 | | 7 | 9 | |
| Soccer | 2 | 6 | | 10 | 9 | 1 |
| Tennis | 2 | 6 | 3 | 3 | | |
| Golf | 3 | 4 | | 7 | 1 | |
| UFC | 2 | 3 | | 5 | 1 | |
| Cricket | 3 | 3 | | 8 | 4 | |

The columns are credits per call; each cell is how many tools cost that much. Lookups (teams, players, schedules, standings) cost 1 to 2 credits, season and game data 5, play-by-play and odds 10, and the largest history pulls 25. Plans and the monthly free allowance are on [sportsdatahq.com](https://sportsdatahq.com).

## Keeping the tool list current

The tool list is generated from each brand's public OpenAPI spec (`https://mcp.<domain>/openapi.json`):

```
npm run generate
```

This rewrites `nodes/SportsDataHq/tools.generated.ts`. Commit the result when a brand adds a tool.

## Development

```
npm install
npm run lint
npm run build
```

`scripts/live-test.cjs` runs the node's execute logic once against the live API with a key file you pass in; the key is read in-process and never printed.

## Terms

Odds and props are pre-game information. See each brand's docs for data timing and rights.

## License

[MIT](LICENSE.md)
