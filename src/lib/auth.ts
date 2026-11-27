import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { getDb } from "./db";

const COOKIE = "sv_session";
const SECRET = process.env.SESSION_SECRET || "swasthvaani-dev-secret-not-for-production";
const MAX_AGE = 60 * 60 * 10;

export type Role = "platform_admin" | "phc_admin" | "doctor";

export type Staff = {
  id: string;
  code: string;
  clinic_id: string | null;
  role: Role;
  full_name: string;
  username: string;
};

function sign(payload: string) {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
}

function encode(data: object) {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string | undefined): { sid: string; exp: number } | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = sign(body);
  if (
    mac.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!parsed.sid || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function login(username: string, password: string) {
  const db = await getDb();
  const [row] = await db.query<Staff & { password_hash: string; is_active: boolean }>(
    `select id, code, clinic_id, role, full_name, username, password_hash, is_active
     from staff where lower(username) = lower($1)`,
    [username.trim()],
  );
  if (!row || !row.is_active) return { ok: false as const, reason: "No such account." };
  const good = await bcrypt.compare(password, row.password_hash);
  if (!good) return { ok: false as const, reason: "Wrong password." };

  const store = await cookies();
  store.set(COOKIE, encode({ sid: row.id, exp: Date.now() + MAX_AGE * 1000 }), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });

  await db.query(`update staff set last_login_at = now() where id = $1`, [row.id]);
  await db.query(
    `insert into audit_log (actor_id, actor_role, clinic_id, action, entity)
     values ($1,$2,$3,'auth.login','staff')`,
    [row.id, row.role, row.clinic_id],
  );

  return { ok: true as const, role: row.role as Role };
}

export async function logout() {
  const store = await cookies();
  store.delete(COOKIE);
}

export async function currentStaff(): Promise<Staff | null> {
  const store = await cookies();
  const session = decode(store.get(COOKIE)?.value);
  if (!session) return null;
  const db = await getDb();
  const [row] = await db.query<Staff>(
    `select id, code, clinic_id, role, full_name, username
     from staff where id = $1 and is_active`,
    [session.sid],
  );
  return row ?? null;
}

export async function requireStaff(...roles: Role[]): Promise<Staff> {
  const staff = await currentStaff();
  if (!staff) redirect("/");
  if (roles.length && !roles.includes(staff.role)) redirect(homeFor(staff.role));
  return staff;
}

export function homeFor(role: Role) {
  if (role === "platform_admin") return "/platform";
  if (role === "phc_admin") return "/phc";
  return "/doctor";
}
