/** The nine sports and the brand that serves each one. */
export interface BrandInfo {
	sport: string;
	name: string;
	domain: string;
	league: string;
}

export const BRANDS: BrandInfo[] = [
	{
		"sport": "nhl",
		"name": "PuckAPI",
		"domain": "puckapi.com",
		"league": "NHL"
	},
	{
		"sport": "nfl",
		"name": "EndzoneAPI",
		"domain": "endzoneapi.com",
		"league": "NFL"
	},
	{
		"sport": "nba",
		"name": "DunkAPI",
		"domain": "dunkapi.com",
		"league": "NBA"
	},
	{
		"sport": "mlb",
		"name": "FastballAPI",
		"domain": "fastballapi.com",
		"league": "MLB"
	},
	{
		"sport": "soccer",
		"name": "StrikerAPI",
		"domain": "strikerapi.com",
		"league": "Soccer"
	},
	{
		"sport": "tennis",
		"name": "AcesAPI",
		"domain": "acesapi.com",
		"league": "Tennis"
	},
	{
		"sport": "golf",
		"name": "BirdieAPI",
		"domain": "birdieapi.com",
		"league": "Golf"
	},
	{
		"sport": "mma",
		"name": "FighterAPI",
		"domain": "fighterapi.com",
		"league": "UFC"
	},
	{
		"sport": "cricket",
		"name": "YorkerAPI",
		"domain": "yorkerapi.com",
		"league": "Cricket"
	}
];
