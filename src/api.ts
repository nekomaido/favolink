import { QueryClient } from "@tanstack/react-query";
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
});
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}
export async function api<T = unknown>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
): Promise<T> {
  const r = await fetch("/api/v1/" + path, {
    headers: { "Content-Type": "application/json", "X-Favolink": "1" },
    method,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith("auth/")) location.reload();
    const result = await r.json().catch(() => null);
    throw new ApiError(r.status, result?.error || "Request failed");
  }
  return r.json();
}
export const refresh = () => client.invalidateQueries();
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
