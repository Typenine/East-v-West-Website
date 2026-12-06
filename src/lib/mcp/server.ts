import { NextResponse } from 'next/server';
import { WIDGET_ENTRIES, withVersionedWidgetMeta } from '@/lib/mcp/widgets/registry';
import { MCP_TOOLS } from '@/lib/mcp/tool-definitions';
import { dispatchTool, type ToolInput } from '@/lib/mcp/public-dispatch';
import { McpError } from '@/lib/mcp/handlers';

export type ToolExecutor = (name: string, input: ToolInput) => ReturnType<typeof dispatchTool>;
export type ServerIdentity = { name: string; version: string; description: string };

function ok(id: string | number | null, result: unknown) {
  return NextResponse.json({ jsonrpc: '2.0', id, result }, { status: 200 });
}
function err(id: string | number | null, code: number, message: string, data?: unknown) {
  return NextResponse.json({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } }, { status: 200 });
}

function versionToolDescriptor(tool: (typeof MCP_TOOLS)[number]) {
  const rawMeta = '_meta' in tool
    ? tool._meta as Record<string, unknown>
    : undefined;
  const versionedMeta = withVersionedWidgetMeta(rawMeta);
  return versionedMeta ? { ...tool, _meta: versionedMeta } : tool;
}

export async function handleMcpPost(request: Request, identity: ServerIdentity, execute: ToolExecutor = dispatchTool, tools: readonly (typeof MCP_TOOLS)[number][] = MCP_TOOLS) {
  let body: { id?: string | number | null; method?: string; params?: unknown };
  try { body = await request.json(); } catch { return err(null, -32700, 'Parse error: invalid JSON'); }
  const { id = null, method, params } = body;
  if (!method || typeof method !== 'string') return err(id, -32600, 'Invalid Request: missing method');

  if (method === 'initialize') return ok(id, {
    protocolVersion: '2025-03-26', capabilities: { tools: {}, resources: {} }, serverInfo: identity,
  });
  if (method === 'notifications/initialized') return new NextResponse(null, { status: 204 });
  if (method === 'tools/list') return ok(id, { tools: tools.map((tool) => versionToolDescriptor(tool)) });
  if (method === 'resources/list') return ok(id, { resources: WIDGET_ENTRIES.map((w) => w.resource) });
  if (method === 'resources/read') {
    const uri = ((params ?? {}) as { uri?: string }).uri;
    const entry = WIDGET_ENTRIES.find((w) => w.resource.uri === uri);
    if (!entry) return err(id, -32602, `Resource not found: ${uri}`);
    return ok(id, { contents: [{
      uri: entry.resource.uri,
      mimeType: entry.resource.mimeType,
      text: entry.html,
      _meta: entry.resourceMeta,
    }] });
  }
  if (method === 'tools/call') {
    const call = (params ?? {}) as { name?: string; arguments?: ToolInput };
    if (!call.name) return err(id, -32602, 'Invalid params: missing tool name');
    if (tools !== MCP_TOOLS && !tools.some((tool) => tool.name === call.name)) return err(id, -32602, 'Unknown tool');
    try {
      const result = await execute(call.name, call.arguments ?? {});
      const resultMeta = withVersionedWidgetMeta(result._meta);
      return ok(id, {
        structuredContent: result.structuredContent,
        content: result.markdown
          ? [{ type: 'text', text: result.markdown }]
          : [{ type: 'text', text: JSON.stringify(result.structuredContent) }],
        isError: false,
        ...(resultMeta ? { _meta: resultMeta } : {}),
      });
    } catch (error) {
      if (error instanceof McpError) return ok(id, { content: [{ type: 'text', text: `**Error:** ${error.message}` }], isError: true });
      console.error(`[mcp/dispatch] tool=${call.name}`, error);
      return err(id, -32603, 'Internal error', { tool: call.name });
    }
  }
  return err(id, -32601, `Method not found: ${method}`);
}

export { MCP_TOOLS };
