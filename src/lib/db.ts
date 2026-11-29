import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";

export type Row = Record<string, any>;

export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  tx<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

let shared: Promise<Db> | null = null;

export function getDb(): Promise<Db> {
  if (!shared) shared = boot();
  return shared;
}

async function boot(): Promise<Db> {
  if (!fs.existsSync("/.dockerenv")) {
    // Not running inside Docker: embedded PGlite for local development
    const db = await connectEmbedded();
    await migrate(db);
    return db;
  }
  const url = process.env.DATABASE_URL?.trim();
  const db = url ? await connectPostgres(url) : await connectEmbedded();
  await migrate(db);
  return db;
}

/* ------------------------------------------------------------------ */
/* drivers and the one thing they must agree on                        */
/* ------------------------------------------------------------------ */

async function connectEmbedded(): Promise<Db> {
  const dir = process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, "pg")
    : path.join(process.cwd(), "data", "pg");
  fs.mkdirSync(dir, { recursive: true });

  let client: Awaited<ReturnType<typeof openEmbedded>>;
  try {
    client = await openEmbedded(dir);
  } catch (err) {
    // A container killed mid-write can leave the embedded Postgres in a state
    // its WASM build cannot recover from: it aborts inside startup with
    // "RuntimeError: Aborted()". The seed is deterministic, so moving the
    // directory aside is safe and keeps `docker compose up` working on the
    // next start. The old directory is kept for inspection, never deleted.
    const aside = `${dir}.broken-${Date.now()}`;
    console.warn(
      `[db] embedded database at ${dir} could not be opened; moving it to ${aside} and reseeding`,
      err,
    );
    try {
      fs.renameSync(dir, aside);
    } catch {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    fs.mkdirSync(dir, { recursive: true });
    client = await openEmbedded(dir);
  }

  const wrapEmbedded = (
    runner: {
      query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
      exec(sql: string): Promise<unknown>;
    },
    inTx: boolean,
  ): Db => {
    const handle: Db = {
      async query<T>(sql: string, params: unknown[] = []) {
        const result = await runner.query<T>(sql, params);
        return result.rows;
      },
      async exec(sql: string) {
        await runner.exec(sql);
      },
      tx<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
        if (inTx) return fn(handle);
        return client.transaction(async (t) => fn(wrapEmbedded(t, true)));
      },
    };
    return handle;
  };

  return wrapEmbedded(client, false);
}

async function openEmbedded(dir: string) {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dir);
  await client.waitReady;
  // A directory that opens but cannot answer is just as broken. Probe before
  // handing it to the app so recovery happens here, not in a page render.
  await client.query("select 1");
  return client;
}

