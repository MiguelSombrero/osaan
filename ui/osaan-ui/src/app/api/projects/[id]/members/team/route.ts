import { NextResponse } from 'next/server';
import { addTeam } from '@/api/generated/server/projects';
import { AddTeamBody, AddTeamParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('adding a team to a project', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = await params;
    const { projectId } = parsePathParams(AddTeamParams, { projectId: id });
    const team = validate(AddTeamBody, await request.json().catch(() => undefined));
    return NextResponse.json(await addTeam(projectId, team, { accessToken }), { status: 201 });
  });
}
