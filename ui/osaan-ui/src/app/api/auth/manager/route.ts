import { NextResponse } from 'next/server';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';
import { handleRoute } from '@/lib/route-handler';

function permissions(isManager: boolean) {
  return NextResponse.json({ isManager }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request) {
  return handleRoute('checking manager access', async () => {
    try {
      await requireManagerAccess(request.headers);
      return permissions(true);
    } catch (error) {
      if (error instanceof ManagerAccessDeniedError) return permissions(false);
      throw error;
    }
  });
}
