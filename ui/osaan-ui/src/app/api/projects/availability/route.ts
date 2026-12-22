import { NextRequest, NextResponse } from 'next/server';
import { availability } from '@/api/generated/server/projects';
import { AvailabilityQueryParams } from '@/api/generated/zod/projects';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';

export async function GET(request: NextRequest) {
  return handleRoute('reading employee availability', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const query = validate(AvailabilityQueryParams.extend({
      employeeIds: AvailabilityQueryParams.shape.employeeIds.min(1).max(100),
    }), { employeeIds: request.nextUrl.searchParams.getAll('employeeIds') });
    return NextResponse.json(await availability(query, { accessToken }));
  });
}
