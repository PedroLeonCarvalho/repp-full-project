import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Fixed-window rate limiter backed by Postgres, so the limit holds across
 * serverless instances. Returns true if the hit is allowed.
 *
 * Each call records one hit. Once `max` hits land inside the window, further
 * calls return false until the window has elapsed.
 */
export async function consumeRateLimit(
  key: string,
  max: number,
  windowSeconds: number
): Promise<boolean> {
  const result = await db.execute<{ hits: number }>(sql`
    INSERT INTO rate_limits (key, hits, window_start)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE
        WHEN rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds})
          THEN 1
        ELSE rate_limits.hits + 1
      END,
      window_start = CASE
        WHEN rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds})
          THEN now()
        ELSE rate_limits.window_start
      END
    RETURNING hits
  `);

  const hits = Number(result.rows[0]?.hits ?? 0);
  return hits <= max;
}
