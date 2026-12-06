import api from './client';

const HEALTH_TIMEOUT_MS = 5000;

export async function checkBackendHealth() {
  const { data } = await api.get('/health', {
    timeout: HEALTH_TIMEOUT_MS,
    headers: { Authorization: undefined },
  });

  return data?.status === 'ok';
}
