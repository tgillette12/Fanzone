import { makeAuthenticatedAPIRequest } from '../../util/auth';
import type { FanZoneApi, Overview } from './model';

async function request<T>(
  path: string,
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const result = await makeAuthenticatedAPIRequest<T>({
    url: `/api/fanzone${path}`,
    method,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    redirectOnAuthFailure: false,
    returnTo: '/fanzone',
  });
  if (result.isErr) throw new Error(result.error.message);
  if (result.isOk) return result.value;
  throw new Error('Unexpected API response.');
}

export const fanZoneApi: FanZoneApi = {
  overview: () => request<Overview>('/overview'),
  predict: (id, input) =>
    request<void>(
      `/matchups/${encodeURIComponent(id)}/prediction`,
      'PUT',
      input,
    ),
  create: (input) => request<void>('/matchups', 'POST', input),
  edit: (id, input) =>
    request<void>(`/matchups/${encodeURIComponent(id)}`, 'PATCH', input),
  settle: (id, score) =>
    request<void>(`/matchups/${encodeURIComponent(id)}/result`, 'PUT', score),
};
