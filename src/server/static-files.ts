import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

export type StaticFile = {
  body: Buffer;
  contentType: string;
  cacheControl: string;
};

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

const HASHED_FILE_NAME = /-[A-Z0-9]{8,}\.[a-z0-9]+$/;

export async function readStaticFile(
  rootDir: string,
  urlPath: string,
): Promise<StaticFile | undefined> {
  const filePath = filePathFor(rootDir, urlPath);
  if (filePath === undefined) {
    return undefined;
  }
  const body = await readFileIfPresent(filePath);
  if (body === undefined) {
    return undefined;
  }
  return { body, contentType: contentTypeFor(filePath), cacheControl: cacheControlFor(filePath) };
}

function filePathFor(rootDir: string, urlPath: string): string | undefined {
  const relativePath = urlPath === "/" ? "index.html" : decodedOrUndefined(urlPath);
  if (relativePath === undefined) {
    return undefined;
  }
  const root = resolve(rootDir);
  const filePath = resolve(join(root, relativePath));
  if (!filePath.startsWith(root + sep)) {
    return undefined;
  }
  return filePath;
}

function decodedOrUndefined(urlPath: string): string | undefined {
  try {
    return decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
}

async function readFileIfPresent(filePath: string): Promise<Buffer | undefined> {
  try {
    return await readFile(filePath);
  } catch (error) {
    if (isMissingFileError(error)) {
      return undefined;
    }
    throw error;
  }
}

function isMissingFileError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR";
}

function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES[extname(filePath)] ?? "application/octet-stream";
}

function cacheControlFor(filePath: string): string {
  if (HASHED_FILE_NAME.test(filePath)) {
    return "public, max-age=31536000, immutable";
  }
  return "no-cache";
}
