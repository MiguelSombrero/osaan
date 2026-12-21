import { NextResponse } from 'next/server';
import { createProject, listProjects } from '@/api/generated/server/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { projectDraftSchema } from '@/lib/validation/schemas/project.schema';

export async function GET(request: Request) {
  return handleRoute('listing projects', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    return NextResponse.json(await listProjects({ accessToken }));
  });
}

export async function POST(request: Request) {
  return handleRoute('creating a project', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const draft = validate(projectDraftSchema, await request.json().catch(() => null));
    return NextResponse.json(await createProject(draft, { accessToken }), { status: 201 });
  });
}
