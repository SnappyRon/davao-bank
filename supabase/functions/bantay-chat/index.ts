/**
 * Davao Bank — Edge Function: bantay-chat (Phase 8 · Stage 8P).
 *
 * Read-only assistant for the caller's own masked security context and curated
 * help articles. No tools, no function calling, no money or settings RPCs.
 * The quota and global provider cap are checked and reserved by atomic RPCs
 * before each provider attempt. Errors return user-safe copy only.
 *
 * Old clients keep the JSON response. Clients that send
 * `Accept: text/event-stream` get step frames (IDs only, no labels or data),
 * followed by the same final payload as an `answer` frame, or the same error
 * shape as an `error` frame.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  handleBantayChat,
  formatBantayChatSSE,
  type BantayChatDiagnosticCode,
  type BantayChatResult,
  type BantayChatStepData,
  type BantayChatStreamEvent,
  type ChatCallerClient,
  type ChatServiceClient,
} from '../_shared/bantay.ts';

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type Emit = (event: BantayChatStreamEvent, data: unknown) => void;

function sseResponse(run: (emit: Emit) => Promise<void>): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        const emit: Emit = (event, data) => {
          try {
            controller.enqueue(encoder.encode(formatBantayChatSSE(event, data)));
          } catch {
            // The client disconnected. Progress is best effort and never
            // changes the chat pipeline's outcome.
            return;
          }
        };
        try {
          await run(emit);
        } catch {
          emit('error', { error: 'Invalid request' });
        } finally {
          try {
            controller.close();
          } catch {
            // The stream was already closed by the client.
          }
        }
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    }
  );
}

function sseError(message: string): Response {
  return sseResponse(async (emit) => {
    emit('error', { error: message });
  });
}

function emitResult(emit: Emit, result: BantayChatResult): void {
  if ('error' in result.body) emit('error', result.body);
  else emit('answer', result.body);
}

Deno.serve(async (req: Request) => {
  const wantsStream = /text\/event-stream/i.test(req.headers.get('Accept') ?? '');
  const errorResponse = (status: number, message: string): Response =>
    wantsStream ? sseError(message) : json({ error: message }, status);

  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed');
  }

  const authorization = req.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) {
    return errorResponse(401, 'Unauthorized');
  }
  const jwt = authorization.slice('Bearer '.length).trim();
  if (!jwt) {
    return errorResponse(401, 'Unauthorized');
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return errorResponse(500, 'Function not configured');
  }

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  const diagnostic = (code: BantayChatDiagnosticCode): void => {
    console.error(JSON.stringify({ function: 'bantay-chat', reason: code }));
  };
  const runChat = (onStep?: (data: BantayChatStepData) => void) =>
    handleBantayChat({
      body,
      jwt,
      caller: caller as unknown as ChatCallerClient,
      service: service as unknown as ChatServiceClient,
      apiKey: Deno.env.get('GEMINI_API_KEY') ?? undefined,
      fetchImpl: fetch,
      onStep,
      diagnostic,
    });

  if (wantsStream) {
    return sseResponse(async (emit) => {
      const result = await runChat((data) => emit('step', data));
      emitResult(emit, result);
    });
  }

  const result: BantayChatResult = await runChat();
  return json(result.body, result.status);
});
