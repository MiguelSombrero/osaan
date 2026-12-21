import { NextResponse } from 'next/server';
import { addMember } from '@/api/generated/server/projects';
import { AddMemberBody, AddMemberParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleRoute('adding a project member', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = await params;
    const { projectId } = parsePathParams(AddMemberParams, { projectId: id });
    const member = validate(AddMemberBody, await request.json().catch(() => undefined));
    return NextResponse.json(await addMember(projectId, member, { accessToken }), { status: 201 });
  });
}
