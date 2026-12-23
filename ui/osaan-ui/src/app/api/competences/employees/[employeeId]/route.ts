import { NextResponse } from 'next/server';
import { getColleagueProfile } from '@/api/generated/server/competences';
import { GetColleagueProfileParams } from '@/api/generated/zod/competences';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function GET(_request: Request, { params }: { params: Promise<{ employeeId: string }> }) {
  return handleRoute("reading a colleague's profile", async () => {
    const { employeeId } = parsePathParams(GetColleagueProfileParams, await params);
    // Field by field: whatever else a service comes to answer must not reach the browser
    const { firstName, lastName, email, competences } = await getColleagueProfile(employeeId);
    return NextResponse.json({ firstName, lastName, email, competences });
  });
}
