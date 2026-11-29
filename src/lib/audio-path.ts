import path from "node:path";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUDIO_REL_RE = /^audio\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([A-Za-z0-9][A-Za-z0-9._-]*)$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function resolveSafeAudioRelativePath(
  rawPath: string | null | undefined,
): { relativePath: string; visitId: string; filename: string } | null {
  if (!rawPath || rawPath.includes("\0")) return null;
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) return null;
  const match = AUDIO_REL_RE.exec(normalized);
  if (!match) return null;
  const [, visitId, filename] = match;
  const normalizedVisitId = visitId.toLowerCase();
  return {
    relativePath: `audio/${normalizedVisitId}/${filename}`,
    visitId: normalizedVisitId,
    filename,
  };
}

export function assertWithinRoot(rootDir: string, relativePath: string): string {
  const base = path.resolve(rootDir);
  const prefix = base.endsWith(path.sep) ? base : base + path.sep;
  const target = path.resolve(base, relativePath);
  if (target === base || !target.startsWith(prefix)) {
    throw new Error("Invalid storage path");
  }
  return target;
}
