// Every table and index. Safe to run more than once.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS doctors (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  speciality   text NOT NULL,
  working_days int[] NOT NULL,          -- 1 = Monday ... 7 = Sunday
  opens_at     time NOT NULL,
  closes_at    time NOT NULL,
  CHECK (closes_at > opens_at)
);

CREATE TABLE IF NOT EXISTS users (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('patient', 'reception', 'doctor')),
  doctor_id     text REFERENCES doctors(id)
);

CREATE TABLE IF NOT EXISTS appointments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id  text NOT NULL REFERENCES doctors(id),
  patient_id text NOT NULL REFERENCES users(id),
  start_at   timestamp NOT NULL,        -- clinic local time, no timezone
  status     text NOT NULL DEFAULT 'BOOKED'
             CHECK (status IN ('BOOKED', 'CANCELLED')),
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (extract(minute FROM start_at) IN (0, 30) AND extract(second FROM start_at) = 0)
);

-- Two patients can never hold the same doctor slot, even if they confirm at
-- the same moment. Only BOOKED rows count, so a cancelled slot can be reused.
CREATE UNIQUE INDEX IF NOT EXISTS one_booking_per_doctor_slot
  ON appointments (doctor_id, start_at) WHERE status = 'BOOKED';

-- One patient cannot be in two places at once.
CREATE UNIQUE INDEX IF NOT EXISTS one_booking_per_patient_slot
  ON appointments (patient_id, start_at) WHERE status = 'BOOKED';

-- What a confirmation card shows. Creating one does not change an appointment.
CREATE TABLE IF NOT EXISTS proposals (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     text NOT NULL REFERENCES users(id),
  action         text NOT NULL CHECK (action IN ('BOOK', 'RESCHEDULE', 'CANCEL')),
  appointment_id uuid REFERENCES appointments(id) ON DELETE CASCADE,
  doctor_id      text NOT NULL REFERENCES doctors(id),
  old_start      timestamp,
  new_start      timestamp,
  reason         text,
  status         text NOT NULL DEFAULT 'PENDING'
                 CHECK (status IN ('PENDING', 'CONFIRMED', 'DECLINED', 'REPLACED', 'FAILED')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (action = 'CANCEL' OR new_start IS NOT NULL),
  CHECK (action = 'BOOK' OR old_start IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_proposal_per_patient
  ON proposals (patient_id) WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     text NOT NULL REFERENCES users(id),
  sender      text NOT NULL CHECK (sender IN ('patient', 'assistant')),
  content     text NOT NULL,
  proposal_id uuid REFERENCES proposals(id) ON DELETE SET NULL,
  options     jsonb,                    -- slot buttons
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_by_user ON messages (user_id, id);

-- The unfinished request, so follow-ups like "11:30 is fine" work.
CREATE TABLE IF NOT EXISTS chat_state (
  user_id text PRIMARY KEY REFERENCES users(id),
  request jsonb NOT NULL
);

-- Change history for reception.
CREATE TABLE IF NOT EXISTS change_log (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  action         text NOT NULL CHECK (action IN ('BOOK', 'RESCHEDULE', 'CANCEL')),
  old_start      timestamp,
  new_start      timestamp,
  changed_by     text NOT NULL REFERENCES users(id),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Which patient uses which WhatsApp number. One number per patient.
CREATE TABLE IF NOT EXISTS whatsapp_links (
  phone      text PRIMARY KEY,          -- "+923001234567", or "demo:bilal"
  user_id    text NOT NULL UNIQUE REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One-time codes that prove a number belongs to a logged-in patient.
CREATE TABLE IF NOT EXISTS whatsapp_codes (
  user_id    text PRIMARY KEY REFERENCES users(id),
  code       text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

-- Twilio can deliver the same message twice. Each id is handled once.
CREATE TABLE IF NOT EXISTS whatsapp_received (
  id         text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Messages on the demo phone, which stands in for WhatsApp without Twilio.
CREATE TABLE IF NOT EXISTS demo_phone_messages (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone      text NOT NULL,             -- "demo:bilal"
  mine       boolean NOT NULL,          -- true if the patient wrote it
  content    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One reminder per appointment time. A moved appointment gets a new one.
CREATE TABLE IF NOT EXISTS reminders (
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  start_at       timestamp NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, start_at)
);

-- Patients waiting for a booked time to become free.
CREATE TABLE IF NOT EXISTS waitlist (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     text NOT NULL REFERENCES users(id),
  doctor_id      text NOT NULL REFERENCES doctors(id),
  start_at       timestamp NOT NULL,
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL, -- the one to move, if any
  reason         text,
  language       text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, doctor_id, start_at)
);

-- Patients added by reception. They have a users row, but cannot log in.
CREATE TABLE IF NOT EXISTS walk_ins (
  user_id text PRIMARY KEY REFERENCES users(id),
  phone   text
);

-- Doctor leave and clinic holidays. Both dates are included.
CREATE TABLE IF NOT EXISTS closures (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id text REFERENCES doctors(id),          -- NULL = the whole clinic
  from_date date NOT NULL,
  to_date   date NOT NULL,
  reason    text,
  CHECK (to_date >= from_date)
);
`
