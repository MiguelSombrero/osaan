import { NextResponse } from 'next/server';
import { deleteProject, getProject } from '@/api/generated/server/projects';
import { DeleteProjectParams, GetProjectParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('reading a project', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = parsePathParams(GetProjectParams, await params);
    return NextResponse.json(await getProject(id, { accessToken }));
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('deleting a project', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = parsePathParams(DeleteProjectParams, await params);
    await deleteProject(id, { accessToken });
    return new NextResponse(null, { status: 204 });
  });
}
