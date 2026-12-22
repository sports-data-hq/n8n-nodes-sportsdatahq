# n8n-nodes-sportsdatahq

An [n8n](https://n8n.io) community node for [SportsDataHQ](https://sportsdatahq.com): stats, play-by-play and odds data for nine sports through one node.

Pick a sport, a resource and an operation, and every row of the answer becomes an n8n item that flows into the next node.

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

Saving the credential checks the key with the free balance call, so it costs no credits. A brand key only works for its own sport, and the node says so if you pick another.

## The node

Pick a **Sport**, a **Resource** and an **Operation**, fill in the fields, and every row of the answer becomes an n8n item.

| Resource | Operation | Sports | Credits per call | Result |
| --- | --- | --- | --- | --- |
| Game | Get Many | All nine (tennis and cricket return matches, UFC events, golf tournaments) | 1 to 5 | Return All, Limit |
| Game | Get | All except golf | 0 to 10 | One item |
| Schedule | Get Many | All nine | 0 to 2 | Limit |
| Standing | Get Many | NHL, NFL, NBA, MLB, soccer; tennis returns rankings, golf a tournament leaderboard | 0 to 2 | Limit |
| Team | Get Many | NHL, NFL, NBA, MLB, soccer, cricket | 1 | Limit |
| Team | Get Stats | NHL, NFL, NBA, MLB, soccer | 5 | Limit |
| Player | Get Many | All nine (a name search; UFC searches fighters) | 1 to 2 | Limit |
| Player | Get | NBA, MLB, soccer, tennis, golf, cricket, UFC | 5 | One item |
| Player | Get Stats | NHL, NFL, tennis, golf, cricket | 3 to 5 | One item |
| Player Game Log | Get Many | All except NFL (tennis and cricket return matches, UFC fights, golf tournament results) | 5 | Return All, Limit |
| Injury | Get Many | NHL, NFL, NBA, MLB, soccer | 2 to 5 | Limit |
| Odds | Get Many | All nine (golf returns outright winner odds) | 5 to 10 | Return All (not golf and cricket), Limit |
| Player Prop | Get Many | NHL, NFL, NBA, MLB, soccer | 10 | Limit |
| Line Movement | Get Many | NHL, NFL, NBA, MLB, soccer, UFC, cricket | 10 to 25 | Limit |
| Play | Get Many | NHL, NFL, NBA | 10 | Return All, Limit |

Odds, player props and line movement are market data as the bookmakers posted it. The node does not give advice.

**Fields.** What an operation needs is at the top level (for example Game ID, Player ID, or Search Term). Everything optional is in **Additional Fields**: Date, From, To, Season, Week, Status, Team, League, Bookmaker and the like. Team and League are drop-downs filled from the API (Team costs 1 credit to load) and also accept an expression. A field a sport does not take is not shown, and the node stops with a clear message if an expression sends one anyway.

**Return All and Limit.** Operations that return a list have **Limit** (default 50). Where the API pages (games, player game logs, odds, plays), **Return All** keeps asking for the next page until the API says there is none, and with Return All off the node asks for just enough pages to reach Limit. Pages are as large as the API allows, so Return All costs as few calls as possible. Each page costs the credits of one call. Operations the API does not page make one call and Limit trims the rows.

**Errors.** The node shows the API's own text, labelled by status: `Out of credits (HTTP 402)`, `Access denied (HTTP 403)`, `Rate limit reached (HTTP 429)`. On 429 the node waits for the time the API gives and retries up to three times before it stops. With Return All it also waits for the rate-limit window to reset when no calls are left.

**Output.** One item per row. If a response is an object of arrays grouped by key, such as line movement by bookmaker, each entry becomes a row with the key in `_group`. Get operations return one item with the whole result. With **Include Credits Remaining** (in Options) on, every item gets `_credits_used` and `_credits_remaining`.

**Input items.** The node runs once per input item, so an expression such as `{{ $json.game_id }}` in Game ID fetches one result per upstream row.

## Upgrading from 0.x

Version 1.0.0 of the package contains **two versions of the node**. Workflows built with 0.x keep working unchanged: they stay on node version 1 (Sport, Tool and Parameters (JSON)), and n8n does not offer that version for new nodes. New nodes you add get version 2 (resources and operations). To move a workflow to version 2, add a new SportsDataHQ node, pick the resource and operation that matches your old tool, and delete the old node. The credential is the same, so nothing to set up again. Version 1 will be removed in a later major release, with notice.

## Example workflows

### 1. Daily NBA player props into Google Sheets

1. **Schedule Trigger**: every day at 10:00.
2. **SportsDataHQ**: Sport `NBA`, Resource `Schedule`, Operation `Get Many` (2 credits). Output: one item per game, each with a `game_id`.
3. **SportsDataHQ**: Sport `NBA`, Resource `Player Prop`, Operation `Get Many` (10 credits), Additional Fields > Game ID `{{ $json.game_id }}`. Output: one item per player, market and sportsbook, with the line and over and under odds.
4. **Google Sheets**: Append rows to your props sheet. Map `player_name`, `market`, `bookmaker`, `line`, `over_odds`, `under_odds`.

Cost per day: 2 credits plus 10 per game on the slate.

### 2. NFL line movement alert

1. **Schedule Trigger**: every 30 minutes on game days.
2. **SportsDataHQ**: Sport `NFL`, Resource `Schedule`, Operation `Get Many` (2 credits).
3. **SportsDataHQ**: Sport `NFL`, Resource `Line Movement`, Operation `Get Many` (25 credits), Game ID `{{ $json.game_id }}`. Output: one row per bookmaker snapshot, with the bookmaker in `_group`.
4. **Code** or **Summarize**: compare the latest snapshot with the earliest one per bookmaker.
5. **IF**: continue when the move is larger than your threshold.
6. **Slack** or **Email**: send the alert.

Line movement is the most expensive tool. Filter step 2 to games kicking off soon, or use Odds (10 credits) when you only need the current line.

### 3. NHL standings to Slack

1. **Schedule Trigger**: every morning.
2. **SportsDataHQ**: Sport `NHL`, Resource `Standing`, Operation `Get Many` (2 credits). Output: one item per team.
3. **Sort**: by `points`, descending.
4. **Code** or **Aggregate**: build one message from the first eight teams, for example `{{ $json.teamAbbrev }} {{ $json.points }}`.
5. **Slack**: Send a message to your channel.

## Credit costs

The Credits column above is per call and depends on the sport. Lookups (teams, players, schedules, standings) cost 0 to 2 credits, season and game data 5, play-by-play, odds and props 10, and line movement up to 25. A paged call costs its credits for every page. Plans and the monthly free allowance are on [sportsdatahq.com](https://sportsdatahq.com).

## Keeping the field definitions current

The arguments of every tool are generated from each sport's public OpenAPI spec (`https://api.sportsdatahq.com/v1/<sport>/openapi.json`):

```
npm run generate:schema
```

This rewrites `nodes/SportsDataHq/v2/schema.generated.ts`. The tests check every field of every operation against it, so a renamed argument fails the build instead of a workflow. `npm run generate` does the same for the tool list of version 1.

## Development

```
npm install
npm run lint
npm test
npm run build
```

`scripts/live-test.cjs` runs the version 1 node once against the live API with a key file you pass in; the key is read in-process and never printed. Release steps are in [docs/RELEASE.md](docs/RELEASE.md).

## Terms

Odds and props are pre-game information. See each brand's docs for data timing and rights.

## License

[MIT](LICENSE.md)
