import { NextResponse } from 'next/server';
import { deleteProject, editProject, getProject } from '@/api/generated/server/projects';
import { DeleteProjectParams, EditProjectParams, GetProjectParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { projectDraftSchema } from '@/lib/validation/schemas/project.schema';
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

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('editing a project', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = parsePathParams(EditProjectParams, await params);
    const details = validate(projectDraftSchema, await request.json().catch(() => undefined));
    return NextResponse.json(await editProject(id, details, { accessToken }));
  });
}
