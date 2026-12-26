import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	embersApiRequest,
	extractArrayResults,
	loadEmbersWorkspaces,
} from './GenericFunctions';

export class Embers implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Embers',
		name: 'embers',
		icon: {
			light: 'file:embers.svg',
			dark: 'file:embers.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Query Embers LinkedIn buying-signal leads, ICP, openers, engaged companies, and destinations',
		defaults: {
			name: 'Embers',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'embersApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Company',
						value: 'company',
					},
					{
						name: 'ICP',
						value: 'icp',
					},
					{
						name: 'Lead',
						value: 'lead',
					},
					{
						name: 'Workspace',
						value: 'workspace',
					},
				],
				default: 'lead',
			},

			// ─── Company Operations ───────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['company'],
					},
				},
				options: [
					{
						name: 'Block',
						value: 'block',
						description: "Block a lead's company workspace-wide",
						action: 'Block a company',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get engaged companies in your workspace',
						action: 'Get many companies',
					},
				],
				default: 'getAll',
			},

			// ─── ICP Operations ───────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['icp'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get the ideal customer profile for your workspace',
						action: 'Get the ICP',
					},
					{
						name: 'Record Feedback',
						value: 'recordFeedback',
						description: 'Record whether a lead matches your ICP to tune scoring',
						action: 'Record ICP feedback',
					},
				],
				default: 'get',
			},

			// ─── Lead Operations ──────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['lead'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get full profile, signals, and engagement history for a lead',
						action: 'Get a lead',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Search and filter leads in your workspace',
						action: 'Get many leads',
					},
					{
						name: 'Get Today Queue',
						value: 'getTodayQueue',
						description: "Get today's prioritized warm lead queue",
						action: 'Get today queue',
					},
					{
						name: 'Push to Destination',
						value: 'push',
						description: 'Send leads to a connected CRM, Slack, or sequencer',
						action: 'Push leads to a destination',
					},
					{
						name: 'Update Status',
						value: 'updateStatus',
						description: 'Update pipeline status, note, follow-up date, or outcome',
						action: 'Update lead status',
					},
					{
						name: 'Write Opener',
						value: 'writeOpener',
						description: 'Generate a signal-grounded outreach opener draft for a lead',
						action: 'Write an opener for a lead',
					},
				],
				default: 'getAll',
			},

			// ─── Workspace Operations ─────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['workspace'],
					},
				},
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List many Embers workspaces accessible to your account',
						action: 'Get many workspaces',
					},
					{
						name: 'Get Stats',
						value: 'getStats',
						description: 'Get dashboard lead counts and engagement metrics',
						action: 'Get workspace stats',
					},
				],
				default: 'getAll',
			},

			// ─── Shared Workspace Selector ────────────────────────────────────────
			{
				displayName: 'Workspace Name or ID',
				name: 'workspaceId',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getWorkspaces',
				},
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: {
					show: {
						resource: ['company', 'icp', 'lead'],
					},
				},
			},
			{
				displayName: 'Workspace Name or ID',
				name: 'workspaceId',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getWorkspaces',
				},
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: {
					show: {
						resource: ['workspace'],
						operation: ['getStats'],
					},
				},
			},

			// ─── Shared Member UUID ───────────────────────────────────────────────
			{
				displayName: 'Lead UUID',
				name: 'memberUuid',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 8c7f1a2b-3456-7890-abcd-ef1234567890',
				description: 'The Embers UUID of the lead',
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['get', 'updateStatus', 'writeOpener'],
					},
				},
			},
			{
				displayName: 'Lead UUID',
				name: 'memberUuid',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 8c7f1a2b-3456-7890-abcd-ef1234567890',
				description: 'The Embers UUID of the lead',
				displayOptions: {
					show: {
						resource: ['icp'],
						operation: ['recordFeedback'],
					},
				},
			},
			{
				displayName: 'Lead UUID',
				name: 'memberUuid',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 8c7f1a2b-3456-7890-abcd-ef1234567890',
				description: 'The Embers UUID of a lead whose company should be blocked',
				displayOptions: {
					show: {
						resource: ['company'],
						operation: ['block'],
					},
				},
			},

			// ─── Lead: Get Many ───────────────────────────────────────────────────
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 100,
				},
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['getAll'],
					},
				},
			},
			{
				displayName: 'Filters',
				name: 'leadFilters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['getAll'],
					},
				},
				options: [
					{
						displayName: 'ICP Match Only',
						name: 'isIcp',
						type: 'boolean',
						default: true,
						description: 'Whether to return only leads classified as matching your ICP',
					},
					{
						displayName: 'Minimum Score',
						name: 'minScore',
						type: 'number',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
						default: 0,
						description: 'Minimum lead score (0 to 100)',
					},
					{
						displayName: 'Ordering',
						name: 'ordering',
						type: 'options',
						default: '-icp_score',
						description: 'Sort order for returned leads',
						options: [
							{ name: 'Composite Score (High to Low)', value: '-composite_score' },
							{ name: 'ICP Fit (High to Low)', value: '-icp_score' },
							{ name: 'Last Engaged (Newest First)', value: '-last_engaged_at' },
							{ name: 'Total Engagements (High to Low)', value: '-total_engagement_count' },
						],
					},
					{
						displayName: 'Page',
						name: 'page',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 1,
						description: '1-based page number',
					},
					{
						displayName: 'Search Text',
						name: 'search',
						type: 'string',
						default: '',
						description: 'Case-insensitive substring matching name, company, or title',
					},
					{
						displayName: 'Status',
						name: 'status',
						type: 'options',
						default: 'active',
						description: 'Filter by pipeline status',
						options: [
							{ name: 'Active (Pending)', value: 'active' },
							{ name: 'Call Booked', value: 'call_booked' },
							{ name: 'Contacted', value: 'contacted' },
							{ name: 'Dismissed', value: 'dismissed' },
							{ name: 'Not Interested', value: 'not_interested' },
							{ name: 'Replied', value: 'replied' },
						],
					},
				],
			},

			// ─── Lead: Update Status ──────────────────────────────────────────────
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				required: true,
				default: 'contacted',
				description: 'New pipeline status for the lead',
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['updateStatus'],
					},
				},
				options: [
					{ name: 'Active (Pending)', value: 'active' },
					{ name: 'Call Booked', value: 'call_booked' },
					{ name: 'Contacted', value: 'contacted' },
					{ name: 'Dismissed', value: 'dismissed' },
					{ name: 'Not Interested', value: 'not_interested' },
					{ name: 'Replied', value: 'replied' },
				],
			},
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['updateStatus'],
					},
				},
				options: [
					{
						displayName: 'Follow-Up Date',
						name: 'followUpDate',
						type: 'string',
						default: '',
						placeholder: 'YYYY-MM-DD',
						description: 'Follow-up date in YYYY-MM-DD format',
					},
					{
						displayName: 'Note',
						name: 'note',
						type: 'string',
						default: '',
						description: 'Note saved on the lead (max 280 characters)',
					},
					{
						displayName: 'Outcome',
						name: 'outcome',
						type: 'options',
						default: 'reply',
						description: 'Recorded pipeline outcome',
						options: [
							{ name: 'Customer', value: 'customer' },
							{ name: 'Meeting', value: 'meeting' },
							{ name: 'No Response', value: 'no_response' },
							{ name: 'Not Relevant', value: 'not_relevant' },
							{ name: 'Opportunity', value: 'opportunity' },
							{ name: 'Reply', value: 'reply' },
						],
					},
					{
						displayName: 'Outcome Value',
						name: 'outcomeValue',
						type: 'number',
						typeOptions: {
							minValue: 0,
						},
						default: 0,
						description: 'Deal value associated with the outcome',
					},
				],
			},

			// ─── Lead: Write Opener ───────────────────────────────────────────────
			{
				displayName: 'Additional Fields',
				name: 'openerOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['writeOpener'],
					},
				},
				options: [
					{
						displayName: 'Message Type',
						name: 'messageType',
						type: 'options',
						default: 'connection_request',
						description: 'Channel format for the drafted opener',
						options: [
							{ name: 'Comment Reply', value: 'comment_reply' },
							{ name: 'Connection Request', value: 'connection_request' },
							{ name: 'Direct Message', value: 'dm' },
						],
					},
					{
						displayName: 'Style Instructions',
						name: 'styleInstructions',
						type: 'string',
						default: '',
						description: 'Extra guidance for this single opener draft',
					},
					{
						displayName: 'Tone',
						name: 'tone',
						type: 'options',
						default: 'professional',
						description: 'Override the workspace default outreach tone',
						options: [
							{ name: 'Casual', value: 'casual' },
							{ name: 'Direct', value: 'direct' },
							{ name: 'Professional', value: 'professional' },
						],
					},
				],
			},

			// ─── Lead: Push to Destination ────────────────────────────────────────
			{
				displayName: 'Lead UUIDs',
				name: 'memberUuids',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'uuid-1, uuid-2',
				description: 'Comma-separated Embers lead UUIDs (1 to 100 leads)',
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['push'],
					},
				},
			},
			{
				displayName: 'Destination',
				name: 'destination',
				type: 'options',
				required: true,
				default: 'slack',
				description: 'Connected Embers destination to receive the leads',
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['push'],
					},
				},
				options: [
					{ name: 'Attio', value: 'attio' },
					{ name: 'Automation (LinkedIn)', value: 'automation' },
					{ name: 'Email Outreach (Instantly / Smartlead / Emelia)', value: 'email_outreach' },
					{ name: 'Google Sheets', value: 'google_sheets' },
					{ name: 'HubSpot', value: 'hubspot' },
					{ name: 'Multichannel Outreach', value: 'multichannel_outreach' },
					{ name: 'Notion', value: 'notion' },
					{ name: 'Pipedrive', value: 'pipedrive' },
					{ name: 'Salesforce', value: 'salesforce' },
					{ name: 'Slack', value: 'slack' },
					{ name: 'Telegram', value: 'telegram' },
				],
			},
			{
				displayName: 'Additional Fields',
				name: 'pushOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['lead'],
						operation: ['push'],
					},
				},
				options: [
					{
						displayName: 'Configuration UUID',
						name: 'configurationUuid',
						type: 'string',
						default: '',
						description: 'Specific outreach routing configuration UUID for multi-provider setups',
					},
					{
						displayName: 'Ignore Delivery Rules',
						name: 'ignoreRules',
						type: 'boolean',
						default: false,
						description: 'Whether to send even when delivery rules or duplicate checks would skip',
					},
				],
			},

			// ─── ICP: Record Feedback ─────────────────────────────────────────────
			{
				displayName: 'Is ICP Match',
				name: 'isIcp',
				type: 'boolean',
				required: true,
				default: true,
				description: 'Whether this lead matches your ideal customer profile',
				displayOptions: {
					show: {
						resource: ['icp'],
						operation: ['recordFeedback'],
					},
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'icpFeedbackOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['icp'],
						operation: ['recordFeedback'],
					},
				},
				options: [
					{
						displayName: 'Reason',
						name: 'reason',
						type: 'string',
						default: '',
						description: 'Short explanation of why this lead is or is not an ICP match',
					},
				],
			},

			// ─── Company: Get Many ────────────────────────────────────────────────
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 50,
				},
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: {
						resource: ['company'],
						operation: ['getAll'],
					},
				},
			},
			{
				displayName: 'Filters',
				name: 'companyFilters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: {
					show: {
						resource: ['company'],
						operation: ['getAll'],
					},
				},
				options: [
					{
						displayName: 'ICP Companies Only',
						name: 'isIcp',
						type: 'boolean',
						default: true,
						description: 'Whether to include only companies with at least one ICP-matched engager',
					},
					{
						displayName: 'Minimum Engagers',
						name: 'minEngagers',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 1,
						description: 'Minimum number of matching engagers at the company',
					},
					{
						displayName: 'Page',
						name: 'page',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 1,
						description: '1-based page number',
					},
					{
						displayName: 'Search Text',
						name: 'search',
						type: 'string',
						default: '',
						description: 'Case-insensitive substring matching company name, domain, or industry',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getWorkspaces(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadEmbersWorkspaces.call(this);
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'workspace' && operation === 'getAll') {
					const response = await embersApiRequest.call(this, 'GET', '/api/v1/accounts/', undefined, undefined, i);
					const rows = extractArrayResults(response);
					if (rows.length > 0) {
						for (const row of rows) {
							returnData.push({ json: row, pairedItem: { item: i } });
						}
					} else {
						returnData.push({ json: response as IDataObject, pairedItem: { item: i } });
					}
					continue;
				}

				const workspaceId = encodeURIComponent(
					(this.getNodeParameter('workspaceId', i) as string).trim(),
				);
				let responseData: IDataObject | IDataObject[];

				if (resource === 'workspace' && operation === 'getStats') {
					responseData = await embersApiRequest.call(
						this,
						'GET',
						`/api/v1/leads/${workspaceId}/stats/`,
						undefined,
						undefined,
						i,
					);
				} else if (resource === 'lead') {
					if (operation === 'getAll') {
						const limit = this.getNodeParameter('limit', i, 50) as number;
						const filters = this.getNodeParameter('leadFilters', i, {}) as IDataObject;
						const qs: IDataObject = { page_size: limit };
						if (filters.isIcp !== undefined) qs.is_icp = filters.isIcp;
						if (filters.minScore !== undefined && Number(filters.minScore) > 0) {
							qs.min_score = Number(filters.minScore);
						}
						if (filters.ordering) qs.ordering = filters.ordering;
						if (filters.page !== undefined) qs.page = Number(filters.page);
						if (filters.search) qs.search = filters.search;
						if (filters.status) qs.status = filters.status;
						responseData = await embersApiRequest.call(
							this,
							'GET',
							`/api/v1/leads/${workspaceId}/`,
							undefined,
							qs,
							i,
						);
					} else if (operation === 'getTodayQueue') {
						responseData = await embersApiRequest.call(
							this,
							'GET',
							`/api/v1/leads/${workspaceId}/today/`,
							undefined,
							undefined,
							i,
						);
					} else if (operation === 'get') {
						const memberUuid = encodeURIComponent(
							(this.getNodeParameter('memberUuid', i) as string).trim(),
						);
						responseData = await embersApiRequest.call(
							this,
							'GET',
							`/api/v1/leads/${workspaceId}/${memberUuid}/`,
							undefined,
							undefined,
							i,
						);
					} else if (operation === 'updateStatus') {
						const memberUuid = encodeURIComponent(
							(this.getNodeParameter('memberUuid', i) as string).trim(),
						);
						const status = this.getNodeParameter('status', i) as string;
						const fields = this.getNodeParameter('updateFields', i, {}) as IDataObject;
						const body: IDataObject = { status };
						if (fields.note) body.note = fields.note;
						if (fields.followUpDate) body.follow_up_date = fields.followUpDate;
						if (fields.outcome) body.outcome = fields.outcome;
						if (fields.outcomeValue !== undefined && Number(fields.outcomeValue) > 0) {
							body.outcome_value = Number(fields.outcomeValue);
						}
						responseData = await embersApiRequest.call(
							this,
							'POST',
							`/api/v1/leads/${workspaceId}/${memberUuid}/status/`,
							body,
							undefined,
							i,
						);
					} else if (operation === 'writeOpener') {
						const memberUuid = encodeURIComponent(
							(this.getNodeParameter('memberUuid', i) as string).trim(),
						);
						const opts = this.getNodeParameter('openerOptions', i, {}) as IDataObject;
						const body: IDataObject = {};
						if (opts.messageType) body.message_type = opts.messageType;
						if (opts.tone) body.tone = opts.tone;
						if (opts.styleInstructions) body.style_instructions = opts.styleInstructions;
						responseData = await embersApiRequest.call(
							this,
							'POST',
							`/api/v1/leads/${workspaceId}/${memberUuid}/dm/`,
							body,
							undefined,
							i,
						);
					} else if (operation === 'push') {
						const rawUuids = this.getNodeParameter('memberUuids', i) as string;
						const memberUuids = rawUuids
							.split(',')
							.map((entry) => entry.trim())
							.filter(Boolean);
						if (memberUuids.length === 0) {
							throw new NodeOperationError(
								this.getNode(),
								'Provide at least one lead UUID to push',
								{ itemIndex: i },
							);
						}
						const destination = this.getNodeParameter('destination', i) as string;
						const opts = this.getNodeParameter('pushOptions', i, {}) as IDataObject;
						const body: IDataObject = {
							member_uuids: memberUuids,
							destination,
						};
						if (opts.configurationUuid) body.configuration_uuid = opts.configurationUuid;
						if (opts.ignoreRules !== undefined) body.ignore_rules = Boolean(opts.ignoreRules);
						responseData = await embersApiRequest.call(
							this,
							'POST',
							`/api/v1/leads/${workspaceId}/push/`,
							body,
							undefined,
							i,
						);
					} else {
						throw new NodeOperationError(this.getNode(), `Unsupported lead operation: ${operation}`, {
							itemIndex: i,
						});
					}
				} else if (resource === 'icp') {
					if (operation === 'get') {
						responseData = await embersApiRequest.call(
							this,
							'GET',
							`/api/v1/icp/${workspaceId}/`,
							undefined,
							undefined,
							i,
						);
					} else if (operation === 'recordFeedback') {
						const memberUuid = encodeURIComponent(
							(this.getNodeParameter('memberUuid', i) as string).trim(),
						);
						const isIcp = this.getNodeParameter('isIcp', i) as boolean;
						const opts = this.getNodeParameter('icpFeedbackOptions', i, {}) as IDataObject;
						responseData = await embersApiRequest.call(
							this,
							'POST',
							`/api/v1/leads/${workspaceId}/${memberUuid}/icp-feedback/`,
							{
								is_icp: isIcp,
								reason: opts.reason,
							},
							undefined,
							i,
						);
					} else {
						throw new NodeOperationError(this.getNode(), `Unsupported ICP operation: ${operation}`, {
							itemIndex: i,
						});
					}
				} else if (resource === 'company') {
					if (operation === 'getAll') {
						const limit = this.getNodeParameter('limit', i, 50) as number;
						const filters = this.getNodeParameter('companyFilters', i, {}) as IDataObject;
						const qs: IDataObject = { page_size: limit };
						if (filters.isIcp !== undefined) qs.is_icp = filters.isIcp;
						if (filters.minEngagers !== undefined) qs.min_engagers = Number(filters.minEngagers);
						if (filters.page !== undefined) qs.page = Number(filters.page);
						if (filters.search) qs.search = filters.search;
						responseData = await embersApiRequest.call(
							this,
							'GET',
							`/api/v1/leads/${workspaceId}/company-clusters/`,
							undefined,
							qs,
							i,
						);
					} else if (operation === 'block') {
						const memberUuid = encodeURIComponent(
							(this.getNodeParameter('memberUuid', i) as string).trim(),
						);
						responseData = await embersApiRequest.call(
							this,
							'POST',
							`/api/v1/leads/${workspaceId}/${memberUuid}/block-company/`,
							{},
							undefined,
							i,
						);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`Unsupported company operation: ${operation}`,
							{ itemIndex: i },
						);
					}
				} else {
					throw new NodeOperationError(this.getNode(), `Unsupported resource: ${resource}`, {
						itemIndex: i,
					});
				}

				const rows = extractArrayResults(responseData);
				if ((operation === 'getAll' || operation === 'getTodayQueue') && rows.length > 0) {
					for (const row of rows) {
						returnData.push({ json: row, pairedItem: { item: i } });
					}
				} else {
					returnData.push({
						json: responseData as IDataObject,
						pairedItem: { item: i },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: (error as Error).message,
						},
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
