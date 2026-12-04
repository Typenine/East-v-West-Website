import { describe, expect, it, vi } from 'vitest';
import { sendBallotWebhook } from './ballot-webhook';

const url = 'https://discord.com/api/webhooks/test/example';
const sleep = async () => {};
const payload = { content: 'test' };

describe('ballot webhook delivery', () => {
  it('requests confirmation and stops after success', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 200 }));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep })).toEqual({ success: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toContain('wait=true');
  });

  it('retries a dropped connection and a temporary server error', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep })).toEqual({ success: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('respects rate-limit delays before retrying', async () => {
    const wait = vi.fn(async (_ms: number) => {});
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'Retry-After': '4' } }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep: wait })).toEqual({ success: true });
    expect(wait).toHaveBeenCalledWith(4000);
  });

  it('defers long rate limits rather than retrying too early', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429, headers: { 'Retry-After': '60' } }));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep })).toEqual({ success: false, error: 'Discord HTTP 429' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('reports failure after exhausting transient retries', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep })).toEqual({ success: false, error: 'Discord connection failed or timed out' });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('does not retry permanent client errors in the same request', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 404 }));
    expect(await sendBallotWebhook(url, payload, { fetcher, sleep })).toEqual({ success: false, error: 'Discord HTTP 404' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
