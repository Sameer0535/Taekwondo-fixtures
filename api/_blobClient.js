import { get, put, del, list } from '@vercel/blob';

const jsonCache = new Map();

export function isBlobConfigured() {
  return Boolean(String(process.env.BLOB_READ_WRITE_TOKEN || '').trim());
}

function isNotFoundBlobError(err) {
  if (!err) return false;
  if (err.name === 'BlobNotFoundError' || Number(err.statusCode) === 404) return true;
  return /not found|does not exist|404/i.test(String(err.message || ''));
}

/**
 * Reads JSON from private Vercel Blob storage using conditional ETag (`ifNoneMatch`)
 * plus an optional short in-memory cache so repeated polls transfer 0 bytes when unchanged.
 */
export async function readBlobJson(pathname, { maxMemoryCacheMs = 0 } = {}) {
  if (!isBlobConfigured()) return null;

  const now = Date.now();
  const cached = jsonCache.get(pathname);
  if (cached && maxMemoryCacheMs > 0 && (now - cached.fetchedAt) < maxMemoryCacheMs) {
    return cached.value;
  }

  try {
    const res = await get(pathname, {
      access: 'private',
      useCache: false,
      ifNoneMatch: cached?.etag
    });

    if (!res) return null;

    if (res.statusCode === 304 && cached) {
      cached.fetchedAt = Date.now();
      return cached.value;
    }

    if (!res.stream) return null;
    const rawText = await new Response(res.stream).text();
    const parsed = rawText ? JSON.parse(rawText) : null;

    jsonCache.set(pathname, {
      etag: res.blob?.etag || undefined,
      value: parsed,
      fetchedAt: Date.now()
    });

    return parsed;
  } catch (err) {
    if (isNotFoundBlobError(err)) {
      jsonCache.delete(pathname);
      return null;
    }
    throw err;
  }
}

/**
 * Overwrites a deterministic private blob pathname cleanly and refreshes warm cache.
 */
export async function writeBlobJson(pathname, value) {
  if (!isBlobConfigured()) return null;

  const serialized = JSON.stringify(value);
  const putRes = await put(pathname, serialized, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json'
  });

  jsonCache.set(pathname, {
    etag: putRes?.etag || undefined,
    value,
    fetchedAt: Date.now()
  });

  return putRes;
}

export async function deleteBlobPath(pathname) {
  jsonCache.delete(pathname);
  if (!isBlobConfigured()) return;
  try {
    await del(pathname);
  } catch (err) {
    if (!isNotFoundBlobError(err)) {
      throw err;
    }
  }
}

export async function listBlobPaths(prefix) {
  if (!isBlobConfigured()) return [];
  const paths = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    if (page && Array.isArray(page.blobs)) {
      for (const b of page.blobs) {
        if (b?.pathname) paths.push(b.pathname);
      }
    }
    cursor = page?.hasMore && page?.cursor ? page.cursor : undefined;
  } while (cursor);
  return paths;
}
