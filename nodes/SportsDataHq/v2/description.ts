import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { BRANDS } from '../tools.generated';
import { apiName, OPERATIONS, RESOURCES, type FieldDef, type OperationDef, type Sport } from './operations';
import { SCHEMA } from './schema.generated';

function defaultFor(field: FieldDef): INodeProperties['default'] {
	if (field.kind === 'boolean') return false;
	if (field.kind === 'number') return field.minValue ?? 0;
	if (field.kind === 'options' && field.options) return field.options[0].value;
	return '';
}

/**
 * The sports a field is shown for: the ones it is declared for, narrowed to those whose tool really
 * takes the argument. Undefined means every sport the operation offers.
 */
export function fieldSports(op: OperationDef, field: FieldDef): Sport[] | undefined {
	const offered = Object.keys(op.tools) as Sport[];
	const supported = offered.filter((sport) => {
		const schema = SCHEMA[sport]?.[op.tools[sport] as string];
		return (!field.sports || field.sports.includes(sport)) && schema && apiName(field, sport) in schema.params;
	});
	return supported.length === offered.length ? undefined : supported;
}

function toProperty(op: OperationDef, field: FieldDef, inCollection: boolean, required: boolean): INodeProperties {
	const prop: INodeProperties = {
		displayName: field.label,
		name: field.name,
		type: field.kind,
		default: defaultFor(field),
		description: field.description,
	};
	if (required) prop.required = true;
	if (field.placeholder) prop.placeholder = field.placeholder;
	if (field.options) prop.options = field.options as INodePropertyOptions[];
	if (field.loadOptionsMethod) {
		prop.typeOptions = {
			loadOptionsMethod: field.loadOptionsMethod,
			loadOptionsDependsOn: ['sport'],
		};
	}
	if (field.kind === 'number' && field.minValue !== undefined) {
		prop.typeOptions = { ...prop.typeOptions, minValue: field.minValue };
	}
	const sports = fieldSports(op, field);
	if (sports) {
		// Inside a collection the sport lives at the root of the node's parameters.
		prop.displayOptions = { show: { [inCollection ? '/sport' : 'sport']: sports } };
	}
	return prop;
}

/** The sports whose tool for an operation pages with offset and next_offset. */
export function pagedSports(op: OperationDef): Sport[] {
	return (Object.entries(op.tools) as [Sport, string][])
		.filter(([sport, tool]) => SCHEMA[sport]?.[tool]?.pages)
		.map(([sport]) => sport);
}

function paginationProperties(op: OperationDef): INodeProperties[] {
	const show = { resource: [op.resource], operation: [op.value] };
	const paged = pagedSports(op);
	const unpaged = (Object.keys(op.tools) as Sport[]).filter((s) => !paged.includes(s));
	const props: INodeProperties[] = [];
	if (paged.length > 0) {
		props.push({
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: { show: { ...show, sport: paged } },
		});
		props.push({
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			description: 'Max number of results to return',
			typeOptions: { minValue: 1 },
			displayOptions: { show: { ...show, sport: paged, returnAll: [false] } },
		});
	}
	if (unpaged.length > 0) {
		props.push({
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			description: 'Max number of results to return',
			typeOptions: { minValue: 1 },
			displayOptions: { show: { ...show, sport: unpaged } },
		});
	}
	return props;
}

export function buildProperties(): INodeProperties[] {
	const props: INodeProperties[] = [
		{
			displayName: 'Sport',
			name: 'sport',
			type: 'options',
			noDataExpression: true,
			options: BRANDS.map((b) => ({ name: b.league, value: b.sport })),
			default: 'nba',
			description: 'Which sport to get data for',
		},
		{
			displayName: 'Resource',
			name: 'resource',
			type: 'options',
			noDataExpression: true,
			options: RESOURCES.map((r) => ({ name: r.name, value: r.value })),
			default: 'game',
		},
	];

	for (const resource of RESOURCES) {
		const ops = OPERATIONS.filter((o) => o.resource === resource.value);
		props.push({
			displayName: 'Operation',
			name: 'operation',
			type: 'options',
			noDataExpression: true,
			displayOptions: { show: { resource: [resource.value] } },
			options: ops.map((o) => ({
				name: o.name,
				value: o.value,
				action: o.action,
				description: o.description,
			})),
			default: 'getMany',
		});
	}

	for (const op of OPERATIONS) {
		const show = { resource: [op.resource], operation: [op.value] };
		for (const field of op.required) {
			const prop = toProperty(op, field, false, true);
			const sports = fieldSports(op, field);
			prop.displayOptions = { show: { ...show, ...(sports ? { sport: sports } : {}) } };
			props.push(prop);
		}
		if (op.list) props.push(...paginationProperties(op));
		props.push({
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			default: {},
			displayOptions: { show },
			options: op.additional.map((f) => toProperty(op, f, true, false)),
		});
	}

	props.push({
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
		],
	});

	return props;
}
