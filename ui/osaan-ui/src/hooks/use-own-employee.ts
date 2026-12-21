'use client';

import { useGetOwnEmployee } from '@/api/generated/employees/employees';

export function useOwnEmployee() {
  return useGetOwnEmployee();
}
