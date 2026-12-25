import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class EmbersApi implements ICredentialType {
	name = 'embersApi';

	displayName = 'Embers API';

	icon: Icon = {
		light: 'file:../nodes/Embers/embers.svg',
		dark: 'file:../nodes/Embers/embers.dark.svg',
	};

	documentationUrl = 'https://useembers.com/help/integrations/n8n/';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			placeholder: 'emb_live_...',
			description: 'Your Embers workspace API key (Settings > API and webhooks)',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.useembers.com',
			required: true,
			description: 'Base URL of your Embers API host',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/v1/accounts/',
			method: 'GET',
		},
	};
}
