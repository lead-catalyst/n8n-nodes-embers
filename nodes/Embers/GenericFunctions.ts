import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export type EmbersHookOrExecuteContext =
	| IExecuteFunctions
	| IHookFunctions
	| ILoadOptionsFunctions;

export function normalizeBaseUrl(rawUrl: string): string {
	const trimmed = (rawUrl || 'https://api.useembers.com').trim();
	return trimmed.replace(/\/+$/, '');
}

export function cleanPayload(input: IDataObject): IDataObject {
	const cleaned: IDataObject = {};
	for (const [key, value] of Object.entries(input)) {
		if (value !== undefined && value !== '') {
			cleaned[key] = value;
		}
	}
	return cleaned;
}

export function extractArrayResults(response: unknown): IDataObject[] {
	if (Array.isArray(response)) {
		return response as IDataObject[];
	}
	if (response && typeof response === 'object') {
		const obj = response as IDataObject;
		if (Array.isArray(obj.results)) return obj.results as IDataObject[];
		if (Array.isArray(obj.accounts)) return obj.accounts as IDataObject[];
		if (Array.isArray(obj.leads)) return obj.leads as IDataObject[];
		if (Array.isArray(obj.endpoints)) return obj.endpoints as IDataObject[];
		if (Array.isArray(obj.data)) return obj.data as IDataObject[];
	}
	return [];
}

export async function embersApiRequest(
	this: EmbersHookOrExecuteContext,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
	qs?: IDataObject,
	itemIndex?: number,
): Promise<IDataObject | IDataObject[]> {
	const credentials = await this.getCredentials('embersApi');
	const baseUrl = normalizeBaseUrl(String(credentials.baseUrl ?? 'https://api.useembers.com'));

	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${endpoint}`,
		headers: {
			Accept: 'application/json',
			'Content-Type': 'application/json',
		},
		json: true,
	};

	if (body && Object.keys(body).length > 0) {
		options.body = cleanPayload(body);
	}

	if (qs && Object.keys(qs).length > 0) {
		options.qs = cleanPayload(qs);
	}

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'embersApi',
			options,
		)) as IDataObject | IDataObject[];
	} catch (error) {
		throw new NodeApiError(
			this.getNode(),
			error as JsonObject,
			itemIndex !== undefined ? { itemIndex } : undefined,
		);
	}
}

export async function loadEmbersWorkspaces(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const response = await embersApiRequest.call(this, 'GET', '/api/v1/accounts/');
	const accounts = extractArrayResults(response);
	return accounts
		.map((account) => ({
			name: String(account.name || account.company_name || account.uuid || 'Workspace'),
			value: String(account.uuid || account.id || ''),
		}))
		.filter((option) => Boolean(option.value))
		.sort((a, b) => a.name.localeCompare(b.name));
}
