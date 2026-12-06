# Private newsletter connector

The existing public East v. West MCP endpoint stays public and does **not** expose the admin newsletter tools.

## Setup (one time)

ChatGPT's custom MCP connector UI supports OAuth, not a manually supplied API key. Use a standards-compliant OAuth authorization server supporting Authorization Code + PKCE (S256), ChatGPT's registered redirect URI, an MCP resource/audience, and refresh tokens for unattended access. Do not expose private exports through the public endpoint.

Configure the OAuth provider to issue RS256 access tokens for the exact protected resource, with `newsletter:read` scope, and grant access only to the owner's identity. Configure the provider's discovery and client registration (CIMD, DCR, or a predefined client) according to OpenAI's MCP authentication documentation.

In the Vercel production project set:

- `EVW_NEWSLETTER_OAUTH_ISSUER`: exact issuer from the provider's discovery metadata.
- `EVW_NEWSLETTER_OAUTH_JWKS_URL`: trusted HTTPS signing-key endpoint published by that issuer.
- `EVW_NEWSLETTER_OAUTH_RESOURCE`: canonical HTTPS MCP URL, including `/api/mcp-newsletter`.
- `EVW_NEWSLETTER_OAUTH_SUBJECT`: exact allowed owner's subject in the access token (not an email guess).
- `EVW_ADMIN_SECRET`: explicitly configured existing admin secret.

No separate static API key is required or accepted. The MCP resource endpoint fails closed until all five settings exist. It validates signature, issuer, audience, owner subject, expiry, and scope on every call. The authorization server is a separate required component; this repository does not issue OAuth tokens. An unconfigured or unverified OAuth provider is a release blocker for Atlas.

After deployment, configure the ChatGPT custom connector using the canonical private URL and OAuth, authenticate as the approved user, then test all four exports and confirm the public endpoint cannot call the private tool. Verify that refresh-token access works before scheduling recurring work. Never paste credentials into a conversation or commit them. If OAuth cannot be connected, use the existing authenticated browser export instead.

The endpoint implements the standard MCP handshake and tools/list. It exposes exactly one read-only tool, `get_newsletter_export`.

| kind | season | week | episodeType |
|---|---|---|---|
| source_pack | required | completed NFL week (required for weekly recap) | regular by default; optional supported episode type |
| mason_active_brain | required | omitted | omitted |
| westy_active_brain | required | omitted | omitted |
| writing_room | required | omitted | omitted |

The text content is the exact existing administrator export; structured content supplies filename, content type, byte count and SHA-256. The source pack is always the compact version. Never treat a partial/truncated tool result as a complete file; fall back to the authenticated website download. All requests are uncached and no automatic publishing or character-memory editing is exposed.

Example MCP call arguments for a completed Week 13 recap:

```json
{"name":"get_newsletter_export","arguments":{"kind":"source_pack","season":2026,"week":13,"episodeType":"regular"}}
```

Run the targeted tests before release: `npx vitest run tests/newsletter-mcp.test.ts tests/newsletter-oauth.test.ts` and `npm run typecheck`.

## Recurring production

After the Monday game is finalized, retrieve the preceding completed week's compact pack and the latest two Active Brains and Writing Room. Verify the week, completeness, final results, last-published transaction cutoff and previously published episode continuity before writing. Use the actual project instructions and voice references. Create and render-check the complete PDF by Wednesday 06:00 America/Chicago. If the project cannot be selected by the scheduler, return the finished PDF in the scheduled Work task or a user-authorized folder instead. Never publish, edit brains, or deliver to Discord automatically. The existing manual publication workflow is responsible for updating durable character memory after approval.