async function connectPostgres(connectionString: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString,
    max: 5,
    ssl: connectionString.includes("supabase.co") || connectionString.includes("supabase.com")
      ? { rejectUnauthorized: false }
      : undefined,
  });
  const wrapClient = (c: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> }): Db => {
    const txDb: Db = {
      async query<T>(sql: string, params: unknown[] = []) {
        const result = await c.query(sql, params as any[]);
        return result.rows as T[];
      },
      async exec(sql: string) {
        await c.query(sql);
      },
      tx<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
        return fn(txDb);
      },
    };
    return txDb;
  };

  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await pool.query(sql, params as any[]);
      return result.rows as T[];
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async tx<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const res = await fn(wrapClient(c));
        await c.query("COMMIT");
        return res;
      } catch (err) {
        try {
          await c.query("ROLLBACK");
        } catch {
          // keep original error
        }
        throw err;
      } finally {
        c.release();
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* schema + seed, run exactly once                                    */
/* ------------------------------------------------------------------ */

async function migrate(db: Db) {
  const [row] = await db.query<{ t: string | null }>(
    "select to_regclass('public.clinics')::text as t",
  );
  if (row?.t) return;

  const file = path.join(process.cwd(), "db", "001_schema.sql");
  let schema = fs.readFileSync(file, "utf8");
  // pglite has no extensions, and it does not need pgcrypto: passwords are
  // hashed in node, and gen_random_uuid is built into postgres 13 and later.
  schema = schema.replace(/create extension[^;]+;/gi, "");
  await db.exec(schema);
  await seed(db);
}

const PATIENTS = [
  { id: "cccccccc-0000-0000-0000-000000000001", code: "PT-7F3K9Q", name: "Jayamma", phone: "9000000001", yob: 1965, doctor: "bbbbbbbb-0000-0000-0000-000000000003" },
  { id: "cccccccc-0000-0000-0000-000000000002", code: "PT-3M2K8D", name: "Lakshmi", phone: "9000000002", yob: 1971, doctor: "bbbbbbbb-0000-0000-0000-000000000003" },
  { id: "cccccccc-0000-0000-0000-000000000003", code: "PT-9Q4T1Z", name: "Ramesh", phone: "9000000003", yob: 1958, doctor: "bbbbbbbb-0000-0000-0000-000000000004" },
];

async function seed(db: Db) {
  const clinic = "aaaaaaaa-0000-0000-0000-000000000001";
  const pass = await bcrypt.hash("swasth123", 10);

  await db.query(
    `insert into clinics (id, code, name, district, state, phone)
     values ($1,'PHC-1042','Tumakuru Rural PHC','Tumakuru','Karnataka','+91 816 000 0000')`,
    [clinic],
  );

  await db.query(
    `insert into staff (id, code, clinic_id, role, full_name, username, password_hash) values
      ($1,'PLT-0001',null,'platform_admin','Platform Admin','admin',$5),
      ($2,'ADM-1042',$6,'phc_admin','PHC Manager','phc1042',$5),
      ($3,'DR-1042-07',$6,'doctor','Dr Arjun Sharma','dr.arjun',$5),
      ($4,'DR-1042-08',$6,'doctor','Dr Meena Rao','dr.meena',$5)`,
    [
      "bbbbbbbb-0000-0000-0000-000000000001",
      "bbbbbbbb-0000-0000-0000-000000000002",
      "bbbbbbbb-0000-0000-0000-000000000003",
      "bbbbbbbb-0000-0000-0000-000000000004",
      pass,
      clinic,
    ],
  );

  for (const p of PATIENTS) {
    await db.query(
      `insert into patients (id, code, clinic_id, full_name, phone, year_of_birth, created_by)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [p.id, p.code, clinic, p.name, p.phone, p.yob, p.doctor],
    );
  }

  for (const kind of ["recording", "storage", "messaging"]) {
    await db.query(
      `insert into consents (patient_id, consent_type, granted, method, recorded_by)
       values ($1,$2,true,'verbal_witnessed',$3)`,
      [PATIENTS[0].id, kind, PATIENTS[0].doctor],
    );
  }

  await db.query(
    `insert into visits (id, code, clinic_id, patient_id, doctor_id, status,
                         chief_complaint, started_at, approved_at, sent_at, duration_seconds)
     values ($1,'VS-20261125-0001',$2,$3,$4,'sent','stomach pain for three days',
             now() - interval '2 hours', now() - interval '110 minutes',
             now() - interval '105 minutes', 168)`,
    ["dddddddd-0000-0000-0000-000000000001", clinic, PATIENTS[0].id, PATIENTS[0].doctor],
  );

  const segments = [
    ["eeeeeeee-0000-0000-0000-000000000001", "patient", "complaint", 1,
      "ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ. ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ.",
      "I have stomach pain, it has been three days. It gets worse after eating. I am taking sugar tablets.", 0.92, 0, 11200],
    ["eeeeeeee-0000-0000-0000-000000000002", "patient", "followup", 2,
      "ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.", "No vomiting. No fever.", 0.88, 12000, 15400],
    ["eeeeeeee-0000-0000-0000-000000000003", "patient", "confirmation", 3,
      "ಹೌದು, ಅರ್ಥ ಆಯಿತು.", "Yes, I understood.", 0.94, 40000, 42000],
  ] as const;

  const audioPaths = [
    "demo/seg-1.mp3",
    "demo/seg-2.mp3",
    "demo/seg-3.mp3",
  ];
  for (let i = 0; i < segments.length; i++) {
    const [id, speaker, kind, seq, kn, en, conf, startMs, endMs] = segments[i];
    await db.query(
      `insert into utterances (id, visit_id, speaker, kind, seq, transcript_original, transcript_en, confidence, audio_path, start_ms, end_ms)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, "dddddddd-0000-0000-0000-000000000001", speaker, kind, seq, kn, en, conf, audioPaths[i], startMs, endMs],
    );
  }

  const facts = [
    ["complaint", "stomach pain", "stomach pain", "patient", 0.94, 0, 13, 1],
    ["duration", "three days", "P3D", "patient", 0.93, 20, 33, 1],
    ["aggravating_factor", "worse after eating", "postprandial", "inferred", 0.8, 36, 60, 1],
    ["current_medicine", "sugar tablet", "metformin (unconfirmed)", "patient", 0.72, 64, 90, 1],
    ["vomiting", "none", "negated", "patient", 0.91, 0, 12, 2],
    ["fever", "none", "negated", "patient", 0.91, 14, 24, 2],
  ] as const;

  for (const [label, value, norm, source, conf, cs, ce, seg] of facts) {
    await db.query(
      `insert into facts (visit_id, utterance_id, label, value, normalized_value, source, confidence, char_start, char_end)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        "dddddddd-0000-0000-0000-000000000001",
        `eeeeeeee-0000-0000-0000-00000000000${seg}`,
        label, value, norm, source, conf, cs, ce,
      ],
    );
  }

  await db.query(
    `insert into followup_questions (visit_id, seq, question_kn, question_en, answer_utterance_id, answer_yes_no) values
      ($1,1,'ವಾಂತಿ ಆಗಿದೆಯಾ?','Any vomiting?','eeeeeeee-0000-0000-0000-000000000002',false),
      ($1,2,'ಜ್ವರ ಇದೆಯಾ?','Any fever?','eeeeeeee-0000-0000-0000-000000000002',false)`,
    ["dddddddd-0000-0000-0000-000000000001"],
  );

  await db.query(
    `insert into care_plans (visit_id, advice_en, advice_kn, medicines, warning_signs_kn,
                             recheck_days, recheck_on, confirmed_by_patient, confirmed_at)
     values ($1,$2,$3,$4,$5,3,current_date + 3,true, now() - interval '108 minutes')`,
    [
      "dddddddd-0000-0000-0000-000000000001",
      "Eat light food. Drink ORS after loose stools. Continue your sugar tablet. Come back in three days if the pain continues.",
      "ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್‌ಎಸ್ ಕುಡಿಯಿರಿ. ಸಕ್ಕರೆ ಮಾತ್ರೆ ಮುಂದುವರಿಸಿ. ನೋವು ಮುಂದುವರಿದರೆ ಮೂರು ದಿನದಲ್ಲಿ ಮತ್ತೆ ಬನ್ನಿ.",
      JSON.stringify([
        { name: "ORS", dose: "1 packet in 1 litre water", times: ["after each loose stool"], days: 3, pictogram: "sachet" },
        { name: "Metformin", dose: "as before", times: ["morning", "night"], days: 30, pictogram: "tablet" },
      ]),
      "ತೀವ್ರ ಹೊಟ್ಟೆ ನೋವು, ರಕ್ತ ವಾಂತಿ, ಪ್ರಜ್ಞೆ ತಪ್ಪಿದರೆ ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.",
    ],
  );

  await db.query(
    `insert into deliveries (visit_id, channel, status, text_kn, sent_at, confirmed_at)
     values ($1,'telegram','confirmed','ನಮಸ್ಕಾರ ಜಯಮ್ಮ ಅವರೇ, ಇಂದಿನ ಭೇಟಿಯ ವಿವರ ಇಲ್ಲಿದೆ.',
             now() - interval '105 minutes', now() - interval '101 minutes')`,
    ["dddddddd-0000-0000-0000-000000000001"],
  );

  await db.query(
    `insert into reminders (visit_id, due_on, message_kn, status)
     values ($1, current_date + 3, 'ನಮಸ್ಕಾರ ಜಯಮ್ಮ ಅವರೇ, ನಾಳೆ ಮತ್ತೆ ಔಷಧಿ ಕೇಂದ್ರಕ್ಕೆ ಬನ್ನಿ.', 'pending')`,
    ["dddddddd-0000-0000-0000-000000000001"],
  );

  await db.query(
    `insert into inbound_messages (id, clinic_id, patient_id, visit_id, telegram_chat_id, body, status, danger_flag, handled_by, created_at)
     values
       ($1,$4,$5,$6,901001,'ಹೊಟ್ಟೆ ನೋವು ಕಡಿಮೆಯಾಗಿದೆ. ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡೆ.','new',false,null,now() - interval '18 minutes'),
       ($2,$4,$5,$6,901001,'ನನ್ನ ತಲೆ ತುಂಬಾ ಸುತ್ತುತ್ತಿದೆ, ನಿಂತುಕೊಳ್ಳಲು ಆಗ್ತಿಲ್ಲ.','seen',true,$7,now() - interval '2 hours'),
       ($3,$4,$8,$9,901002,'ಯಾವ ಸಮಯದಲ್ಲಿ ಮತ್ತೆ ಬರಬೇಕು?','closed',false,$7,now() - interval '1 day')`,
    [
      "eeeeeeee-0000-0000-0000-000000000001",
      "eeeeeeee-0000-0000-0000-000000000002",
      "eeeeeeee-0000-0000-0000-000000000003",
      clinic,
      PATIENTS[0].id,
      "dddddddd-0000-0000-0000-000000000001",
      PATIENTS[0].doctor,
      PATIENTS[1].id,
      "dddddddd-0000-0000-0000-000000000002",
    ],
  );

  await db.query(
    `insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id, meta)
     values ($1,'doctor',$2,'visit.sent','visit',$3,$4::jsonb)`,
    [
      "bbbbbbbb-0000-0000-0000-000000000003",
      clinic,
      "dddddddd-0000-0000-0000-000000000001",
      JSON.stringify({ channel: "telegram" }),
    ],
  );
}

export const DEMO = {
  clinicId: "aaaaaaaa-0000-0000-0000-000000000001",
  doctorId: "bbbbbbbb-0000-0000-0000-000000000003",
  patientId: "cccccccc-0000-0000-0000-000000000001",
  visitId: "dddddddd-0000-0000-0000-000000000001",
  visitCode: "VS-20261125-0001",
};
