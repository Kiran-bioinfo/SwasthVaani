-- Run after the seed to confirm everything landed.
-- Every query should return rows; the last two show what a support lookup does.

select 'clinics' as table_name, count(*) from clinics
union all select 'staff', count(*) from staff
union all select 'patients', count(*) from patients
union all select 'visits', count(*) from visits
union all select 'utterances', count(*) from utterances
union all select 'facts', count(*) from facts
union all select 'followup_questions', count(*) from followup_questions
union all select 'care_plans', count(*) from care_plans
union all select 'deliveries', count(*) from deliveries
union all select 'reminders', count(*) from reminders
union all select 'consents', count(*) from consents
union all select 'audit_log', count(*) from audit_log;

-- role shape
select role, count(*) from staff group by role order by role;

-- support lookup by patient code: who, which clinic, which doctor, last delivery
select
  p.code        as patient_code,
  p.full_name,
  c.code        as clinic_code,
  d.code        as doctor_code,
  v.code        as visit_code,
  v.status,
  dl.status     as delivery_status
from patients p
join clinics c on c.id = p.clinic_id
left join visits v on v.patient_id = p.id
left join staff d on d.id = v.doctor_id
left join deliveries dl on dl.visit_id = v.id
where p.code = 'PT-7F3K9Q';

-- support lookup by visit code: every line the doctor saw, with its audio segment
select
  f.label,
  f.value,
  f.source,
  f.is_red_flag,
  u.seq as audio_segment,
  u.transcript_original
from facts f
join visits v on v.id = f.visit_id
left join utterances u on u.id = f.utterance_id
where v.code = 'VS-20261125-0001'
order by u.seq, f.label;
