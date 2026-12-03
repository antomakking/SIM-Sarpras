import { initialUsers } from './data';
import {
  api,
  ApiError,
  clearServerCache,
  detectMode,
  flushAll,
  getMode,
  getValue,
  loadAll,
  setUnauthorizedHandler,
  setValue,
  startPolling,
  stopPolling,
} from './sync';

const USER_KEY = 'iq-current-user';
const AUTH_KEY = 'iq-auth-logged-in';

function setSession(user: any | null) {
  setValue(USER_KEY, user, null);
  setValue(AUTH_KEY, !!user, false);
}

export function getCurrentUser(): any | null {
  return getValue<any>(USER_KEY, null);
}

/** Dipanggil sekali saat aplikasi dibuka. */
export async function bootstrap() {
  const mode = await detectMode();
  if (mode === 'local') return;
  setUnauthorizedHandler(() => {
    stopPolling();
    setSession(null);
  });
  try {
    const { user } = await api<{ user: any }>('/api/auth/me');
    await loadAll();
    setSession(user);
    startPolling();
  } catch {
    setSession(null);
  }
}

export async function login(email: string, password: string): Promise<any> {
  if (getMode() === 'server') {
    const { user } = await api<{ user: any }>('/api/auth/login', { method: 'POST', json: { email, password } });
    await loadAll();
    setSession(user);
    startPolling();
    return user;
  }
  // Mode lokal / demo (tanpa server)
  const users = getValue<any[]>('iq-users', initialUsers);
  const cleanEmail = email.trim().toLowerCase();
  const matched = users.find((u) => String(u.email).toLowerCase().trim() === cleanEmail);
  if (!matched || password !== (matched.password || 'password123')) {
    throw new ApiError(401, 'Email atau kata sandi salah.');
  }
  if (matched.status === 'Nonaktif') {
    throw new ApiError(403, 'Akun Anda berstatus Nonaktif. Silakan hubungi Administrator.');
  }
  const { password: _pw, ...safe } = matched;
  setSession(safe);
  return safe;
}

export async function logout() {
  if (getMode() === 'server') {
    await flushAll().catch(() => undefined);
    stopPolling();
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearServerCache();
  }
  setSession(null);
}

export async function changePassword(oldPassword: string, newPassword: string) {
  if (getMode() !== 'server') {
    throw new ApiError(400, 'Ganti kata sandi hanya tersedia saat aplikasi berjalan dengan server sekolah.');
  }
  const { user } = await api<{ user: any }>('/api/auth/change-password', {
    method: 'POST',
    json: { oldPassword, newPassword },
  });
  setSession(user);
  return user;
}

/** Catat aktivitas yang tidak mengubah data (mis. cetak/ekspor laporan). */
export function logActivity(menu: string, action: string, target: string, details = '') {
  if (getMode() !== 'server') return;
  void api('/api/logs', { method: 'POST', json: { menu, action, target, details } }).catch(() => undefined);
}
