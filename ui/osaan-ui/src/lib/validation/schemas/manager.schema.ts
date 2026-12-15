import { z } from 'zod';
import { SearchEmployeesQueryParams } from '@/api/generated/zod/competences';

const skillName = z.string().trim().min(1);

/** The same search as GET /api/employees/search receives it: strings from the query string. */
export const employeeSearchQuerySchema = SearchEmployeesQueryParams.extend({ skillName });
