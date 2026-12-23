import { NextResponse } from 'next/server';
import { getDemand, removeDemand, saveDemand } from '@/api/generated/server/projects';
import { GetDemandParams, RemoveDemandParams, SaveDemandBody, SaveDemandParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  return handleRoute('reading a project demand', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { projectId } = parsePathParams(GetDemandParams, { projectId: (await params).id });
    return NextResponse.json({ demand: (await getDemand(projectId, { accessToken })) ?? null });
  });
}

export async function PUT(request: Request, { params }: Context) {
  return handleRoute('saving a project demand', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { projectId } = parsePathParams(SaveDemandParams, { projectId: (await params).id });
    const demand = validate(SaveDemandBody, await request.json().catch(() => undefined));
    return NextResponse.json(await saveDemand(projectId, demand, { accessToken }));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return handleRoute('removing a project demand', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { projectId } = parsePathParams(RemoveDemandParams, { projectId: (await params).id });
    await removeDemand(projectId, { accessToken });
    return new NextResponse(null, { status: 204 });
  });
}
