/**
 * FE-P0-T01 — Central API Client
 *
 * Responsibilities (locked by Frontend Architecture):
 * - Single Axios instance for all Backend calls
 * - Inject Authorization: Bearer <access_token>
 * - Inject X-Tenant-ID (required by TenantContextMiddleware)
 * - Normalize Backend error shapes into ApiClientError
 * - Clear auth storage on 401 (session invalid) only when a token was sent
 * - Limited retry for idempotent network/5xx failures
 * - No business logic; pure transport + contract
 *
 * Backend contracts observed:
 * - Header: X-Tenant-ID
 * - Auth: Laravel Sanctum personal access token (no refresh endpoint yet)
 * - Success envelope: { status: "success", message?, data }
 * - Error envelope: { status: "error" | success: false, message, errors? }
 *
 * Known debt: Refresh-token queue — Backend has no refresh endpoint; 401 clears session only.
 */

import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";
import { ApiClientError, type ApiErrorResponse } from "./types";
import { tokenStorage } from "./token-storage";

/**
 * Prefer same-origin `/api/v1` so the browser never cross-origin-preflights.
 * next.config.ts rewrites that path to the Laravel container (API_PROXY_TARGET).
 * Override with NEXT_PUBLIC_API_BASE_URL only when you intentionally call the API host directly.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";

/** Header name locked by Backend TenantContextMiddleware. */
export const TENANT_HEADER = "X-Tenant-ID";

/** Max automatic retries for transient failures (GET-like / network / 502–504). */
const MAX_RETRIES = 2;

type RetriableConfig = InternalAxiosRequestConfig & { __retryCount?: number };

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  timeout: 30_000,
});

function isIdempotentMethod(method?: string): boolean {
  const m = (method ?? "get").toLowerCase();
  return m === "get" || m === "head" || m === "options";
}

function shouldRetry(error: AxiosError, config?: RetriableConfig): boolean {
  if (!config) return false;
  const count = config.__retryCount ?? 0;
  if (count >= MAX_RETRIES) return false;

  // Network / timeout
  if (!error.response) return true;

  const status = error.response.status;
  // Retry only safe methods on gateway errors
  if (isIdempotentMethod(config.method) && [502, 503, 504].includes(status)) {
    return true;
  }
  return false;
}

function looksEnglishOnly(msg: string): boolean {
  if (!msg.trim()) return true;
  if (/[\u0600-\u06FF]/.test(msg)) return false;
  return /^[\x00-\x7F]+$/.test(msg);
}

function firstValidationError(
  errors: Record<string, string[] | string> | undefined
): string | undefined {
  if (!errors || typeof errors !== "object") return undefined;
  for (const key of Object.keys(errors)) {
    const v = errors[key];
    if (Array.isArray(v) && v[0]) return String(v[0]);
    if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

function humanizeApiMessage(
  raw: string | undefined,
  status: number,
  errors?: Record<string, string[] | string>
): string {
  const fromErrors = firstValidationError(errors);
  let msg = (raw ?? "").trim();
  if ((!msg || looksEnglishOnly(msg)) && fromErrors) {
    msg = fromErrors.trim();
  }
  const lower = msg.toLowerCase();

  if (
    !msg ||
    lower === "unauthenticated." ||
    lower === "unauthenticated" ||
    lower.includes("unauthenticated")
  ) {
    return defaultMessageForStatus(status === 401 ? 401 : status || 401);
  }

  if (lower.includes("unauthorized or missing tenant")) {
    return "نشست یا شناسه سازمان ناقص است. دوباره وارد شوید.";
  }

  if (lower.includes("the code field is required")) {
    return "کد الزامی است.";
  }
  if (lower.includes("the name field is required")) {
    return "نام الزامی است.";
  }
  if (lower.includes("the given data was invalid")) {
    return fromErrors && !looksEnglishOnly(fromErrors)
      ? fromErrors
      : "لطفاً اطلاعات فرم را بررسی و اصلاح کنید.";
  }

  if (looksEnglishOnly(msg) && status === 422) {
    return "لطفاً اطلاعات فرم را بررسی و اصلاح کنید.";
  }

  return msg;
}

// ---------------------------------------------------------------------------
// Request: inject token + tenant
// ---------------------------------------------------------------------------
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = tokenStorage.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const existingTenant = config.headers[TENANT_HEADER];
    if (!existingTenant) {
      const tenantId = tokenStorage.getTenantId();
      if (tenantId) {
        config.headers[TENANT_HEADER] = tenantId;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ---------------------------------------------------------------------------
// Response: limited retry + normalize errors + handle 401
// ---------------------------------------------------------------------------
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorResponse>) => {
    const config = error.config as RetriableConfig | undefined;

    if (shouldRetry(error, config) && config) {
      config.__retryCount = (config.__retryCount ?? 0) + 1;
      const delayMs = 300 * config.__retryCount;
      await new Promise((r) => setTimeout(r, delayMs));
      return apiClient.request(config);
    }

    if (!error.response) {
      const isTimeout = error.code === "ECONNABORTED";
      return Promise.reject(
        new ApiClientError({
          statusCode: 0,
          message: isTimeout
            ? "زمان پاسخ سرور به پایان رسید. لطفاً دوباره تلاش کنید."
            : "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید.",
          isNetworkError: true,
        })
      );
    }

    const { status, data } = error.response;

    if (status === 401) {
      // Only clear session when a Bearer token was actually sent (real auth failure).
      const authHeader = config?.headers?.Authorization;
      const hadToken =
        typeof authHeader === "string" && authHeader.startsWith("Bearer ");
      if (hadToken) {
        tokenStorage.clearAuth();
      }
    }

    const rawErrors =
      data && data.errors && typeof data.errors === "object"
        ? (data.errors as Record<string, string[] | string>)
        : undefined;

    // Normalize Laravel-style string|string[] field errors to string[].
    const errors: Record<string, string[]> | undefined = rawErrors
      ? Object.fromEntries(
          Object.entries(rawErrors).map(([key, value]) => [
            key,
            Array.isArray(value) ? value.map(String) : [String(value)],
          ])
        )
      : undefined;

    const rawMessage =
      data && typeof data.message === "string" ? data.message : undefined;
    const message = humanizeApiMessage(rawMessage, status, rawErrors);

    return Promise.reject(
      new ApiClientError({
        statusCode: status,
        message,
        errors,
      })
    );
  }
);

function defaultMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return "درخواست نامعتبر است.";
    case 401:
      return "نشست شما منقضی شده یا احراز هویت نشده‌اید. لطفاً دوباره وارد شوید.";
    case 403:
      return "شما مجوز انجام این عملیات را ندارید.";
    case 404:
      return "منبع مورد نظر یافت نشد.";
    case 422:
      return "لطفاً اطلاعات فرم را بررسی و اصلاح کنید.";
    case 429:
      return "تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.";
    case 500:
    case 502:
    case 503:
      return "خطای داخلی سرور. لطفاً بعداً تلاش کنید.";
    default:
      return "خطای غیرمنتظره رخ داد.";
  }
}

export async function apiGet<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const res = await apiClient.get<T>(url, config);
  return res.data;
}

export async function apiPost<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const res = await apiClient.post<T>(url, body, config);
  return res.data;
}

export async function apiPut<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const res = await apiClient.put<T>(url, body, config);
  return res.data;
}

export async function apiPatch<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const res = await apiClient.patch<T>(url, body, config);
  return res.data;
}

export async function apiDelete<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const res = await apiClient.delete<T>(url, config);
  return res.data;
}

export default apiClient;
