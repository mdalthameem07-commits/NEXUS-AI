/**
 * Centralized API client for Nexus AI Helpdesk.
 * - In development, VITE_API_BASE_URL is empty so requests go to `/api/...` via Vite proxy.
 * - In production, VITE_API_BASE_URL points directly to the Render API host.
 * - Automatically attaches the JWT Bearer token from sessionStorage or localStorage.
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
export const TOKEN_STORAGE_KEY = 'nexus_ai_jwt_token';

export function getStoredToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setStoredToken(token, remember = false) {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  if (remember) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

export function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

/**
 * Builds an absolute or relative API URL cleanly.
 */
export function buildApiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}`;
}

/**
 * Builds an authenticated URL for inline attachment viewing/downloading.
 */
export function buildAttachmentUrl(ticketId, filename) {
  const token = getStoredToken();
  return buildApiUrl(`/api/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`);
}

/**
 * Performs an HTTP request against the Express backend with JSON and Bearer auth handling.
 */
export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = buildApiUrl(path);
  const retryDelays = [800, 1500, 2500];
  let response;
  let contentType = '';
  let data = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    response = await fetch(url, {
      ...options,
      headers,
    });

    contentType = response.headers.get('content-type') || '';
    data = contentType.includes('application/json')
      ? await response.json().catch(() => ({}))
      : null;

    // Retry cleanly while the dev proxy reports the backend is restarting/starting up
    // (the request never reached Express, so even POST /api/auth/login is safe to retry)
    const shouldRetry =
      response.status === 503 && data?.retryable && attempt < retryDelays.length;
    if (!shouldRetry) {
      break;
    }
    await new Promise((r) => setTimeout(r, retryDelays[attempt]));
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
