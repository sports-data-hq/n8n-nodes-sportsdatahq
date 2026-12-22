import { VersionedNodeType } from 'n8n-workflow';
import type { INodeTypeBaseDescription, IVersionedNodeType } from 'n8n-workflow';
import { SportsDataHqV1 } from './SportsDataHqV1.node';
import { SportsDataHqV2 } from './SportsDataHqV2.node';

/**
 * Full versioning (https://docs.n8n.io/integrations/creating-nodes/build/reference/node-versioning/).
 * Version 1 is the original tool-plus-JSON node; version 2 uses resources and operations.
 * New workflows get the default version; saved workflows keep the version they were built with.
 */
const baseDescription: INodeTypeBaseDescription = {
	displayName: 'SportsDataHQ',
	name: 'sportsDataHq',
	icon: {
		light: 'file:../../icons/sportsdatahq.svg',
		dark: 'file:../../icons/sportsdatahq.dark.svg',
	},
	group: ['input'],
	description: 'Get stats, schedules, play-by-play and odds data for nine sports',
	defaultVersion: 2,
	usableAsTool: true,
};

export class SportsDataHq extends VersionedNodeType {
	constructor() {
		const nodeVersions: IVersionedNodeType['nodeVersions'] = {
			1: new SportsDataHqV1(),
			2: new SportsDataHqV2(),
		};
		super(nodeVersions, baseDescription);
	}
}
