import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/session';
import { supabaseRestRequest } from '@/lib/supabase/rest';

const credentialSchema = z.object({
  entryType: z.enum(['achievement', 'certificate']),
  title: z.string().trim().min(2, 'Enter a title (at least 2 chars).').max(140),
  issuer: z.string().trim().max(120).optional().default(''),
  issueDate: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), { message: 'Use YYYY-MM-DD date.' }),
  credentialUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), {
      message: 'Enter a valid http/https URL or leave empty.',
    }),
  description: z.string().trim().max(500).optional().default(''),
});

export async function POST(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (ctx.profile.isSuspended) {
    return NextResponse.json({ error: 'Suspended accounts cannot add credentials.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  const parsed = credentialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Check the highlighted fields.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const insert = await supabaseRestRequest<
    {
      id: string;
      entry_type: string;
      title: string;
      issuer: string;
      issue_date: string | null;
      credential_url: string | null;
      description: string;
      created_at: string;
    }[]
  >('/student_credentials', {
    method: 'POST',
    useServiceRole: true,
    prefer: 'return=representation',
    expectedErrorCodes: ['42P01', 'PGRST205'],
    body: {
      user_id: ctx.userId,
      entry_type: d.entryType,
      title: d.title,
      issuer: d.issuer,
      issue_date: d.issueDate || null,
      credential_url: d.credentialUrl || null,
      description: d.description,
    },
  });

  if (insert.error) {
    if (insert.code === '42P01' || insert.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Credentials table requires migration 0014_all_india_network.sql.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Unable to save credential right now.' }, { status: 500 });
  }

  const row = insert.data?.[0];
  return NextResponse.json({ success: true, item: row }, { status: 201 });
}

export async function DELETE(request: Request) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get('id') ?? '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Credential ID is required.' }, { status: 400 });
  }

  await supabaseRestRequest(
    `/student_credentials?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(ctx.userId)}`,
    {
      method: 'DELETE',
      useServiceRole: true,
      expectedErrorCodes: ['42P01', 'PGRST205'],
    },
  );

  return NextResponse.json({ success: true });
}
