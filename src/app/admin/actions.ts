"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { adminCode, doctorCode, phcCode } from "@/lib/codes";

function isUniqueViolation(err: unknown, hint?: string): boolean {
  const e = err as { code?: string; constraint?: string; message?: string } | null;
  if (!e || e.code !== "23505") return false;
  if (!hint) return true;
  return e.constraint === hint || String(e.message || "").includes(hint);
}

export async function createDoctor(formData: FormData) {
  const admin = await requireStaff("phc_admin");
  if (!admin.clinic_id) {
    redirect("/phc?error=" + encodeURIComponent("PHC admin is not linked to a clinic."));
  }
  const clinicId = admin.clinic_id;

  const name = String(formData.get("full_name") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();

  if (!name || !username || password.length < 6) {
    redirect(
      "/phc?error=" + encodeURIComponent("Enter a full name, username, and a password of at least 6 characters."),
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const db = await getDb();

  const outcome = await db.tx<{ ok: true; code: string } | { ok: false; error: string }>(async (tx) => {
    const [clinic] = await tx.query<{ code: string }>(`select code from clinics where id = $1`, [clinicId]);
    if (!clinic) return { ok: false, error: "Clinic not found." };

    const [existingUser] = await tx.query<{ id: string }>(
      `select id from staff where lower(username) = lower($1)`,
      [username],
    );
    if (existingUser) return { ok: false, error: "That username is already taken." };

    const [maxSeat] = await tx.query<{ n: number }>(
      `select coalesce(max(nullif(substring(code from '([0-9]+)$'), '')::int), 6)::int as n
       from staff where clinic_id = $1 and role = 'doctor'`,
      [clinicId],
    );
    let seat = maxSeat.n + 1;

    let assignedCode: string | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await tx.exec("savepoint sp_doctor");
      const candidateCode = doctorCode(clinic.code, seat);
      try {
        await tx.query(
          `insert into staff (code, clinic_id, role, full_name, username, password_hash, created_by)
           values ($1,$2,'doctor',$3,$4,$5,$6)`,
          [candidateCode, clinicId, name, username, passwordHash, admin.id],
        );
        await tx.exec("release savepoint sp_doctor");
        assignedCode = candidateCode;
        break;
      } catch (err) {
        await tx.exec("rollback to savepoint sp_doctor");
        if (isUniqueViolation(err, "staff_username_key")) {
          return { ok: false, error: "That username is already taken." };
        }
        if (isUniqueViolation(err, "staff_code_key") && attempt < 4) {
          seat += 1;
          continue;
        }
        throw err;
      }
    }

    if (!assignedCode) {
      return { ok: false, error: "Could not allocate a doctor code. Please try again." };
    }

    await tx.query(
      `insert into audit_log (actor_id, actor_role, clinic_id, action, entity)
       values ($1,$2,$3,'staff.created','staff')`,
      [admin.id, admin.role, clinicId],
    );

    return { ok: true, code: assignedCode };
  });

  if (!outcome.ok) {
    redirect("/phc?error=" + encodeURIComponent(outcome.error));
  }
  revalidatePath("/phc");
  redirect(
    `/phc?created=${encodeURIComponent(outcome.code)}&username=${encodeURIComponent(username)}`,
  );
}

export async function createClinic(formData: FormData) {
  const platform = await requireStaff("platform_admin");

  const name = String(formData.get("name") || "").trim();
  const district = String(formData.get("district") || "").trim();
  const username = String(formData.get("username") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();

  if (!name || !username || password.length < 6) {
    redirect(
      "/platform?error=" + encodeURIComponent("Enter a clinic name, admin username, and a password of at least 6 characters."),
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const db = await getDb();

  const outcome = await db.tx<
    { ok: true; clinicCode: string; adminCode: string } | { ok: false; error: string }
  >(async (tx) => {
    const [existingUser] = await tx.query<{ id: string }>(
      `select id from staff where lower(username) = lower($1)`,
      [username],
    );
    if (existingUser) return { ok: false, error: "That admin username is already taken." };

    const [maxClinic] = await tx.query<{ n: number }>(
      `select coalesce(max(nullif(substring(code from '^PHC-([0-9]+)$'), '')::int), 1041)::int as n
       from clinics`,
    );
    let seq = maxClinic.n + 1;
    let clinicId: string | null = null;
    let assignedClinicCode = "";
    let assignedAdminCode = "";

    for (let attempt = 0; attempt < 5; attempt++) {
      await tx.exec("savepoint sp_clinic");
      const code = phcCode(seq);
      const admCode = adminCode(code);
      try {
        const [clinic] = await tx.query<{ id: string }>(
          `insert into clinics (code, name, district) values ($1,$2,$3) returning id`,
          [code, name, district || null],
        );
        await tx.query(
          `insert into staff (code, clinic_id, role, full_name, username, password_hash, created_by)
           values ($1,$2,'phc_admin',$3,$4,$5,$6)`,
          [admCode, clinic.id, `${name} manager`, username, passwordHash, platform.id],
        );
        await tx.exec("release savepoint sp_clinic");
        clinicId = clinic.id;
        assignedClinicCode = code;
        assignedAdminCode = admCode;
        break;
      } catch (err) {
        await tx.exec("rollback to savepoint sp_clinic");
        if (isUniqueViolation(err, "staff_username_key")) {
          return { ok: false, error: "That admin username is already taken." };
        }
        if ((isUniqueViolation(err, "clinics_code_key") || isUniqueViolation(err, "staff_code_key")) && attempt < 4) {
          seq += 1;
          continue;
        }
        throw err;
      }
    }

    if (!clinicId) {
      return { ok: false, error: "Could not allocate a clinic code. Please try again." };
    }

    await tx.query(
      `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id)
       values ($1,'platform_admin',$2,'clinic.created','clinic',$2)`,
      [platform.id, clinicId],
    );

    return { ok: true, clinicCode: assignedClinicCode, adminCode: assignedAdminCode };
  });

  if (!outcome.ok) {
    redirect("/platform?error=" + encodeURIComponent(outcome.error));
  }
  revalidatePath("/platform");
  redirect(
    `/platform?created=${encodeURIComponent(outcome.clinicCode)}&admin=${encodeURIComponent(outcome.adminCode)}&username=${encodeURIComponent(username)}`,
  );
}
