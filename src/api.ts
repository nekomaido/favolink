import { QueryClient } from "@tanstack/react-query";
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
});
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
  const result = await r.json();
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith("auth/")) location.reload();
    throw Error(result.error || "Request failed");
  }
  return result;
}
export const refresh = () => client.invalidateQueries();
export function download(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
