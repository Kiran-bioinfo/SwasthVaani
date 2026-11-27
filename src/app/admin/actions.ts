"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { adminCode, doctorCode } from "@/lib/codes";

export async function createDoctor(formData: FormData) {
  const admin = await requireStaff("phc_admin");
  const db = await getDb();

  const name = String(formData.get("full_name") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();

  if (!name || !username || password.length < 6) {
    revalidatePath("/phc");
    return;
  }

  const [clinic] = await db.query<{ code: string }>(`select code from clinics where id = $1`, [admin.clinic_id]);
  const [seat] = await db.query<{ n: number }>(
    `select count(*)::int as n from staff where clinic_id = $1 and role = 'doctor'`,
    [admin.clinic_id],
  );

  await db.query(
    `insert into staff (code, clinic_id, role, full_name, username, password_hash, created_by)
     values ($1,$2,'doctor',$3,$4,$5,$6)`,
    [doctorCode(clinic.code, seat.n + 7), admin.clinic_id, name, username, bcrypt.hashSync(password, 10), admin.id],
  );

  await db.query(
    `insert into audit_log (actor_id, actor_role, clinic_id, action, entity)
     values ($1,$2,$3,'staff.created','staff')`,
    [admin.id, admin.role, admin.clinic_id],
  );

  revalidatePath("/phc");
}

export async function createClinic(formData: FormData) {
  const platform = await requireStaff("platform_admin");
  const db = await getDb();

  const name = String(formData.get("name") || "").trim();
  const district = String(formData.get("district") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();

  if (!name || !username || password.length < 6) return;

  const [count] = await db.query<{ n: number }>(`select count(*)::int as n from clinics`);
  const code = `PHC-${1042 + count.n}`;

  const [clinic] = await db.query<{ id: string }>(
    `insert into clinics (code, name, district) values ($1,$2,$3) returning id`,
    [code, name, district || null],
  );

  await db.query(
    `insert into staff (code, clinic_id, role, full_name, username, password_hash, created_by)
     values ($1,$2,'phc_admin',$3,$4,$5,$6)`,
    [adminCode(code), clinic.id, `${name} manager`, username, bcrypt.hashSync(password, 10), platform.id],
  );

  await db.query(
    `insert into audit_log (actor_id, actor_role, action, entity) values ($1,'platform_admin','clinic.created','clinic')`,
    [platform.id],
  );

  revalidatePath("/platform");
}
