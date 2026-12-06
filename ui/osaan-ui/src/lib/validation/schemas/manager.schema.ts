import { z } from 'zod';
import { SearchEmployeesQueryParams } from '@/api/generated/zod/competences';
import { ratingSchema } from './rating.schema';

const skillName = z.string().trim().min(1);

/** The manager's search form: the typed skill and a rating chosen with the rating input. */
export const employeeSearchParamsSchema = SearchEmployeesQueryParams.extend({
  skillName,
  minRating: ratingSchema,
});

export type EmployeeSearchParamsInferred = z.infer<typeof employeeSearchParamsSchema>;

/** The same search as GET /api/employees/search receives it: strings from the query string. */
export const employeeSearchQuerySchema = SearchEmployeesQueryParams.extend({ skillName });

export type EmployeeSearchQuery = z.infer<typeof employeeSearchQuerySchema>;
