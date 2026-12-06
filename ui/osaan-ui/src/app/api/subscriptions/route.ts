import { NextRequest, NextResponse } from 'next/server';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute, validate } from '@/lib/route-handler';
import { subscriptionDraftSchema } from '@/lib/validation/schemas/subscription.schema';
import { createSubscription, getSubscriptions } from '@/api/generated/server/subscriptions';

export async function GET(request: Request) {
  return handleRoute('fetching subscriptions', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    return NextResponse.json(await getSubscriptions({ accessToken }));
  });
}

export async function POST(request: NextRequest) {
  return handleRoute('creating a subscription', async () => {
    const accessToken = await requireManagerAccess(request.headers);
    const draft = validate(subscriptionDraftSchema, await request.json().catch(() => null));

    const created = await createSubscription({ skillId: draft.skillId, rating: draft.rating }, { accessToken });
    return NextResponse.json(created, { status: 201 });
  });
}
