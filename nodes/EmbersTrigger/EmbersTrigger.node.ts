import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import {
	embersApiRequest,
	extractArrayResults,
	loadEmbersWorkspaces,
} from '../Embers/GenericFunctions';
import { utf8ToBytes, verifyEmbersWebhookSignature } from './signature';

function readHeader(headers: IDataObject, name: string): string {
	const target = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === target) {
			if (Array.isArray(value)) return String(value[0] ?? '');
			return String(value ?? '');
		}
	}
	return '';
}

export class EmbersTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Embers Trigger',
		name: 'embersTrigger',
		icon: {
			light: 'file:embers.svg',
			dark: 'file:embers.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Receive verified LinkedIn buying-signal webhook events from Embers with automatic HMAC-SHA256 verification',
		defaults: {
			name: 'Embers Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'embersApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'embers',
			},
		],
		properties: [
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
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['lead.created'],
				description: 'Embers webhook event types to subscribe to',
				options: [
					{
						name: 'Lead Changed',
						value: 'lead.changed',
						description: 'A confirmed company or job change occurred on a lead',
					},
					{
						name: 'Lead Created',
						value: 'lead.created',
						description: 'A new ICP-qualified lead surfaced in Embers',
					},
					{
						name: 'Lead Engagement Added',
						value: 'lead.engagement.added',
						description: 'New LinkedIn engagements were recorded for an existing lead',
					},
					{
						name: 'Lead Outreach Updated',
						value: 'lead.outreach_updated',
						description: 'An outreach event (sent, accepted, replied, or bounced) occurred',
					},
					{
						name: 'Lead Status Changed',
						value: 'lead.status_changed',
						description: 'A lead moved to a new pipeline status',
					},
					{
						name: 'Report Generated',
						value: 'report.generated',
						description: 'A workspace report finished generating',
					},
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'ICP Matches Only',
						name: 'icpOnly',
						type: 'boolean',
						default: false,
						description: 'Whether to emit lead events only when data.lead.icp_match is true',
					},
					{
						displayName: 'Ignore Test Events',
						name: 'ignoreTestEvents',
						type: 'boolean',
						default: false,
						description: 'Whether to ignore webhook.test pings once your workflow is live',
					},
					{
						displayName: 'Minimum Lead Score',
						name: 'minScore',
						type: 'number',
						typeOptions: {
							minValue: 0,
							maxValue: 100,
						},
						default: 0,
						description: 'Only emit lead events whose data.lead.score is at least this value',
					},
					{
						displayName: 'Timestamp Tolerance (Seconds)',
						name: 'toleranceSeconds',
						type: 'number',
						typeOptions: {
							minValue: 30,
							maxValue: 3600,
						},
						default: 300,
						description:
							'Maximum allowed age (in seconds) for the webhook-timestamp header to prevent replay attacks',
					},
					{
						displayName: 'Webhook Name',
						name: 'webhookName',
						type: 'string',
						default: 'n8n workflow',
						description: 'Label shown for this endpoint on the Embers Webhooks page',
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

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const workspaceId = this.getNodeParameter('workspaceId') as string;
				const webhookUrl = this.getNodeWebhookUrl('default');
				const webhookData = this.getWorkflowStaticData('node');

				const response = await embersApiRequest.call(
					this,
					'GET',
					`/api/v1/accounts/${encodeURIComponent(workspaceId)}/webhooks/`,
				);
				const endpoints = extractArrayResults(response);

				for (const endpoint of endpoints) {
					if (String(endpoint.url ?? '') === webhookUrl && endpoint.is_enabled !== false) {
						webhookData.webhookId = String(endpoint.uuid ?? endpoint.id ?? '');
						return true;
					}
				}
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const workspaceId = this.getNodeParameter('workspaceId') as string;
				const events = this.getNodeParameter('events') as string[];
				const options = this.getNodeParameter('options', {}) as IDataObject;
				const webhookUrl = this.getNodeWebhookUrl('default');
				const webhookName = String(options.webhookName ?? 'n8n workflow').trim() || 'n8n workflow';

				const created = (await embersApiRequest.call(
					this,
					'POST',
					`/api/v1/accounts/${encodeURIComponent(workspaceId)}/webhooks/`,
					{
						name: webhookName,
						url: webhookUrl,
						event_types: events,
						is_enabled: true,
					},
				)) as IDataObject;

				const webhookData = this.getWorkflowStaticData('node');
				const createdUuid = String(created.uuid ?? created.id ?? '');
				if (!createdUuid) {
					return false;
				}
				webhookData.webhookId = createdUuid;
				if (created.signing_secret) {
					webhookData.signingSecret = String(created.signing_secret);
				}
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const workspaceId = this.getNodeParameter('workspaceId') as string;
				const webhookData = this.getWorkflowStaticData('node');
				const webhookId = String(webhookData.webhookId ?? '');

				if (!webhookId) {
					return true;
				}

				await embersApiRequest.call(
					this,
					'DELETE',
					`/api/v1/accounts/${encodeURIComponent(workspaceId)}/webhooks/${encodeURIComponent(webhookId)}/`,
				);

				delete webhookData.webhookId;
				delete webhookData.signingSecret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const webhookData = this.getWorkflowStaticData('node');
		const signingSecret = String(webhookData.signingSecret ?? '');
		const options = this.getNodeParameter('options', {}) as IDataObject;
		const toleranceSeconds = Number(options.toleranceSeconds ?? 300);

		const headers = this.getHeaderData() as IDataObject;
		const req = this.getRequestObject();
		const res = this.getResponseObject();

		const rawBodySource = (req as unknown as { rawBody?: Uint8Array | string }).rawBody;
		let rawBytes: Uint8Array;
		let parsedBody: IDataObject;

		if (rawBodySource instanceof Uint8Array) {
			rawBytes = rawBodySource;
			try {
				parsedBody = JSON.parse(new TextDecoder('utf-8').decode(rawBytes)) as IDataObject;
			} catch {
				parsedBody = (this.getBodyData() ?? {}) as IDataObject;
			}
		} else if (typeof rawBodySource === 'string') {
			rawBytes = utf8ToBytes(rawBodySource);
			try {
				parsedBody = JSON.parse(rawBodySource) as IDataObject;
			} catch {
				parsedBody = (this.getBodyData() ?? {}) as IDataObject;
			}
		} else {
			parsedBody = (this.getBodyData() ?? {}) as IDataObject;
			rawBytes = utf8ToBytes(JSON.stringify(parsedBody));
		}

		if (signingSecret) {
			const verification = verifyEmbersWebhookSignature({
				signingSecret,
				webhookId: readHeader(headers, 'webhook-id'),
				webhookTimestamp: readHeader(headers, 'webhook-timestamp'),
				webhookSignature: readHeader(headers, 'webhook-signature'),
				rawBody: rawBytes,
				toleranceSeconds,
			});

			if (!verification.valid) {
				res.status(401).json({ error: verification.reason ?? 'Invalid signature' });
				return { noWebhookResponse: true };
			}
		}

		const events = this.getNodeParameter('events', ['lead.created']) as string[];
		const ignoreTestEvents = Boolean(options.ignoreTestEvents);
		const icpOnly = Boolean(options.icpOnly);
		const minScore = Number(options.minScore ?? 0);

		const eventType = String(parsedBody.type ?? '');
		if (eventType === 'webhook.test') {
			if (ignoreTestEvents) {
				return {};
			}
		} else if (!events.includes(eventType)) {
			return {};
		}

		const data = (parsedBody.data ?? {}) as IDataObject;
		const lead = data.lead as IDataObject | undefined;
		if (lead) {
			if (icpOnly && lead.icp_match !== true) {
				return {};
			}
			const score = Number(lead.score ?? 0);
			if (minScore > 0 && score < minScore) {
				return {};
			}
		}

		return {
			workflowData: [this.helpers.returnJsonArray(parsedBody)],
		};
	}
}
