// Use Discord's synchronous webhook response (wait=true) and bounded retries.
export type BallotWebhookResult = { success: true } | { success: false; error: string };
type RetryOptions = { fetcher?: typeof fetch; sleep?: (ms: number) => Promise<void> };

export async function sendBallotWebhook(
  webhookUrl: string,
  payload: unknown,
  options: RetryOptions = {},
): Promise<BallotWebhookResult> {
  const fetcher = options.fetcher ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  let url: URL;
  try {
    url = new URL(webhookUrl);
    url.searchParams.set('wait', 'true');
  } catch {
    return { success: false, error: 'Invalid webhook configuration' };
  }
  let error = 'Unknown delivery failure';
  for (let attempt = 0; attempt < 3; attempt++) {
    let delay = attempt === 0 ? 1000 : 3000;
    try {
      const response = await fetcher(url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return { success: true };
      error = 'Discord HTTP ' + response.status;
      if (response.status === 429) {
        const header = response.headers.get('Retry-After');
        const body = await response.json().catch(() => ({})) as { retry_after?: number };
        const seconds = Number(header ?? body.retry_after ?? 1);
        const retryMs = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 1000;
        // Never retry earlier than Discord permits. Defer longer delays to the durable queue.
        if (retryMs > 5000) return { success: false, error };
        delay = Math.max(delay, retryMs);
      } else if (response.status < 500 && response.status !== 408) {
        return { success: false, error };
      }
    } catch {
      // Do not log raw fetch errors: a webhook URL contains credentials.
      error = 'Discord connection failed or timed out';
    }
    if (attempt < 2) await sleep(delay);
  }
  return { success: false, error };
}
