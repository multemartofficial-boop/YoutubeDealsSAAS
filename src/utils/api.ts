let creatorToken: string | null = null;
let adminToken: string | null = null;

export function setCreatorToken(token: string | null) {
  creatorToken = token;
}

export function getCreatorToken(): string | null {
  return creatorToken;
}

export function setAdminToken(token: string | null) {
  adminToken = token;
}

export function getAdminToken(): string | null {
  return adminToken;
}

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit & { authMode?: 'none' | 'creator' | 'admin' } = {}
): Promise<T> {
  const { authMode = 'creator', headers, ...rest } = options;
  const reqHeaders = new Headers(headers || {});
  if (!reqHeaders.has('Content-Type') && rest.body) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (authMode === 'creator' && creatorToken) {
    reqHeaders.set('Authorization', `Bearer ${creatorToken}`);
  } else if (authMode === 'admin' && adminToken) {
    reqHeaders.set('Authorization', `Bearer ${adminToken}`);
  }

  const response = await fetch(url, { ...rest, headers: reqHeaders });
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}
