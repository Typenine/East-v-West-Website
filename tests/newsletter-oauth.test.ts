import { generateKeyPairSync, sign } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newsletterOAuthConfig, newsletterResourceMetadata, requireNewsletterOAuth, verifyNewsletterAccessToken } from '@/lib/mcp/newsletter-oauth';

const issuer = 'https://identity.example.test/';
const resource = 'https://league.example.test/api/mcp-newsletter';
const subject = 'owner-123';
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...keys.publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
const config = { issuer, resource, subject, jwksUrl: 'https://identity.example.test/jwks' };
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function token(overrides: Record<string, unknown> = {}) {
  const claims = { iss: issuer, aud: resource, sub: subject, scope: 'newsletter:read', exp: Math.floor(Date.now() / 1000) + 600, ...overrides };
  const payload = b64({ alg: 'RS256', kid: jwk.kid }) + '.' + b64(claims);
  return payload + '.' + sign('RSA-SHA256', Buffer.from(payload), keys.privateKey).toString('base64url');
}
function request(accessToken?: string) {
  return new Request(resource, { headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : {} });
}
beforeEach(() => {
  vi.stubEnv('EVW_ADMIN_SECRET', 'test-admin-secret');
  vi.stubEnv('EVW_NEWSLETTER_OAUTH_ISSUER', issuer);
  vi.stubEnv('EVW_NEWSLETTER_OAUTH_JWKS_URL', config.jwksUrl);
  vi.stubEnv('EVW_NEWSLETTER_OAUTH_RESOURCE', resource);
  vi.stubEnv('EVW_NEWSLETTER_OAUTH_SUBJECT', subject);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ keys: [jwk] })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('newsletter OAuth resource server', () => {
  it('advertises only the configured resource and authorization server', () => {
    expect(newsletterResourceMetadata(newsletterOAuthConfig()!)).toEqual({
      resource, authorization_servers: [issuer], scopes_supported: ['newsletter:read'], bearer_methods_supported: ['header'],
    });
  });
  it('fails closed when OAuth is not fully configured', async () => {
    vi.stubEnv('EVW_NEWSLETTER_OAUTH_SUBJECT', '');
    expect((await requireNewsletterOAuth(request(token())))?.status).toBe(503);
  });
  it('issues a discovery challenge to anonymous clients', async () => {
    const response = await requireNewsletterOAuth(request());
    expect(response?.status).toBe(401);
    expect(response?.headers.get('WWW-Authenticate')).toContain('https://league.example.test/.well-known/oauth-protected-resource/api/mcp-newsletter');
  });
  it('accepts a valid issuer-signed owner token with the exact scope', async () => {
    expect(await requireNewsletterOAuth(request(token()))).toBeNull();
  });
  it.each([
    { sub: 'other-user' },
    { aud: 'https://other.example.test/' },
    { iss: 'https://other.example.test/' },
    { scope: 'other:read' },
    { exp: 0 },
    { nbf: Math.floor(Date.now() / 1000) + 300 },
  ])('rejects out-of-scope token claims: %j', async claims => {
    expect(await verifyNewsletterAccessToken(token(claims), config)).toBe(false);
  });
  it('rejects a tampered signature and a static API key', async () => {
    const parts = token().split('.');
    parts[2] = 'AAAA';
    expect(await verifyNewsletterAccessToken(parts.join('.'), config)).toBe(false);
    expect((await requireNewsletterOAuth(request('not-an-oauth-token')))?.status).toBe(401);
  });
  it('fails closed when the key provider is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    expect(await verifyNewsletterAccessToken(token(), config)).toBe(false);
  });
});
