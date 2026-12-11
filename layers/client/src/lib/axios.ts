import axios from "axios";
import { env } from "@/config/env";
import {
  CSRF_HEADER_NAME,
  ensureCsrfToken,
  MUTATING_HTTP_METHODS,
  REQUESTED_WITH_HEADER,
} from "@/lib/security-guard";

export const apiClient = axios.create({
  baseURL: env.NEXT_PUBLIC_API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

apiClient.interceptors.request.use(
  (config) => {
    const method = (config.method ?? "GET").toUpperCase();
    if (MUTATING_HTTP_METHODS.has(method)) {
      config.headers.set(REQUESTED_WITH_HEADER, "XMLHttpRequest");
      config.headers.set(CSRF_HEADER_NAME, ensureCsrfToken());
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    return Promise.reject(error);
  }
);
