import "server-only";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const MAX_TRACKED = 5000;

const attempts = new Map<string, { count: number; resetAt: number }>();

/**
 * Counts a login attempt and returns false once `key` has used up its
 * allowance for the window. Counted before the password check so parallel
 * guesses can't slip past it.
 *
 * Held in memory, so each server instance counts separately and a restart
 * clears it: it slows guessing down, it isn't a hard guarantee. For that,
 * add a rate-limit rule for /dashboard/login in the host's firewall.
 */
export function allowLoginAttempt(key: string): boolean {
  const now = Date.now();
  if (attempts.size >= MAX_TRACKED) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k);
    if (attempts.size >= MAX_TRACKED) attempts.clear();
  }

  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= MAX_ATTEMPTS;
}

export function clearLoginAttempts(key: string): void {
  attempts.delete(key);
}
