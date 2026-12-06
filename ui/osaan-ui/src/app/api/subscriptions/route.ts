import { NextRequest, NextResponse } from 'next/server';
import { fetchWithAuth } from '@/lib/server-api';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { config } from '@/lib/config';
import { handleRoute, validate } from '@/lib/route-handler';
import { subscriptionDraftSchema } from '@/lib/validation/schemas/subscription.schema';
import type { SubscriptionDto } from '@/api/generated/subscriptions/subscriptions.schemas';

export async function GET(request: Request) {
  return handleRoute('fetching subscriptions', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const data = await fetchWithAuth<SubscriptionDto[]>(config.competenceMatchingApiUrl, '/v1/subscriptions', {
      accessToken,
    });
    return NextResponse.json(data);
  });
}

export async function POST(request: NextRequest) {
  return handleRoute('creating a subscription', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const draft = validate(subscriptionDraftSchema, await request.json().catch(() => null));

    const created = await fetchWithAuth<SubscriptionDto>(config.competenceMatchingApiUrl, '/v1/subscriptions', {
      accessToken,
      method: 'POST',
      body: JSON.stringify({ skill: draft.skill, rating: draft.rating }),
    });
    return NextResponse.json(created, { status: 201 });
  });
}
