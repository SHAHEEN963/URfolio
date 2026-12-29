import "server-only";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { del, get, list, put } from "@vercel/blob";
import { site as defaultContent } from "@/content/site";
import type { SiteContent } from "@/content/site";

const DATA_DIR = path.join(process.cwd(), "data");
const CONTENT_FILE = path.join(DATA_DIR, "content.json");
/** Also matches `content/urfolio-content.json`, the single file used by earlier versions. */
const BLOB_CONTENT_PREFIX = "content/urfolio-content";
/** Saved versions kept in the Blob store; older ones are deleted. */
const KEEP_VERSIONS = 20;

/**
 * Whether a save can actually persist right now. Vercel's serverless
 * filesystem is read-only, so a real deployment needs Vercel Blob
 * configured (a token, or a store ID for OIDC auth); local dev can always write to disk.
 */
export function isWritable(): boolean {
  return !process.env.VERCEL || Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Merges saved content over the defaults field by field, so a field added
 * to `content/site.ts` after someone's last save still shows up (arrays are
 * taken whole from whichever side actually has a value, since a saved,
 * intentionally-emptied list is meaningful and shouldn't be re-merged item
 * by item with the defaults).
 */
function mergeWithDefaults<T>(base: T, saved: unknown): T {
  if (!isPlainObject(saved) || !isPlainObject(base)) {
    return saved === undefined ? base : (saved as T);
  }

  const out: Record<string, unknown> = { ...base };

  for (const key of Object.keys(base as Record<string, unknown>)) {
    const baseValue = (base as Record<string, unknown>)[key];
    const savedValue = saved[key];

    if (savedValue === undefined) continue;

    out[key] = Array.isArray(baseValue) ? savedValue : mergeWithDefaults(baseValue, savedValue);
  }

  return out as T;
}

/** Every saved version in the Blob store, newest first. */
async function listVersions() {
  const { blobs } = await list({ prefix: BLOB_CONTENT_PREFIX });
  return blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

/**
 * Reads saved content from Vercel Blob in production, or data/content.json
 * locally. Returns the defaults only when nothing has been saved yet.
 *
 * Throws when saved content exists but can't be read. Falling back to the
 * defaults there would show them in the dashboard as if they were the real
 * content, and the next save would overwrite it. For the public page, a
 * throw makes Next keep serving the last good version.
 */
export async function getContent(): Promise<SiteContent> {
  if (process.env.VERCEL) {
    if (!isWritable()) return defaultContent;

    const [latest] = await listVersions();
    if (!latest) return defaultContent;

    const access = new URL(latest.url).hostname.includes(".private.") ? "private" : "public";
    const result = await get(latest.url, { access, useCache: false });
    if (!result || result.statusCode !== 200) throw new Error("Saved content could not be read from Vercel Blob.");
    return mergeWithDefaults(defaultContent, JSON.parse(await new Response(result.stream).text()));
  }

  let raw: string;
  try {
    raw = await fs.readFile(CONTENT_FILE, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaultContent;
    throw error;
  }
  return mergeWithDefaults(defaultContent, JSON.parse(raw));
}

/**
 * Saves content to Vercel Blob in production, or data/content.json locally.
 *
 * Each Blob save is a new file rather than an overwrite: public blobs are
 * CDN-cached with no way to bypass it, so an overwritten file could be read
 * back stale just as the public page re-renders.
 */
export async function saveContent(content: SiteContent): Promise<void> {
  const json = JSON.stringify(content, null, 2) + "\n";

  if (process.env.VERCEL) {
    const pathname = `${BLOB_CONTENT_PREFIX}-${Date.now()}-${randomUUID()}.json`;
    try {
      await put(pathname, json, { access: "public", contentType: "application/json" });
    } catch (error) {
      // A store is either public or private, fixed when it's created. Images
      // need a public one, but text can still be saved to a private one.
      if (!(error instanceof Error) || !/private store/i.test(error.message)) throw error;
      await put(pathname, json, { access: "private", contentType: "application/json" });
    }

    try {
      const old = (await listVersions()).slice(KEEP_VERSIONS);
      if (old.length > 0) await del(old.map((b) => b.url));
    } catch {
      // The save itself succeeded; leftover old versions are harmless.
    }
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CONTENT_FILE, json, "utf8");
}
