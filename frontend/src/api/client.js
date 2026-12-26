import axios from 'axios';
import { translateApiErrorPayload } from '../i18n/apiErrors';
import { logger } from '../utils/logger';
import {
  CSRF_HEADER_NAME,
  getCsrfTokenFromCookie,
  isUnsafeMethod,
} from '../utils/csrf';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,
});

let csrfRequest = null;

async function fetchCsrfToken() {
  if (!csrfRequest) {
    csrfRequest = axios.get('/api/auth/csrf', { withCredentials: true })
      .then(({ data }) => data?.csrfToken || getCsrfTokenFromCookie())
      .finally(() => {
        csrfRequest = null;
      });
  }

  return csrfRequest;
}

api.interceptors.request.use(async (config) => {
  if (!isUnsafeMethod(config.method)) {
    return config;
  }

  let csrfToken = getCsrfTokenFromCookie();

  if (!csrfToken) {
    try {
      csrfToken = await fetchCsrfToken();
    } catch {
      csrfToken = '';
    }
  }

  if (csrfToken) {
    config.headers = config.headers || {};
    config.headers[CSRF_HEADER_NAME] = csrfToken;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const config = error.config || {};
    const status = error.response?.status;
    const message = getApiError(error);

    logger.error('api_request_failed', {
      method: config.method?.toUpperCase(),
      url: config.url,
      status,
      message,
    });

    if (status === 401 && !config.skipAuthExpired) {
      window.dispatchEvent(new Event('auth:expired'));
    }

    return Promise.reject(error);
  },
);

export function getApiError(error, t) {
  return translateApiErrorPayload(error.response?.data, t);
}

export default api;
