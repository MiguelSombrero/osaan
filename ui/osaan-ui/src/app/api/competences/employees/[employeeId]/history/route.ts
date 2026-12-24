import { NextResponse } from 'next/server';
import { getRatingHistory } from '@/api/generated/server/competences';
import { GetRatingHistoryParams } from '@/api/generated/zod/competences';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

// Another's history is for managers; a user reads their own at /api/competences/me/history.
export async function GET(request: Request, { params }: { params: Promise<{ employeeId: string }> }) {
  return handleRoute("reading a colleague's rating history", async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { employeeId } = parsePathParams(GetRatingHistoryParams, await params);
    return NextResponse.json(await getRatingHistory(employeeId, { accessToken }));
  });
}
