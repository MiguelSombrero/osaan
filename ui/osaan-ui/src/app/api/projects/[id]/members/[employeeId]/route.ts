import { NextResponse } from 'next/server';
import { changeAllocation, removeMember } from '@/api/generated/server/projects';
import { ChangeAllocationBody, ChangeAllocationParams, RemoveMemberParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';

type Context = { params: Promise<{ id: string; employeeId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return handleRoute('changing a member allocation', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id, employeeId } = await params;
    const path = parsePathParams(ChangeAllocationParams, { projectId: id, employeeId });
    const allocation = validate(ChangeAllocationBody, await request.json().catch(() => undefined));
    return NextResponse.json(await changeAllocation(path.projectId, path.employeeId, allocation, { accessToken }));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return handleRoute('removing a project member', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id, employeeId } = await params;
    const path = parsePathParams(RemoveMemberParams, { projectId: id, employeeId });
    await removeMember(path.projectId, path.employeeId, { accessToken });
    return new NextResponse(null, { status: 204 });
  });
}
