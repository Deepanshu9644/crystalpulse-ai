import { Failure } from "@/domain";
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch("/api/" + path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const { error, data } = await response.json();
  if (error) {
    if (response.status === 401 && location.pathname !== "/login")
      location.replace("/login");
    throw new Failure(response.status, error.code, error.message);
  }
  return data;
}
export const explain = (e: unknown) =>
  e instanceof Failure
    ? e.message
    : "Connection interrupted. Reload to check saved data.";
