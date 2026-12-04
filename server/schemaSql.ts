// Disalin dari supabase/schema.sql (jaga agar tetap sama).
export const SCHEMA_SQL = String.raw`
-- Skema database SIM Sarpras SMK IT Ibnul Qayyim (Supabase / Postgres).
-- Dijalankan otomatis oleh server saat pertama terhubung; aman dijalankan ulang.
--
-- Keamanan: Row Level Security aktif TANPA policy, sehingga kunci publik
-- (anon/authenticated) Supabase tidak bisa membaca atau menulis apa pun.
-- Hanya server aplikasi (koneksi DATABASE_URL) yang dapat mengakses data.

create table if not exists sarpras_meta (
  key text primary key,
  value jsonb not null
);

-- Satu baris per koleksi data (aset, BHP, ruangan, peminjaman, dst.).
-- "version" naik setiap kali disimpan; dipakai untuk mendeteksi konflik.
create table if not exists sarpras_stores (
  key text primary key,
  value jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists sarpras_users (
  id text primary key,
  email text not null unique,
  name text not null,
  role text not null,
  status text not null default 'Aktif',
  password_hash text not null,
  default_password boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Token sesi disimpan dalam bentuk hash SHA-256.
create table if not exists sarpras_sessions (
  token text primary key,
  user_id text not null,
  expires_at timestamptz not null
);
create index if not exists sarpras_sessions_user_idx on sarpras_sessions (user_id);

create table if not exists sarpras_logs (
  id bigint generated always as identity primary key,
  time timestamptz not null default now(),
  user_id text,
  user_name text not null,
  role text not null,
  menu text not null,
  action text not null,
  target text not null,
  details text not null default ''
);
create index if not exists sarpras_logs_time_idx on sarpras_logs (time desc);

alter table sarpras_meta enable row level security;
alter table sarpras_stores enable row level security;
alter table sarpras_users enable row level security;
alter table sarpras_sessions enable row level security;
alter table sarpras_logs enable row level security;
`;
