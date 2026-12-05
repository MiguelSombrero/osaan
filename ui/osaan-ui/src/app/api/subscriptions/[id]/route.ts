import { NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { config } from '@/lib/config';
import { parsePathParams } from '@/lib/validation/path-params';
import { DeleteSubscriptionParams } from '@/api/generated/zod/subscriptions';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const accessToken = await requireManagerAccess(request.headers);
    const validated = parsePathParams(DeleteSubscriptionParams, await params);
    if ('response' in validated) return validated.response;
    const { id } = validated.data;
    await fetchWithAuth<void>(
      config.competenceMatchingApiUrl,
      `/v1/subscriptions/${encodeURIComponent(id)}`,
      { method: 'DELETE', accessToken }
    );
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    console.error('Error deleting subscription:', error);
    const message =
      error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: 'Failed to delete subscription', details: message },
      { status: 500 }
    );
  }
}
