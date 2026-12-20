import { NextResponse } from 'next/server';
import { getAcademicCatalog } from '@/lib/academics';

export const dynamic = 'force-dynamic';

export async function GET() {
  const catalog = await getAcademicCatalog();
  return NextResponse.json(catalog, {
    headers: {
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}
