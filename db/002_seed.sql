-- SwasthVaani seed data
-- Run after 001_schema.sql. Safe to re-run (it clears its own rows first).
-- Note: src/lib/db.ts auto-seeds fresh databases in Node (bcryptjs); this file
-- is the equivalent manual Postgres seed using pgcrypto.
--
-- Demo logins (change these before any real use):
--   platform admin  admin      / swasth123
--   PHC admin       phc1042    / swasth123
--   doctor          dr.arjun   / swasth123
--   doctor          dr.meena   / swasth123

delete from audit_log;
delete from reminders;
delete from inbound_messages;
delete from deliveries;
delete from care_plans;
delete from followup_questions;
delete from facts;
delete from utterances;
delete from phone_verifications;
delete from consents;
delete from visits;
delete from patients;
delete from staff;
delete from clinics;

-- ---------------------------------------------------------------------------
-- clinic
-- ---------------------------------------------------------------------------
insert into clinics (id, code, name, district, state, phone)
values (
  'aaaaaaaa-0000-0000-0000-000000000001',
  'PHC-1042',
  'Tumakuru Rural PHC',
  'Tumakuru',
  'Karnataka',
  '+91 816 000 0000'
);

-- ---------------------------------------------------------------------------
-- staff
-- ---------------------------------------------------------------------------
insert into staff (id, code, clinic_id, role, full_name, username, password_hash)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'PLT-0001', null,
   'platform_admin', 'Platform Admin', 'admin',
   crypt('swasth123', gen_salt('bf', 10))),

  ('bbbbbbbb-0000-0000-0000-000000000002', 'ADM-1042',
   'aaaaaaaa-0000-0000-0000-000000000001', 'phc_admin', 'PHC Manager', 'phc1042',
   crypt('swasth123', gen_salt('bf', 10))),

  ('bbbbbbbb-0000-0000-0000-000000000003', 'DR-1042-07',
   'aaaaaaaa-0000-0000-0000-000000000001', 'doctor', 'Dr Arjun Sharma', 'dr.arjun',
   crypt('swasth123', gen_salt('bf', 10))),

  ('bbbbbbbb-0000-0000-0000-000000000004', 'DR-1042-08',
   'aaaaaaaa-0000-0000-0000-000000000001', 'doctor', 'Dr Meena Rao', 'dr.meena',
   crypt('swasth123', gen_salt('bf', 10)));

-- ---------------------------------------------------------------------------
-- patients
-- ---------------------------------------------------------------------------
insert into patients (id, code, clinic_id, full_name, phone, year_of_birth, created_by)
values
  ('cccccccc-0000-0000-0000-000000000001', 'PT-7F3K9Q',
   'aaaaaaaa-0000-0000-0000-000000000001', 'Jayamma', '9000000001', 1965,
   'bbbbbbbb-0000-0000-0000-000000000003'),

  ('cccccccc-0000-0000-0000-000000000002', 'PT-3M2K8D',
   'aaaaaaaa-0000-0000-0000-000000000001', 'Lakshmi', '9000000002', 1971,
   'bbbbbbbb-0000-0000-0000-000000000003'),

  ('cccccccc-0000-0000-0000-000000000003', 'PT-9Q4T1Z',
   'aaaaaaaa-0000-0000-0000-000000000001', 'Ramesh', '9000000003', 1958,
   'bbbbbbbb-0000-0000-0000-000000000004');

-- ---------------------------------------------------------------------------
-- consent for Jayamma
-- ---------------------------------------------------------------------------
insert into consents (patient_id, visit_id, consent_type, granted, method, recorded_by)
values
  ('cccccccc-0000-0000-0000-000000000001', null, 'recording', true, 'verbal_witnessed',
   'bbbbbbbb-0000-0000-0000-000000000003'),
  ('cccccccc-0000-0000-0000-000000000001', null, 'storage', true, 'verbal_witnessed',
   'bbbbbbbb-0000-0000-0000-000000000003'),
  ('cccccccc-0000-0000-0000-000000000001', null, 'messaging', true, 'verbal_witnessed',
   'bbbbbbbb-0000-0000-0000-000000000003');

-- ---------------------------------------------------------------------------
-- a finished visit, used as the offline demo fallback
-- ---------------------------------------------------------------------------
insert into visits (id, code, clinic_id, patient_id, doctor_id, status,
                    chief_complaint, started_at, approved_at, sent_at, duration_seconds)
values (
  'dddddddd-0000-0000-0000-000000000001',
  'VS-20261125-0001',
  'aaaaaaaa-0000-0000-0000-000000000001',
  'cccccccc-0000-0000-0000-000000000001',
  'bbbbbbbb-0000-0000-0000-000000000003',
  'sent',
  'stomach pain for three days',
  now() - interval '2 hours',
  now() - interval '110 minutes',
  now() - interval '105 minutes',
  168
);

