import { NextResponse } from 'next/server';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';

function permissions(isManager: boolean) {
  return NextResponse.json({ isManager }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request) {
  try {
    await requireManagerAccess(request.headers);
    return permissions(true);
  } catch (error) {
    if (error instanceof ManagerAccessDeniedError) return permissions(false);
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    throw error;
  }
}
