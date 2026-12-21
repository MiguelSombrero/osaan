// The mutators orval.config.ts names for the server-side generated clients.
import { config } from './config';
import { fetchWithAuth } from './server-api';

/** What a generated function accepts as its `options`: `fetchWithAuth`'s, including `accessToken`. */
type ServiceRequest = Parameters<typeof fetchWithAuth>[2];

export const skillCatalogFetch = <T>(url: string, options?: ServiceRequest) =>
  fetchWithAuth<T>(config.skillCatalogApiUrl, url, options);

export const competenceProfileFetch = <T>(url: string, options?: ServiceRequest) =>
  fetchWithAuth<T>(config.competenceProfileApiUrl, url, options);

export const competenceMatchingFetch = <T>(url: string, options?: ServiceRequest) =>
  fetchWithAuth<T>(config.competenceMatchingApiUrl, url, options);

export const employeeFetch = <T>(url: string, options?: ServiceRequest) =>
  fetchWithAuth<T>(config.employeeApiUrl, url, options);

export const projectFetch = <T>(url: string, options?: ServiceRequest) =>
  fetchWithAuth<T>(config.projectApiUrl, url, options);
