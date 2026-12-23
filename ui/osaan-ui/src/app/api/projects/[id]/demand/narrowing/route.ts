import { NextResponse } from 'next/server';
import { narrowDemand } from '@/api/generated/server/projects';
import { NarrowDemandBody, NarrowDemandParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('narrowing a project demand', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { projectId } = parsePathParams(NarrowDemandParams, { projectId: (await params).id });
    const added = validate(NarrowDemandBody, await request.json().catch(() => undefined));
    return NextResponse.json(await narrowDemand(projectId, added, { accessToken }));
  });
}
