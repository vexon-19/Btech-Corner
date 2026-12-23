import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import { getAuthSessionState } from '@/lib/supabase/session';
import type {
  ShreeChatMessage,
  ShreeConversationDetail,
  ShreeConversationSummary,
  ShreeResourceMatch,
} from '@/types/shree';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const sessionState = await getAuthSessionState();
  if (sessionState.status !== 'ready') {
    return NextResponse.json(
      { error: 'Sign in required to access saved SHREE conversation history.' },
      { status: 401 },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ conversations: [], schemaPending: false });
  }

  const ctx = sessionState.context;
  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get('conversationId')?.trim();

  if (conversationId) {
    if (!UUID_REGEX.test(conversationId)) {
      return NextResponse.json({ error: 'Invalid conversation ID.' }, { status: 400 });
    }

    const [convRes, msgRes] = await Promise.all([
      supabaseRestRequest<
        { id: string; title: string; created_at: string; updated_at: string }[]
      >(
        `/shree_conversations?id=eq.${encodeURIComponent(conversationId)}&user_id=eq.${encodeURIComponent(ctx.userId)}&select=id,title,created_at,updated_at&limit=1`,
        {
          accessToken: ctx.accessToken,
          expectedErrorCodes: ['42P01', 'PGRST205'],
        },
      ),
      supabaseRestRequest<
        {
          id: string;
          role: 'user' | 'assistant';
          content: string;
          matched_resources: ShreeResourceMatch[] | null;
          created_at: string;
        }[]
      >(
        `/shree_messages?conversation_id=eq.${encodeURIComponent(conversationId)}&user_id=eq.${encodeURIComponent(ctx.userId)}&order=created_at.asc&limit=80&select=id,role,content,matched_resources,created_at`,
        {
          accessToken: ctx.accessToken,
          expectedErrorCodes: ['42P01', 'PGRST205'],
        },
      ),
    ]);

    if (convRes.code === '42P01' || convRes.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Conversation storage migration 0009 has not been applied yet.', schemaPending: true },
        { status: 503 },
      );
    }

    if (convRes.error) {
      return NextResponse.json(
        { error: 'Could not load this conversation right now. Please try again.' },
        { status: 502 },
      );
    }

    const conv = convRes.data?.[0];
    if (!conv) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }

    if (msgRes.error && msgRes.code !== '42P01' && msgRes.code !== 'PGRST205') {
      return NextResponse.json(
        { error: 'Could not load messages for this conversation. Please try again.' },
        { status: 502 },
      );
    }

    const messages: ShreeChatMessage[] = (msgRes.data ?? []).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      matchedResources: Array.isArray(m.matched_resources) ? m.matched_resources : undefined,
      createdAt: m.created_at,
    }));

    const detail: ShreeConversationDetail = {
      id: conv.id,
      title: conv.title,
      createdAt: conv.created_at,
      updatedAt: conv.updated_at,
      messages,
    };

    return NextResponse.json({ conversation: detail });
  }

  const listRes = await supabaseRestRequest<
    { id: string; title: string; created_at: string; updated_at: string }[]
  >(
    `/shree_conversations?user_id=eq.${encodeURIComponent(ctx.userId)}&order=updated_at.desc&limit=25&select=id,title,created_at,updated_at`,
    {
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['42P01', 'PGRST205'],
    },
  );

  if (listRes.code === '42P01' || listRes.code === 'PGRST205') {
    return NextResponse.json({ conversations: [], schemaPending: true });
  }

  if (listRes.error) {
    return NextResponse.json(
      { error: 'Could not load saved SHREE conversations. Please retry.' },
      { status: 502 },
    );
  }

  const conversations: ShreeConversationSummary[] = (listRes.data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return NextResponse.json({ conversations, schemaPending: false });
}

export async function DELETE(request: Request) {
  const sessionState = await getAuthSessionState();
  if (sessionState.status !== 'ready') {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const ctx = sessionState.context;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim();
  const clearAll = searchParams.get('all') === 'true';

  if (clearAll) {
    const delRes = await supabaseRestRequest(
      `/shree_conversations?user_id=eq.${encodeURIComponent(ctx.userId)}`,
      {
        method: 'DELETE',
        accessToken: ctx.accessToken,
        expectedErrorCodes: ['42P01', 'PGRST205'],
      },
    );
    if (delRes.error && delRes.code !== '42P01' && delRes.code !== 'PGRST205') {
      return NextResponse.json({ error: 'Could not delete conversation history.' }, { status: 500 });
    }
    return NextResponse.json({ success: true, message: 'All your SHREE conversations deleted.' });
  }

  if (!id || !UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Valid conversation id is required.' }, { status: 400 });
  }

  const delRes = await supabaseRestRequest(
    `/shree_conversations?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'DELETE',
      accessToken: ctx.accessToken,
      expectedErrorCodes: ['42P01', 'PGRST205'],
    },
  );

  if (delRes.error && delRes.code !== '42P01' && delRes.code !== 'PGRST205') {
    return NextResponse.json({ error: 'Could not delete conversation.' }, { status: 500 });
  }

  return NextResponse.json({ success: true, message: 'Conversation deleted.' });
}
