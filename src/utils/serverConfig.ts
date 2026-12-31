// Shared server URL configuration so HTTP API & WebSocket ALWAYS target the EXACT same server.
// Empty string ('') means same-origin (default for both cloud deployment and when opened directly at http://<LAN-IP>:3000).

const STORAGE_KEY = 'werewolf_custom_server_url';

export function normalizeServerBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let candidate = trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (!/^https?:\/\//i.test(candidate)) {
      throw new Error('Alamat server mestilah bermula dengan http:// atau https://');
    }
  } else {
    candidate = `http://${candidate}`;
  }
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Alamat server mestilah bermula dengan http:// atau https://');
  }
  if (!parsed.hostname) {
    throw new Error('Alamat host atau IP server tidak sah.');
  }
  // Keep only origin (no trailing path/query/hash)
  return parsed.origin;
}

export function validateServerUrlForPage(
  raw: string,
  pageProtocol: string,
  pageOrigin?: string,
): { ok: true; normalized: string } | { ok: false; error: string } {
  let normalized: string;
  try {
    normalized = normalizeServerBaseUrl(raw);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Alamat pelayan tidak sah.',
    };
  }
  if (!normalized || (pageOrigin && normalized === pageOrigin)) {
    return { ok: true, normalized: '' };
  }
  const target = new URL(normalized);
  if (pageProtocol === 'https:' && target.protocol === 'http:') {
    return {
      ok: false,
      error:
        'Pelayar menyekat sambungan http:// daripada halaman https://. Jika mahu guna pelayan asal, kosongkan ruangan dan tekan Reset Lalai.',
    };
  }
  return { ok: true, normalized };
}

export function getServerBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return '';
    return normalizeServerBaseUrl(saved);
  } catch {
    return '';
  }
}

export function setServerBaseUrl(raw: string): string {
  const normalized = normalizeServerBaseUrl(raw);
  try {
    if (!normalized || normalized === window.location.origin) {
      window.localStorage.removeItem(STORAGE_KEY);
      return '';
    }
    window.localStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // ignore storage quota/privacy restrictions
  }
  return normalized;
}

export function getEffectiveServerOrigin(): string {
  const custom = getServerBaseUrl();
  return custom || window.location.origin;
}

export function isUsingCustomServer(): boolean {
  const custom = getServerBaseUrl();
  return Boolean(custom && custom !== window.location.origin);
}

export function buildApiUrl(apiPath: string): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base = getServerBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

export function buildWsUrl(token: string): string {
  const custom = getServerBaseUrl();
  if (custom) {
    const parsed = new URL(custom);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}/ws?token=${encodeURIComponent(token)}`;
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

// Works on BOTH HTTPS and plain HTTP LAN pages (where navigator.clipboard is often blocked!)
export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
