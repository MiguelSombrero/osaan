import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchWithAuth } from '@/lib/server-api';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { config } from '@/lib/config';
import { subscriptionDraftSchema } from '@/lib/validation/schemas/subscription.schema';
import type { SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';

export async function GET(request: Request) {
  try {
    const accessToken = await requireManagerAccess(request.headers);
    const data = await fetchWithAuth<SubscriptionDto[]>(
      config.competenceMatchingApiUrl,
      '/v1/subscriptions',
      { accessToken }
    );
    return NextResponse.json(data);
  } catch (error) {
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    console.error('Error fetching subscriptions:', error);
    const message =
      error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: 'Failed to fetch subscriptions', details: message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const accessToken = await requireManagerAccess(request.headers);
    const rawBody = await request.json().catch(() => null);
    const parsed = subscriptionDraftSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const created = await fetchWithAuth<SubscriptionDto>(
      config.competenceMatchingApiUrl,
      '/v1/subscriptions',
      {
        accessToken,
        method: 'POST',
        body: JSON.stringify({ skill: parsed.data.skill, rating: parsed.data.rating }),
      }
    );
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    console.error('Error creating subscription:', error);
    const message =
      error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json(
      { error: 'Failed to create subscription', details: message },
      { status: 500 }
    );
  }
}
