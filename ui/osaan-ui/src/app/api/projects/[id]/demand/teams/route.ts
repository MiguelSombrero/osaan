import { NextResponse } from 'next/server';
import { teams as demandTeams } from '@/api/generated/server/projects';
import { GetDemandTeamsParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('finding the teams of a demand', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { projectId } = parsePathParams(GetDemandTeamsParams, { projectId: (await params).id });
    return NextResponse.json(await demandTeams(projectId, { accessToken }));
  });
}
