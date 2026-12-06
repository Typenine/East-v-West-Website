import { createPublicKey, verify } from 'node:crypto';
import { NextResponse } from 'next/server';

export const NEWSLETTER_SCOPE = 'newsletter:read';
export const RESOURCE_PATH = '/api/mcp-newsletter';
const METADATA_PATH = '/.well-known/oauth-protected-resource/api/mcp-newsletter';

type OAuthConfig = { issuer: string; jwksUrl: string; resource: string; subject: string };

function httpsUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash ? value : null;
  } catch { return null; }
}

export function newsletterOAuthConfig(): OAuthConfig | null {
  const issuer = httpsUrl(process.env.EVW_NEWSLETTER_OAUTH_ISSUER?.trim());
  const jwksUrl = httpsUrl(process.env.EVW_NEWSLETTER_OAUTH_JWKS_URL?.trim());
  const resource = httpsUrl(process.env.EVW_NEWSLETTER_OAUTH_RESOURCE?.trim());
  const subject = process.env.EVW_NEWSLETTER_OAUTH_SUBJECT?.trim();
  if (!issuer || !jwksUrl || !resource || !subject || !process.env.EVW_ADMIN_SECRET?.trim()) return null;
  const url = new URL(resource);
  if (url.pathname !== RESOURCE_PATH || url.search) return null;
  return { issuer, jwksUrl, resource, subject };
}

export function newsletterResourceMetadata(config: OAuthConfig) {
  return {
    resource: config.resource,
    authorization_servers: [config.issuer],
    scopes_supported: [NEWSLETTER_SCOPE],
    bearer_methods_supported: ['header'],
  };
}

function reject(config: OAuthConfig, invalid: boolean) {
  const metadata = new URL(METADATA_PATH, config.resource).href;
  return NextResponse.json({ error: invalid ? 'invalid_token' : 'unauthorized' }, {
    status: 401,
    headers: {
      'Cache-Control': 'private, no-store',
      'WWW-Authenticate': 'Bearer resource_metadata="' + metadata + '", scope="' + NEWSLETTER_SCOPE + '"' + (invalid ? ', error="invalid_token"' : ''),
    },
  });
}

type Claims = { iss?: unknown; aud?: unknown; sub?: unknown; exp?: unknown; nbf?: unknown; iat?: unknown; scope?: unknown };
type Jwk = { kty?: string; kid?: string; alg?: string; use?: string; n?: string; e?: string };

function decodePart<T>(part: string): T {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error('Invalid encoding');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as T;
}

/** Verify only issuer-published RS256 keys. Never follow a URL from a token. */
export async function verifyNewsletterAccessToken(token: string, config: OAuthConfig): Promise<boolean> {
  try {
    if (token.length > 16384) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const header = decodePart<{ alg?: string; kid?: string }>(parts[0]);
    const claims = decodePart<Claims>(parts[1]);
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid ||
        claims.iss !== config.issuer || claims.sub !== config.subject ||
        !(claims.aud === config.resource || (Array.isArray(claims.aud) && claims.aud.includes(config.resource))) ||
        typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || claims.nbf > now + 30)) ||
        typeof claims.scope !== 'string' || !claims.scope.split(/\s+/).includes(NEWSLETTER_SCOPE)) return false;
    const result = await fetch(config.jwksUrl, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!result.ok) return false;
    const jwks = await result.json() as { keys?: Jwk[] };
    const candidates = Array.isArray(jwks.keys) ? jwks.keys.filter(key => key.kty === 'RSA' && key.kid === header.kid &&
      (!key.alg || key.alg === 'RS256') && (!key.use || key.use === 'sig') && key.n && key.e) : [];
    if (candidates.length !== 1) return false;
    const key = createPublicKey({ key: { kty: 'RSA', n: candidates[0].n!, e: candidates[0].e! }, format: 'jwk' });
    if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return false;
    if (!/^[A-Za-z0-9_-]+$/.test(parts[2])) return false;
    return verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'));
  } catch { return false; }
}

export async function requireNewsletterOAuth(request: Request): Promise<NextResponse | null> {
  const config = newsletterOAuthConfig();
  if (!config) return NextResponse.json({ error: 'newsletter_oauth_not_configured' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  const token = (request.headers.get('authorization') ?? '').match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return reject(config, false);
  return await verifyNewsletterAccessToken(token, config) ? null : reject(config, true);
}
