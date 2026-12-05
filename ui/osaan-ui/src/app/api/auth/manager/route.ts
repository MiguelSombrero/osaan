import { NextResponse } from 'next/server';
import { authFailureResponse } from '@/lib/auth/api-errors';
import { ManagerAccessDeniedError } from '@/lib/auth/errors';
import { requireManagerAccess } from '@/lib/auth/manager-access';

export async function GET(request: Request) {
  try {
    await requireManagerAccess(request.headers);
    return NextResponse.json({ isManager: true });
  } catch (error) {
    if (error instanceof ManagerAccessDeniedError) return NextResponse.json({ isManager: false });
    const authFailure = authFailureResponse(error);
    if (authFailure) return authFailure;
    throw error;
  }
}
