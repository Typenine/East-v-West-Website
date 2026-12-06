# Private newsletter connector

The existing public East v. West MCP endpoint stays public and does **not** expose the admin newsletter tools.

## Setup (one time)

- Configure a new random secret of at least 32 characters as `EVW_NEWSLETTER_MCP_KEY` in the Vercel production environment. Do not reuse the existing general MCP key or admin PIN.
- Ensure `EVW_ADMIN_SECRET` is explicitly configured. The private endpoint deliberately fails closed rather than using the legacy default admin PIN.
- Deploy and verify `POST /api/mcp-newsletter` with the header `Authorization: Bearer <EVW_NEWSLETTER_MCP_KEY>`. Never place the key in a URL, prompt, committed file, or shared message.
- Connect this private endpoint only using a client that supports secure bearer authentication. If Dot or ChatGPT's custom connector UI does not support this auth mechanism, use its authenticated browser and the existing Writing Room admin export page instead. Do not make the exports public as a workaround.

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

Run the targeted tests before release: `npx vitest run tests/newsletter-mcp.test.ts` and `npm run typecheck`.

## Recurring production

After the Monday game is finalized, retrieve the preceding completed week's compact pack and the latest two Active Brains and Writing Room. Verify the week, completeness, final results, last-published transaction cutoff and previously published episode continuity before writing. Use the actual project instructions and voice references. Create and render-check the complete PDF by Wednesday 06:00 America/Chicago. If the project cannot be selected by the scheduler, return the finished PDF in the scheduled Work task or a user-authorized folder instead. Never publish, edit brains, or deliver to Discord automatically. The existing manual publication workflow is responsible for updating durable character memory after approval.
