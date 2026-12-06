import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/mcp/handlers', () => ({
  McpError: class McpError extends Error {
    constructor(public code: string, message: string) { super(message); }
  },
}));
vi.mock('@/app/api/admin/newsletter/brain-export/route', () => ({
  GET: vi.fn(async (_request: unknown) => new Response('# Active Brain', {
    headers: { 'Content-Type': 'text/markdown', 'Content-Disposition': 'attachment; filename="active.md"' },
  })),
}));
vi.mock('@/app/api/admin/newsletter/external-export/route', () => ({
  GET: vi.fn(async (_request: unknown) => new Response('{"request":{"week":13}}', {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="pack.json"' },
  })),
}));

import { dispatchNewsletterExport, newsletterExportRequest, requireNewsletterMcpAuth } from '@/lib/mcp/newsletter-exports';
import { GET as brainExport } from '@/app/api/admin/newsletter/brain-export/route';
import { GET as externalExport } from '@/app/api/admin/newsletter/external-export/route';

const key = 'test-newsletter-key-at-least-32-characters';
const request = (token?: string) => new Request('https://example.test/api/mcp-newsletter', {
  headers: token ? { Authorization: 'Bearer ' + token } : {},
});

beforeEach(() => {
  vi.stubEnv('EVW_NEWSLETTER_MCP_KEY', key);
  vi.stubEnv('EVW_ADMIN_SECRET', 'test-admin-secret');
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

describe('private newsletter MCP export', () => {
  it('rejects missing and wrong credentials and accepts only the scoped key', () => {
    expect(requireNewsletterMcpAuth(request())?.status).toBe(401);
    expect(requireNewsletterMcpAuth(request('wrong-key'))?.status).toBe(403);
    expect(requireNewsletterMcpAuth(request(key))).toBeNull();
  });
  it('fails closed without explicit admin and newsletter secrets', () => {
    vi.stubEnv('EVW_ADMIN_SECRET', '');
    expect(requireNewsletterMcpAuth(request(key))?.status).toBe(503);
    vi.stubEnv('EVW_ADMIN_SECRET', 'test-admin-secret');
    vi.stubEnv('EVW_NEWSLETTER_MCP_KEY', '');
    expect(requireNewsletterMcpAuth(request(key))?.status).toBe(503);
  });
  it('requires a completed week and requests the compact pack', () => {
    expect(() => newsletterExportRequest({ kind: 'source_pack', season: 2026 })).toThrow();
    expect(() => newsletterExportRequest({ kind: 'source_pack', season: 2026, week: 19 })).toThrow();
    const { params } = newsletterExportRequest({ kind: 'source_pack', season: 2026, week: 13 });
    expect(Object.fromEntries(params)).toEqual({
      season: '2026', kind: 'source-pack', episodeType: 'regular', week: '13', packSize: 'compact',
    });
  });
  it('selects the exact active brains and writing room', () => {
    expect(newsletterExportRequest({ kind: 'mason_active_brain', season: 2026 }).params.get('bot')).toBe('mason');
    expect(newsletterExportRequest({ kind: 'westy_active_brain', season: 2026 }).params.get('bot')).toBe('westy');
    expect(newsletterExportRequest({ kind: 'writing_room', season: 2026 }).params.get('kind')).toBe('writing-room');
    expect(() => newsletterExportRequest({ kind: 'full_brain', season: 2026 })).toThrow();
  });
  it('returns the exact export body and integrity metadata', async () => {
    const result = await dispatchNewsletterExport('get_newsletter_export', { kind: 'mason_active_brain', season: 2026 });
    expect(result.markdown).toBe('# Active Brain');
    expect(result.structuredContent).toMatchObject({ filename: 'active.md', bytes: 14, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(brainExport).toHaveBeenCalledOnce();
    expect(externalExport).not.toHaveBeenCalled();
    const req = vi.mocked(brainExport).mock.calls[0][0];
    expect(req.cookies.get('evw_admin')?.value).toBe('test-admin-secret');
  });
  it('rejects unrecognized tools', async () => {
    await expect(dispatchNewsletterExport('publish_newsletter', {})).rejects.toThrow();
  });
});
