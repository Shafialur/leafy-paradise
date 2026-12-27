import axios from 'axios';

const TOKEN_KEY = 'lp_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, ''),
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    const status = error.response?.status;
    const data = error.response?.data;

    // One readable message for every failure, so screens never show raw errors.
    let message = 'Something went wrong. Please try again.';
    if (data && typeof data.error === 'string') message = data.error;
    else if (!error.response) message = 'Cannot reach the server. Check your connection and try again.';

    const wrapped = new Error(message);
    wrapped.status = status;
    wrapped.details = data?.details;

    // A rejected token (expired, or the account is gone) signs the user out.
    const hadToken = Boolean(error.config?.headers?.Authorization);
    const isAuthCall = /\/auth\/(login|signup|google)$/.test(error.config?.url || '');
    if (status === 401 && hadToken && !isAuthCall) {
      window.dispatchEvent(new CustomEvent('lp:unauthorized'));
    }
    return Promise.reject(wrapped);
  }
);

export const isCancel = axios.isCancel;
export default api;
