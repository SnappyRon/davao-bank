import {
  createBantayChatClient,
  type BantayChatStreamResponse,
} from '@davao-bank/shared';
import { reportNetworkResult } from './networkStatus';
import { supabase } from './supabase';

/**
 * App-side transport for the shared Bantay chat client. The screen imports this
 * single object so RNTL tests can mock the whole client without touching JWTs.
 */
export const bantayChatClient = createBantayChatClient({
  async invoke(name, options) {
    const result = await supabase.functions.invoke(name, { body: options.body });
    reportNetworkResult(result.error);
    return result as { data: unknown; error: unknown | null };
  },
  /**
   * SSE path. The Accept header is what selects streaming, so old functions
   * still answer with plain JSON and the shared client falls back to that.
   * Auth is attached here; no token ever reaches the shared package or UI.
   */
  async stream(name, options): Promise<BantayChatStreamResponse> {
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) {
      return { ok: false, error: { message: 'Network request failed' } };
    }
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: anonKey,
      ...options.headers,
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    let response: Response;
    try {
      response = await fetch(`${supabaseUrl}/functions/v1/${name}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(options.body),
      });
    } catch (error) {
      reportNetworkResult(error);
      return { ok: false, error };
    }

    if (!response.ok) {
      let error: unknown = { status: response.status };
      try {
        const parsed = JSON.parse(await response.text());
        if (parsed && typeof parsed === 'object') {
          error = { ...parsed, status: response.status };
        }
      } catch {
        // Keep the status-only error; raw provider text is never surfaced.
      }
      return { ok: false, status: response.status, error };
    }

    const contentType = response.headers?.get?.('content-type') ?? null;
    const body = response.body;
    if (contentType?.includes('text/event-stream') && body?.getReader) {
      const reader = body.getReader();
      const decoder = new TextDecoder();
      async function* chunks(): AsyncGenerator<string> {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            yield decoder.decode(value, { stream: true });
          }
          const tail = decoder.decode();
          if (tail) yield tail;
        } finally {
          reader.releaseLock?.();
        }
      }
      return { ok: true, status: response.status, contentType, chunks: chunks() };
    }

    // JSON response from an older function (or a platform without body streams).
    const json = await response.text();
    return { ok: true, status: response.status, contentType, json };
  },
  async rpc(name, params) {
    const result = await supabase.rpc(name, params);
    return result as { data: unknown; error: unknown | null };
  },
});