insert into utterances (id, visit_id, speaker, kind, seq, transcript_original, transcript_en, confidence, audio_path, start_ms, end_ms)
values
  ('eeeeeeee-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001',
   'patient', 'complaint', 1,
   'ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ. ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ.',
   'I have stomach pain, it has been three days. It gets worse after eating. I am taking sugar tablets.',
   0.920, 'demo/seg-1.mp3', 0, 11200),

  ('eeeeeeee-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001',
   'patient', 'followup', 2,
   'ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.',
   'No vomiting. No fever.',
   0.880, 'demo/seg-2.mp3', 12000, 15400),

  ('eeeeeeee-0000-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000001',
   'patient', 'confirmation', 3,
   'ಹೌದು, ಅರ್ಥ ಆಯಿತು.',
   'Yes, I understood.',
   0.940, 'demo/seg-3.mp3', 40000, 42000);

insert into facts (visit_id, utterance_id, label, value, normalized_value, source, confidence, char_start, char_end)
values
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001',
   'complaint', 'stomach pain', 'stomach pain', 'patient', 0.940, 0, 13),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001',
   'duration', 'three days', 'P3D', 'patient', 0.930, 20, 33),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001',
   'aggravating_factor', 'worse after eating', 'postprandial', 'inferred', 0.800, 36, 60),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001',
   'current_medicine', 'sugar tablet', 'metformin (unconfirmed)', 'patient', 0.720, 64, 90),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
   'vomiting', 'none', 'negated', 'patient', 0.910, 0, 12),
  ('dddddddd-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000002',
   'fever', 'none', 'negated', 'patient', 0.910, 14, 24);

insert into followup_questions (visit_id, seq, question_kn, question_en, answer_utterance_id, answer_yes_no)
values
  ('dddddddd-0000-0000-0000-000000000001', 1,
   'ವಾಂತಿ ಆಗಿದೆಯಾ?', 'Any vomiting?',
   'eeeeeeee-0000-0000-0000-000000000002', false),
  ('dddddddd-0000-0000-0000-000000000001', 2,
   'ಜ್ವರ ಇದೆಯಾ?', 'Any fever?',
   'eeeeeeee-0000-0000-0000-000000000002', false);

insert into care_plans (visit_id, advice_en, advice_kn, medicines, warning_signs_kn,
                        recheck_days, recheck_on, confirmed_by_patient, confirmed_at)
values (
  'dddddddd-0000-0000-0000-000000000001',
  'Eat light food. Drink ORS after loose stools. Continue your sugar tablet. Come back in three days if the pain continues.',
  'ಹಗುರವಾದ ಆಹಾರ ತಿನ್ನಿ. ಓಆರ್‌ಎಸ್ ಕುಡಿಯಿರಿ. ಸಕ್ಕರೆ ಮಾತ್ರೆ ಮುಂದುವರಿಸಿ. ನೋವು ಮುಂದುವರಿದರೆ ಮೂರು ದಿನದಲ್ಲಿ ಮತ್ತೆ ಬನ್ನಿ.',
  '[{"name":"ORS","dose":"1 packet in 1 litre water","times":["after each loose stool"],"days":3,"pictogram":"sachet"},
    {"name":"Metformin","dose":"as before","times":["morning","night"],"days":30,"pictogram":"tablet"}]'::jsonb,
  'ತೀವ್ರ ಹೊಟ್ಟೆ ನೋವು, ರಕ್ತ ವಾಂತಿ, ಪ್ರಜ್ಞೆ ತಪ್ಪಿದರೆ ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.',
  3,
  current_date + 3,
  true,
  now() - interval '108 minutes'
);

insert into deliveries (visit_id, channel, status, text_kn, sent_at, confirmed_at)
values (
  'dddddddd-0000-0000-0000-000000000001',
  'telegram',
  'confirmed',
  'ನಮಸ್ಕಾರ ಜಯಮ್ಮ ಅವರೇ, ಇಂದಿನ ಭೇಟಿಯ ವಿವರ ಇಲ್ಲಿದೆ.',
  now() - interval '105 minutes',
  now() - interval '101 minutes'
);

insert into reminders (visit_id, due_on, message_kn, status)
values (
  'dddddddd-0000-0000-0000-000000000001',
  current_date + 3,
  'ನಮಸ್ಕಾರ ಜಯಮ್ಮ ಅವರೇ, ನಾಳೆ ಮತ್ತೆ ಔಷಧಿ ಕೇಂದ್ರಕ್ಕೆ ಬನ್ನಿ.',
  'pending'
);

insert into audit_log (actor_id, actor_role, clinic_id, action, entity, entity_id, meta)
values (
  'bbbbbbbb-0000-0000-0000-000000000003',
  'doctor',
  'aaaaaaaa-0000-0000-0000-000000000001',
  'visit.sent',
  'visit',
  'dddddddd-0000-0000-0000-000000000001',
  '{"channel":"telegram"}'::jsonb
);
