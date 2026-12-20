import { NextResponse } from 'next/server';
import { getCollegePageDetail } from '@/lib/colleges';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const detail = await getCollegePageDetail(id);
  if (!detail) {
    return NextResponse.json({ error: 'College not found.' }, { status: 404 });
  }
  return NextResponse.json({ college: detail });
}
