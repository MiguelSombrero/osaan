import { NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { config } from '@/lib/config';
import { parsePathParams } from '@/lib/validation/path-params';
import { DeleteSubscriptionParams } from '@/api/generated/zod/subscriptions';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const validated = parsePathParams(DeleteSubscriptionParams, await params);
  if ('response' in validated) return validated.response;
  const { id } = validated.data;
  try {
    await fetchWithAuth<void>(
      config.competenceMatchingApiUrl,
      `/v1/subscriptions/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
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
