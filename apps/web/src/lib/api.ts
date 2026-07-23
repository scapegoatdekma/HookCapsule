export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error { constructor(public code: string, message: string, public status: number) { super(message); } }

export async function api<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers } });
  if (!response.ok) { const body = await response.json().catch(() => ({ code: "HTTP_ERROR", message: response.statusText })); throw new ApiError(body.code, body.message, response.status); }
  return response.status === 204 ? undefined as T : response.json();
}

export function captureToken(inboxId: string) {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const fromUrl = fragment.get("token");
  if (fromUrl) { sessionStorage.setItem(`hookcapsule:${inboxId}`, fromUrl); history.replaceState(null, "", location.pathname + location.search); }
  return fromUrl ?? sessionStorage.getItem(`hookcapsule:${inboxId}`) ?? "";
}

export function formatBytes(bytes: number) { return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`; }
