/** Safe to import from client and server components. No node built-ins. */

export function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return phone;
  return `${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export function hhmm(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function shortDate(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Client-safe: demo files live under /demo/ in the public folder */
export function audioUrl(path: string) {
  // Demo files in public/demo/ are served as /demo/...
  // For production DATA_DIR storage we fall back to the API route.
  if (path.startsWith("demo/")) return "/" + path;
  return "/api/audio?path=" + encodeURIComponent(path);
}
