/**
 * Largest image the dashboard accepts. Vercel rejects any request body over
 * 4.5MB before it reaches the app, so this stays below that with room for
 * the multipart overhead. `serverActions.bodySizeLimit` in next.config.ts
 * must stay above it.
 */
export const MAX_UPLOAD_MB = 4;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
