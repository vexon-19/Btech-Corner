import { NextResponse } from 'next/server';
import { getIndiaNetworkCapabilities } from '@/lib/india-network-health';

export const dynamic = 'force-dynamic';

/**
 * Non-sensitive live database capability check for the All-India Network module.
 * Exposes only boolean availability flags and missing object names — never PII,
 * tokens, keys, or row contents.
 */
export async function GET() {
  const caps = await getIndiaNetworkCapabilities();
  return NextResponse.json(caps, {
    status: caps.status === 'unavailable' ? 503 : 200,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
