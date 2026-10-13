import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as Sentry from "@sentry/react-native";
import { SafarUser } from "../constants";

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_ROOT ?? "http://localhost:8000";

export const JWT_KEY = "safar_jwt_token";
export const USER_KEY = "safar_user";

export class ApiError extends Error {
  status: number;
  detail?: string;
  constructor(status: number, detail?: string) {
    super(detail ?? `API request failed with status ${status}`);
    this.status = status;
    this.detail = detail;
    this.name = "ApiError";
  }
}

function buildApiUrl(endpoint: string, params?: Record<string, string>): string {
  const url = new URL(`${BASE_URL}${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  }
  return url.toString();
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await SecureStore.getItemAsync(JWT_KEY);
  const headers: Record<string, string> = { "ngrok-skip-browser-warning": "69420" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function syncUserWithBackend(firebaseIdToken: string): Promise<SafarUser> {
  const res = await fetch(buildApiUrl("/api/v1/auth/sync-user"), {
    method: "POST",
    headers: { 
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "69420"
    },
    body: JSON.stringify({ firebase_id_token: firebaseIdToken }),
  });

  if (!res.ok) {
    const errorDetails = await res.json().catch(() => ({}));
    const technicalError = errorDetails.detail ?? `Status: ${res.status}`;
    Sentry.captureException(new Error(`Sync Failed: ${technicalError}`));
    throw new ApiError(res.status, "We're having trouble syncing your profile. Please check your connection and try again.");
  }

  const data = await res.json();
  await SecureStore.setItemAsync(JWT_KEY, data.access_token);
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(data.user));
  return data.user;
}

export async function getMe(): Promise<SafarUser | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(buildApiUrl("/api/v1/auth/me"), { headers });
    if (!res.ok) {
      if (res.status !== 401) {
        const err = await res.json().catch(() => ({}));
        Sentry.captureMessage(`Profile fetch failed: ${res.status}`, {
          level: "warning",
          extra: { detail: err.detail }
        });
      }
      return null;
    }
    return await res.json();
  } catch (err) {
    Sentry.captureException(err);
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(JWT_KEY);
  await AsyncStorage.removeItem(USER_KEY);
}

export async function apiPost<T>(endpoint: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl(endpoint), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (!err.detail) {
      Sentry.captureException(new Error(`API Error (${endpoint}): ${res.status}`));
    }
    throw new ApiError(res.status, err.detail ?? "Something went wrong on our end. Please try again in a moment.");
  }
  return res.json();
}

export async function apiGet<T>(endpoint: string, params?: Record<string, string>): Promise<T> {
  const headers = await getAuthHeaders();
  const url = buildApiUrl(endpoint, params);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (!err.detail) {
      Sentry.captureException(new Error(`API Error (${endpoint}): ${res.status}`));
    }
    throw new ApiError(res.status, err.detail ?? "Something went wrong on our end. Please try again in a moment.");
  }
  return res.json();
}

export async function apiPatch<T>(endpoint: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl(endpoint), {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    if (!err.detail) {
      Sentry.captureException(new Error(`API Error (${endpoint}): ${res.status}`));
    }
    throw new ApiError(res.status, err.detail ?? "Something went wrong on our end. Please try again in a moment.");
  }
  return res.json();
}

export async function apiDelete(endpoint: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl(endpoint), {
    method: "DELETE",
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    Sentry.captureMessage(`API Error: ${err.detail ?? res.status}`);
    throw new ApiError(res.status, err.detail ?? "Something went wrong on our end. Please try again in a moment.");
  }
}

export async function updateUserProfile(data: { full_name?: string }): Promise<any> {
  const payload: any = {};
  if (data.full_name !== undefined) {
    payload.full_name = data.full_name;
  }
  return await apiPatch("/api/v1/auth/me", payload);
}
