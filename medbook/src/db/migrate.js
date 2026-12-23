const { pool } = require("./pool");

async function migrate() {
  await pool.query(`
    create table if not exists patients (
      id serial primary key,
      name varchar(150) not null,
      phone varchar(30) not null
    );

    create table if not exists users (
      id serial primary key,
      name varchar(150) not null,
      email varchar(150) unique not null,
      demo_password varchar(80) not null default 'demo123',
      role varchar(20) not null check (role in ('patient', 'staff')),
      patient_id integer references patients(id)
    );

    alter table users add column if not exists demo_password varchar(80) not null default 'demo123';

    create table if not exists specializations (
      id serial primary key,
      name varchar(120) unique not null
    );

    create table if not exists doctors (
      id serial primary key,
      name varchar(150) not null,
      title varchar(150) not null,
      room varchar(50) not null,
      specialization_id integer not null references specializations(id)
    );

    create table if not exists slots (
      id serial primary key,
      doctor_id integer not null references doctors(id),
      date date not null,
      start_time time not null,
      end_time time not null,
      status varchar(20) not null default 'available' check (status in ('available', 'booked'))
    );

    create table if not exists appointments (
      id serial primary key,
      patient_id integer not null references patients(id),
      slot_id integer not null references slots(id),
      status varchar(20) not null default 'booked' check (status in ('booked', 'confirmed', 'cancelled')),
      type varchar(20) not null default 'in_person' check (type in ('in_person', 'online')),
      created_at timestamptz not null default now()
    );

    create unique index if not exists one_active_appointment_per_slot
      on appointments(slot_id)
      where status in ('booked', 'confirmed');

    create table if not exists waiting_list_entries (
      id serial primary key,
      patient_id integer not null references patients(id),
      specialization_id integer not null references specializations(id),
      doctor_id integer references doctors(id),
      preferred_type varchar(20) not null default 'in_person' check (preferred_type in ('in_person', 'online')),
      desired_date_from date,
      desired_date_to date,
      priority varchar(20) not null default 'normal' check (priority in ('urgent', 'high', 'normal')),
      priority_reason text,
      priority_updated_by integer references users(id),
      priority_updated_at timestamptz,
      status varchar(20) not null default 'waiting' check (status in ('waiting', 'offered', 'fulfilled', 'cancelled')),
      created_by_user_id integer not null references users(id),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      check (desired_date_from is null or desired_date_to is null or desired_date_from <= desired_date_to)
    );

    create unique index if not exists one_active_waiting_entry_per_patient_target
      on waiting_list_entries (patient_id, specialization_id, coalesce(doctor_id, 0))
      where status in ('waiting', 'offered');

    create index if not exists idx_waiting_list_matching
      on waiting_list_entries (specialization_id, status, created_at, id);

    create table if not exists appointment_offers (
      id serial primary key,
      slot_id integer not null references slots(id),
      waiting_entry_id integer not null references waiting_list_entries(id),
      patient_id integer not null references patients(id),
      appointment_id integer references appointments(id),
      status varchar(20) not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired', 'revoked')),
      expires_at timestamptz not null,
      responded_at timestamptz,
      created_at timestamptz not null default now()
    );

    create unique index if not exists one_pending_offer_per_slot
      on appointment_offers (slot_id)
      where status = 'pending';

    create index if not exists idx_appointment_offers_slot_patient
      on appointment_offers (slot_id, patient_id, status);

    create index if not exists idx_appointment_offers_pending_expires
      on appointment_offers (expires_at)
      where status = 'pending';

    create index if not exists idx_appointment_offers_patient_status
      on appointment_offers (patient_id, status, expires_at);

    create table if not exists notifications (
      id serial primary key,
      user_id integer not null references users(id),
      event_type varchar(50) not null,
      title varchar(200) not null,
      message text not null,
      related_entity_type varchar(30),
      related_entity_id integer,
      is_read boolean not null default false,
      read_at timestamptz,
      created_at timestamptz not null default now()
    );

    create index if not exists idx_notifications_user_created
      on notifications (user_id, is_read, created_at desc);

    -- 002-smart-reschedule: chỉ thêm, không sửa cấu trúc cũ.
    alter table waiting_list_entries
      add column if not exists source_appointment_id integer references appointments(id);

    create unique index if not exists one_active_earlier_request_per_appointment
      on waiting_list_entries (source_appointment_id)
      where status in ('waiting', 'offered') and source_appointment_id is not null;

    create table if not exists appointment_reschedules (
      id serial primary key,
      patient_id integer not null references patients(id),
      root_appointment_id integer not null references appointments(id),
      from_appointment_id integer not null references appointments(id),
      to_appointment_id integer not null references appointments(id),
      from_slot_id integer not null references slots(id),
      to_slot_id integer not null references slots(id),
      kind varchar(20) not null check (kind in ('manual', 'waitlist')),
      actor_user_id integer not null references users(id),
      reason text,
      created_at timestamptz not null default now()
    );

    create index if not exists idx_reschedules_to_appointment
      on appointment_reschedules (to_appointment_id);

    -- 003-secure-auth
    alter table users add column if not exists password_hash text;
    alter table users add column if not exists failed_logins integer not null default 0;
    alter table users add column if not exists locked_until timestamptz;

    create unique index if not exists one_account_per_email on users (lower(email));

    create table if not exists auth_challenges (
      id varchar(36) primary key,
      purpose varchar(20) not null check (purpose in ('login', 'register', 'reset')),
      email varchar(150) not null,
      user_id integer references users(id),
      code_hash char(64) not null,
      payload jsonb,
      attempts integer not null default 0,
      expires_at timestamptz not null,
      consumed_at timestamptz,
      created_at timestamptz not null default now()
    );

    create index if not exists idx_auth_challenges_email
      on auth_challenges (email, purpose, created_at desc);

    create table if not exists auth_sessions (
      id serial primary key,
      user_id integer not null references users(id),
      token_hash char(64) unique not null,
      ip varchar(64),
      user_agent varchar(200),
      created_at timestamptz not null default now(),
      expires_at timestamptz not null,
      revoked_at timestamptz
    );

    create table if not exists auth_events (
      id serial primary key,
      user_id integer references users(id),
      email varchar(150),
      event varchar(40) not null,
      ip varchar(64),
      created_at timestamptz not null default now()
    );

    create table if not exists mail_outbox (
      id serial primary key,
      email varchar(150) not null,
      subject varchar(200) not null,
      body text not null,
      created_at timestamptz not null default now()
    );

  `);
}

if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error);
      pool.end().finally(() => process.exit(1));
    });
}

module.exports = { migrate };
