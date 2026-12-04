import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../stores/authStore';
import { showError } from '../lib/toast';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

interface AuthUser {
  id: string;
  username: string;
  email: string;
}

interface RefreshResponse {
  user: AuthUser;
  token: string;
  refreshToken: string;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
}

interface RetryRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _retryRefresh?: boolean;
}

let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

function resolveRefreshQueue(token: string | null): void {
  refreshQueue.forEach((callback) => callback(token));
  refreshQueue = [];
}

/** Endpoints that must never trigger a refresh-and-retry loop. */
function isAuthEndpoint(url?: string): boolean {
  return Boolean(
    url?.includes('/auth/me') ||
      url?.includes('/auth/login') ||
      url?.includes('/auth/register') ||
      url?.includes('/auth/logout') ||
      url?.includes('/auth/refresh'),
  );
}

/**
 * A 401 is a "try to refresh" candidate unless it is an auth endpoint or the
 * request already exhausted its refresh-and-retry. Treating every other 401 as
 * recoverable (not only `code === 'token_expired'`) covers the case where the
 * access-token cookie was dropped, so the server replies "No token provided".
 */
export function requestNeedsRefresh(config?: RetryRequestConfig): boolean {
  return Boolean(
    config &&
      !config._retry &&
      !config._retryRefresh &&
      !isAuthEndpoint(config.url),
  );
}

function clearAuthAndRedirect(config?: InternalAxiosRequestConfig): void {
  const isAuthPage = window.location.pathname === '/login' || window.location.pathname === '/register';

  useAuthStore.setState({ user: null, token: null, isAuthenticated: false });

  if (!isAuthEndpoint(config?.url) && !isAuthPage) {
    window.location.href = '/login';
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// Handle response errors globally
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const originalRequest = error.config as RetryRequestConfig | undefined;

    if (error.response?.status === 401) {
      // The access-token cookie expired (or was dropped). Try a transparent
      // refresh; only log out once refresh truly fails.
      if (requestNeedsRefresh(originalRequest) && originalRequest) {
        originalRequest._retry = true;

        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            refreshQueue.push((token) => {
              if (!token) {
                reject(error);
                return;
              }

              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(api(originalRequest));
            });
          });
        }

        isRefreshing = true;

        try {
          const response = await api.post<RefreshResponse>('/auth/refresh');
          const { token, user } = response.data;
          useAuthStore.setState({ user, token, isAuthenticated: true });
          resolveRefreshQueue(token);
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        } catch (refreshError) {
          resolveRefreshQueue(null);
          // The refresh request itself may have 401'd (expired refresh token).
          // Retry the original once in case of a refresh race, then give up.
          if (
            (refreshError as AxiosError)?.response?.status === 401 &&
            !originalRequest._retryRefresh
          ) {
            originalRequest._retryRefresh = true;
            return api(originalRequest);
          }
          clearAuthAndRedirect(originalRequest);
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }

      clearAuthAndRedirect(originalRequest);
    } else if (error.response?.status === 500) {
      showError('Server Error', error.response?.data?.error || 'An unexpected server error occurred.');
    } else if (!error.response && error.message === 'Network Error') {
      showError('Connection Error', 'Unable to reach the server. Please check your connection.');
    }
    return Promise.reject(error);
  }
);
