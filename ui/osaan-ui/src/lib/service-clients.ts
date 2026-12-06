// The mutators of the server-side generated clients (src/api/generated/server/, orval.config.ts):
// one per service, each binding the service's base URL to `fetchWithAuth`, which adds the access
// token, applies the timeout and raises the error contract. A route handler calls a generated
// function, e.g. `search({ skillName, rating }, { accessToken })`, never a hand-written path.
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
