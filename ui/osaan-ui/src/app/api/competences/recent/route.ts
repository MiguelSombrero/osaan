import { NextResponse } from 'next/server';
import { handleRoute } from '@/lib/route-handler';
import { getRecentRatings } from '@/api/generated/server/competences';

// Colleagues' latest ratings, for every signed-in user: the service leaves the caller's own out.
export async function GET() {
  return handleRoute('fetching recent ratings', async () =>
    NextResponse.json(await getRecentRatings())
  );
}
