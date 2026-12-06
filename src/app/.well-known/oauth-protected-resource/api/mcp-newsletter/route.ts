import { NextResponse } from 'next/server';
import { newsletterOAuthConfig, newsletterResourceMetadata } from '@/lib/mcp/newsletter-oauth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const config = newsletterOAuthConfig();
  if (!config) return NextResponse.json({ error: 'newsletter_oauth_not_configured' }, { status: 503 });
  return NextResponse.json(newsletterResourceMetadata(config), { headers: { 'Cache-Control': 'no-store' } });
}
