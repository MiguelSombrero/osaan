import { NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { config } from '@/lib/config';
import { handleRoute } from '@/lib/route-handler';
import { parsePathParams } from '@/lib/validation/path-params';
import { DeleteSubscriptionParams } from '@/api/generated/zod/subscriptions';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleRoute('deleting a subscription', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const { id } = parsePathParams(DeleteSubscriptionParams, await params);
    await fetchWithAuth<void>(config.competenceMatchingApiUrl, `/v1/subscriptions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      accessToken,
    });
    return new NextResponse(null, { status: 204 });
  });
}
