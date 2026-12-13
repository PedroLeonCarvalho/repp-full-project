import { loadSnapshot, saveSnapshot } from "./snapshot-store";

type Result<T> = { success: true; data: T } | { success: false; error: string };

/**
 * Runs a read-only Server Action and keeps its last successful result.
 * When the request cannot reach the server (offline, network error), the saved
 * snapshot is returned instead. Server-side failures (validation, auth) are not masked.
 */
export async function readThrough<T>(
  key: string,
  fetcher: () => Promise<Result<T>>
): Promise<Result<T>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return fromSnapshot(key);
  }
  try {
    const result = await fetcher();
    if (result.success) void saveSnapshot(key, result.data);
    return result;
  } catch {
    return fromSnapshot(key);
  }
}

async function fromSnapshot<T>(key: string): Promise<Result<T>> {
  const data = await loadSnapshot<T>(key);
  return data === undefined
    ? { success: false, error: "Sem conexão e nenhum dado salvo neste aparelho." }
    : { success: true, data };
}
