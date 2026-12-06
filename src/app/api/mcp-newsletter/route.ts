import { NextResponse } from 'next/server';
import { handleMcpPost } from '@/lib/mcp/server';
import { dispatchNewsletterExport, NEWSLETTER_MCP_TOOLS } from '@/lib/mcp/newsletter-exports';

import { requireNewsletterOAuth } from '@/lib/mcp/newsletter-oauth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const identity = {
  name: 'east-v-west-newsletter-private',
  version: '1.0.0',
  description: 'Authenticated private editorial exports for the East v. West Writing Room. No publishing or mutation tools.',
};

export async function POST(request: Request) {
  const authError = await requireNewsletterOAuth(request);
  if (authError) return authError;
  const response = await handleMcpPost(request, identity, dispatchNewsletterExport, NEWSLETTER_MCP_TOOLS);
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Vary', 'Authorization');
  return response;
}

export async function GET(request: Request) {
  const authError = await requireNewsletterOAuth(request);
  if (authError) return authError;
  return NextResponse.json({ ...identity, tools: NEWSLETTER_MCP_TOOLS.map(tool => tool.name) }, {
    headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Authorization' },
  });
}
