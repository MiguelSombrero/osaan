'use client';

import { useState } from 'react';
import { useSearchEmployees } from '@/api/generated/competences/competences';
import type { SearchEmployeesParams } from '@/api/generated/competences/competences.schemas';

/** The generated search hook, run when the manager submits the form. */
function useEmployeeSearch() {
  const [params, setParams] = useState<SearchEmployeesParams | null>(null);

  const query = useSearchEmployees(params ?? { skillName: '', minRating: 1 }, {
    query: { enabled: !!params },
  });

  return {
    ...query,
    search: setParams,
    hasSearched: params !== null,
    params,
  };
}

export { useEmployeeSearch };
