# Changelog

## 0.1.0

- Added **Embers Trigger** node with automatic webhook lifecycle (`checkExists`, `create`, `delete`), built-in Standard Webhooks HMAC-SHA256 verification (`whsec_`), timestamp replay protection, event filtering, minimum score threshold, and ICP-only filter.
- Added **Embers** action node (`usableAsTool: true`) powered by the Embers REST API covering Workspace, Lead, ICP, and Company resources.
- Added `EmbersApi` credential with Bearer API key authentication and built-in connection test (`GET /api/v1/accounts/`).
