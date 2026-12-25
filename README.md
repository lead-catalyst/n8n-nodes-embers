# n8n-nodes-embers

Official community nodes for [Embers](https://useembers.com/) in [n8n](https://n8n.io/).

Embers turns public LinkedIn engagement (reactions, comments, watched profiles, and buyer keywords) into an ICP-scored warm lead queue without requiring a LinkedIn password or Chrome extension. Start with your first 2,000 engagers free, no card to start.

## Nodes Included

### 1. Embers Trigger

Automatically registers, verifies, and cleans up signed Embers webhook endpoints (`POST /api/v1/accounts/{workspaceId}/webhooks/`), verifying every incoming event with Standard Webhooks HMAC-SHA256 (`whsec_...`) and 300-second replay protection. No Code node or `NODE_FUNCTION_ALLOW_BUILTIN=crypto` override required.

Supported events:

- `lead.created` (new ICP-qualified lead)
- `lead.engagement.added` (batched new engagements on an existing lead)
- `lead.status_changed` (pipeline status update)
- `lead.changed` (confirmed company or job change on a lead)
- `lead.outreach_updated` (sent, accepted, replied, or bounced outreach event)
- `report.generated` (workspace report completed)

Built-in filters:

- Event type multi-select
- Ignore `webhook.test` pings once live
- Minimum lead score (`0` to `100`)
- ICP matches only (`data.lead.icp_match === true`)

### 2. Embers (Action & AI Agent Tool)

Exposes `usableAsTool: true` for n8n AI Agent workflows and connects to the Embers REST API (`https://api.useembers.com`).

Resources and operations:

- **Workspace**: Get Many, Get Stats
- **Lead**: Get, Get Many, Get Today Queue, Push to Destination, Update Status, Write Opener
- **ICP**: Get, Record Feedback
- **Company**: Get Many, Block

## Credentials

### Embers API

1. Create a workspace API key in Embers (**Settings** > **API and webhooks**, requires Solo plan or above and workspace admin).
2. Paste the key into the **Embers API** credential in n8n and keep **Base URL** set to `https://api.useembers.com`.
3. Click **Test** to verify access via `GET /api/v1/accounts/`.

## Ready-to-Import Workflow Template

Import [`templates/linkedin-signal-slack-approval-hubspot-heyreach.json`](templates/linkedin-signal-slack-approval-hubspot-heyreach.json) into n8n for a complete 21-node GTM workflow: verified Embers LinkedIn signal intake, URN deduplication, 3-tier ICP routing, AI opener drafting, interactive Slack human-in-the-loop approval, HubSpot contact upsert, HeyReach enrollment, and Embers status or negative ICP feedback writeback.

## Development

```bash
npm install
npm run lint
npm run build
npm test
```

## Publishing (Verified Community Node)

This package uses zero runtime dependencies, zero Node.js built-in module imports, `@n8n/node-cli` strict cloud-support linting, MIT licensing, and `.github/workflows/publish.yml` with npm provenance (`id-token: write`) for n8n Creator Portal verification.

## Support

- Help center: [https://useembers.com/help/integrations/n8n/](https://useembers.com/help/integrations/n8n/)
- Email: viraj@useembers.com

## License

[MIT](LICENSE)
