import { NextResponse } from 'next/server';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';
import { deleteSubscription } from '@/api/generated/server/subscriptions';
import { DeleteSubscriptionParams } from '@/api/generated/zod/subscriptions';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute('deleting a subscription', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = parsePathParams(DeleteSubscriptionParams, await params);
    await deleteSubscription(id, { accessToken });
    return new NextResponse(null, { status: 204 });
  });
}
