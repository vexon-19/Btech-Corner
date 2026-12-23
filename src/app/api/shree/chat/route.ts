import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/rate-limit';
import { planShreeActions } from '@/lib/shree/actions';
import { gatherShreeLiveContext } from '@/lib/shree/live-context';
import { retrieveRelevantKnowledge } from '@/lib/shree/retrieval';
import {
  buildShreeSystemPrompt,
  getShreeSettings,
  recordShreeUsageLog,
  redactKeyFromText,
  resolveShreeProvider,
  ShreeProviderError,
  streamShreeResponse,
} from '@/lib/shree-ai';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthSessionState } from '@/lib/supabase/session';
import { shreeChatRequestSchema } from '@/lib/validations/shree';

export const dynamic = 'force-dynamic';

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function makeConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage.trim().replace(/\s+/g, ' ');
  return cleaned.length > 64 ? `${cleaned.slice(0, 61)}...` : cleaned;
}

export async function POST(request: Request) {
  const startMs = Date.now();
  const sessionState = await getAuthSessionState();
  const authCtx = sessionState.status === 'ready' ? sessionState.context : null;

  if (!authCtx) {
    return NextResponse.json(
      { error: 'Sign in to chat with SHREE AI.', code: 'AUTH_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  if (authCtx.profile.isSuspended) {
    return NextResponse.json(
      { error: 'Account is suspended and cannot access AI services.' },
      { status: 403 },
    );
  }

  const rateKey = `shree:user:${authCtx.userId}`;
  const rate = checkRateLimit(rateKey, 25, 5 * 60 * 1000);
  if (!rate.allowed) {
    await recordShreeUsageLog({
      userId: authCtx.userId,
      isAuthenticated: true,
      provider: 'rate_limiter',
      model: 'guard',
      status: 'rate_limited',
      errorCode: 'RATE_LIMITED',
      latencyMs: Date.now() - startMs,
    });

    return NextResponse.json(
      {
        error: `You're chatting fast! Please wait ${rate.retryAfterSeconds} seconds before sending another message to SHREE.`,
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      },
    );
  }

  const [settings, provider] = await Promise.all([
    getShreeSettings(),
    Promise.resolve(resolveShreeProvider()),
  ]);

  if (!settings.shreeEnabled) {
    await recordShreeUsageLog({
      userId: authCtx?.userId ?? null,
      isAuthenticated: Boolean(authCtx),
      provider: provider.provider,
      model: provider.modelName,
      status: 'disabled',
      errorCode: 'SHREE_DISABLED',
      latencyMs: Date.now() - startMs,
    });

    return NextResponse.json(
      {
        error: 'SHREE AI is currently paused by platform administrators.',
        code: 'SHREE_DISABLED',
      },
      { status: 403 },
    );
  }

  if (!provider.configured) {
    await recordShreeUsageLog({
      userId: authCtx?.userId ?? null,
      isAuthenticated: Boolean(authCtx),
      provider: 'unconfigured',
      model: provider.modelName,
      status: 'unconfigured',
      errorCode: 'AI_UNCONFIGURED',
      latencyMs: Date.now() - startMs,
    });

    return NextResponse.json(
      {
        error: 'SHREE AI backend credentials are not configured yet.',
        code: 'AI_UNCONFIGURED',
        setupHint:
          'Add GEMINI_API_KEY (recommended) or AI_PROVIDER_API_KEY in server .env.local and restart the Next.js server.',
      },
      { status: 503 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid chat request payload.' }, { status: 400 });
  }

  const parsed = shreeChatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid message payload.' },
      { status: 400 },
    );
  }

  const turns = parsed.data.messages;
  const pageContext = parsed.data.pageContext ?? null;
  const lastTurn = turns[turns.length - 1];
  if (!lastTurn || lastTurn.role !== 'user') {
    return NextResponse.json(
      { error: 'Latest turn must be a student message.' },
      { status: 400 },
    );
  }

  // Hybrid retrieval: static versioned knowledge + real RLS-enforced Supabase data
  const [retrievedDocs, liveContext] = await Promise.all([
    retrieveRelevantKnowledge({
      query: lastTurn.content,
      pageContext,
      maxChunks: 4,
      maxTotalChars: 3400,
    }),
    gatherShreeLiveContext({
      latestUserMessage: lastTurn.content,
      conversationMessages: turns,
      authCtx,
      pageContext,
    }),
  ]);

  const matchedResources = liveContext.matchedResources;
  const suggestedActions = planShreeActions({
    latestUserMessage: lastTurn.content,
    authCtx,
    pageContext,
    retrievedDocs,
    liveContext,
  });

  const systemPrompt = buildShreeSystemPrompt({
    authCtx,
    pageContext,
    retrievedDocs,
    liveContext,
  });

  // Resolve or create private conversation for authenticated students via strict RLS
  let conversationId: string | null = parsed.data.conversationId ?? null;
  if (authCtx) {
    if (conversationId) {
      const checkConv = await supabaseRestRequest<{ id: string }[]>(
        `/shree_conversations?id=eq.${encodeURIComponent(conversationId)}&user_id=eq.${encodeURIComponent(authCtx.userId)}&select=id&limit=1`,
        {
          accessToken: authCtx.accessToken,
          expectedErrorCodes: ['42P01', 'PGRST205'],
        },
      );
      if (checkConv.code === '42P01' || checkConv.code === 'PGRST205') {
        conversationId = null;
      } else if (!checkConv.data?.[0]) {
        conversationId = null;
      }
    }

    if (!conversationId) {
      const createConv = await supabaseRestRequest<{ id: string }[]>(
        '/shree_conversations',
        {
          method: 'POST',
          accessToken: authCtx.accessToken,
          prefer: 'return=representation',
          expectedErrorCodes: ['42P01', 'PGRST205'],
          body: {
            user_id: authCtx.userId,
            title: makeConversationTitle(lastTurn.content),
          },
        },
      );
      if (!createConv.error && createConv.data?.[0]?.id) {
        conversationId = createConv.data[0].id;
      } else if (createConv.error && createConv.code !== '42P01' && createConv.code !== 'PGRST205') {
        console.error('[BTech Corner SHREE History Save Error]', {
          role: 'conversation',
          code: createConv.code,
          status: createConv.status,
        });
      }
    }

    if (conversationId) {
      const saveUserRes = await supabaseRestRequest('/shree_messages', {
        method: 'POST',
        accessToken: authCtx.accessToken,
        prefer: 'return=minimal',
        expectedErrorCodes: ['42P01', 'PGRST205'],
        body: {
          conversation_id: conversationId,
          user_id: authCtx.userId,
          role: 'user',
          content: lastTurn.content,
          matched_resources: [],
        },
      });
      if (saveUserRes.error && saveUserRes.code !== '42P01' && saveUserRes.code !== 'PGRST205') {
        console.error('[BTech Corner SHREE History Save Error]', {
          role: 'user',
          code: saveUserRes.code,
          status: saveUserRes.status,
        });
      }
    }
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let streamClosed = false;
      const safeEnqueue = (event: string, data: unknown) => {
        if (streamClosed || request.signal.aborted) return;
        try {
          controller.enqueue(encodeSseEvent(event, data));
        } catch {
          streamClosed = true;
        }
      };
      let activeModel = provider.modelName;

      try {
        safeEnqueue('meta', {
          conversationId,
          providerLabel: provider.providerLabel,
          personalized: true,
          knowledgeDocs: retrievedDocs.map((d) => d.docId),
        });

        if (matchedResources.length > 0) {
          safeEnqueue('resources', { resources: matchedResources });
        }

        if (suggestedActions.length > 0) {
          safeEnqueue('actions', { actions: suggestedActions });
        }

        const { fullText, usedModel } = await streamShreeResponse({
          provider,
          systemPrompt,
          messages: turns,
          abortSignal: request.signal,
          callbacks: {
            onDelta(deltaText) {
              safeEnqueue('delta', { text: deltaText });
            },
          },
        });
        activeModel = usedModel || provider.modelName;

        const trimmedOutput = fullText.trim();
        if (conversationId && trimmedOutput) {
          const saveRes = await supabaseRestRequest('/shree_messages', {
            method: 'POST',
            accessToken: authCtx.accessToken,
            prefer: 'return=minimal',
            expectedErrorCodes: ['42P01', 'PGRST205'],
            body: {
              conversation_id: conversationId,
              user_id: authCtx.userId,
              role: 'assistant',
              content: trimmedOutput,
              matched_resources: matchedResources,
            },
          });
          if (saveRes.error && saveRes.code !== '42P01' && saveRes.code !== 'PGRST205') {
            console.error('[BTech Corner SHREE History Save Error]', {
              role: 'assistant',
              code: saveRes.code,
              status: saveRes.status,
            });
          }
        }

        await recordShreeUsageLog({
          userId: authCtx.userId,
          isAuthenticated: true,
          provider: provider.provider,
          model: activeModel,
          status: 'success',
          latencyMs: Date.now() - startMs,
          resourcesMatched: matchedResources.length,
          promptChars: lastTurn.content.length,
          responseChars: trimmedOutput.length,
        });

        safeEnqueue('done', {
          conversationId,
          resourcesCount: matchedResources.length,
          actionsCount: suggestedActions.length,
        });
      } catch (err) {
        const errorCode =
          err instanceof ShreeProviderError
            ? err.code
            : err instanceof Error && err.name === 'TimeoutError'
              ? 'AI_TIMEOUT'
              : 'AI_STREAM_FAILED';

        const upstreamStatus =
          err instanceof ShreeProviderError ? err.upstreamStatus : undefined;
        const attemptedModel =
          err instanceof ShreeProviderError && err.attemptedModel
            ? err.attemptedModel
            : activeModel;
        const logErrorCode =
          errorCode === 'AI_UPSTREAM_ERROR' && upstreamStatus
            ? `AI_UPSTREAM_${upstreamStatus}`
            : errorCode;

        const safeMessage =
          errorCode === 'AI_QUOTA_EXCEEDED'
            ? 'SHREE is temporarily busy due to AI provider quota limits. Please try again in a moment.'
            : errorCode === 'AI_AUTH_FAILED'
              ? 'SHREE AI server credentials were rejected by the provider. Ask the administrator to verify GEMINI_API_KEY.'
              : errorCode === 'AI_PROMPT_BLOCKED' || errorCode === 'AI_EMPTY_RESPONSE'
                ? err instanceof ShreeProviderError
                  ? err.message
                  : 'SHREE could not generate a response for that prompt.'
                : errorCode === 'AI_TIMEOUT'
                  ? 'SHREE took too long to respond. Try asking a more focused question or retry shortly.'
                  : err instanceof ShreeProviderError && process.env.NODE_ENV !== 'production'
                    ? err.message
                    : 'SHREE encountered a temporary connection error with the AI service.';

        console.error('[BTech Corner SHREE AI Error]', {
          code: logErrorCode,
          provider: provider.provider,
          model: attemptedModel,
          upstreamStatus,
          message: redactKeyFromText(
            err instanceof Error ? err.message : 'Unknown error',
            provider.apiKey,
          ),
        });

        await recordShreeUsageLog({
          userId: authCtx.userId,
          isAuthenticated: true,
          provider: provider.provider,
          model: attemptedModel,
          status: 'error',
          errorCode: logErrorCode,
          latencyMs: Date.now() - startMs,
          resourcesMatched: matchedResources.length,
          promptChars: lastTurn.content.length,
        });

        safeEnqueue('error', { code: errorCode, error: safeMessage });
      } finally {
        if (!streamClosed) {
          streamClosed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed by client disconnect
          }
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
