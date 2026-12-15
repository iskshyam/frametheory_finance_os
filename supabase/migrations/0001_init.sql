-- Frame Theory Finance OS — initial schema. Money columns are bigint PAISE.
-- NOT YET EXECUTED: needs a Supabase project (see README). Access model: RLS on, no public policies;
-- the app server uses the service-role key only after the shared PIN is verified.
create extension if not exists pgcrypto;

create table settings (id int primary key default 1 check (id=1),
  trading_name text default 'Frame Theory Studio', billing_contact text default 'Saaqhib',
  phone text default '8106991302', email text default 'frametheory01@gmail.com',
  gstin text, address text, gst_registered boolean default false, default_gst_rate numeric default 18,
  opening_bank bigint default 0, opening_cash bigint default 0, opening_drawings bigint default 0,
  pin_hash text, invoice_prefix text default 'FT', payment_terms text);
insert into settings(id) values (1);

create table clients (id uuid primary key default gen_random_uuid(), name text not null, company text,
  phone text, email text, gstin text, billing_address text, created_at timestamptz default now());
create table projects (id uuid primary key default gen_random_uuid(), client_id uuid references clients on delete restrict,
  name text not null, contract_amount bigint default 0, status text default 'Active'
  check (status in ('Lead','Active','Completed','On hold','Cancelled')), created_at timestamptz default now());
create table employees (id uuid primary key default gen_random_uuid(), name text not null, designation text,
  monthly_salary bigint not null, joining_date date, payment_pref text, active boolean default true, notes text);
create table salary_dues (id uuid primary key default gen_random_uuid(), employee_id uuid references employees,
  month date not null, due bigint not null, unique (employee_id, month));   -- one due per employee-month

create table transactions (id uuid primary key default gen_random_uuid(), date date not null,
  type text not null check (type in ('Income','Expense','Transfer')), category text not null, description text,
  client_id uuid references clients, project_id uuid references projects, employee_id uuid references employees,
  account text not null check (account in ('Business Bank','Business Cash','Owner Drawings (Hand)')),
  money_in bigint not null default 0 check (money_in >= 0), money_out bigint not null default 0 check (money_out >= 0),
  ledger text not null check (ledger in ('Business','Personal','Transfer')),
  earned_revenue bigint default 0, advance_applied bigint default 0,
  invoice_id uuid, transfer_group uuid, notes text, receipt_path text,
  dedupe_key text unique,                         -- blocks duplicate entries and duplicate Excel imports
  created_by text, created_at timestamptz default now(), updated_at timestamptz default now(),
  check ((money_in > 0) <> (money_out > 0) or type = 'Income' and earned_revenue > 0));
create index on transactions (date); create index on transactions (client_id);

create table invoices (id uuid primary key default gen_random_uuid(), number text unique, seq int generated always as identity,
  status text default 'Draft' check (status in ('Draft','Issued','Partially paid','Paid','Cancelled')),
  client_id uuid references clients, issue_date date, due_date date, gst_mode text default 'none' check (gst_mode in ('none','intra','inter')),
  gst_rate numeric default 0, discount bigint default 0, advance_received bigint default 0, notes text, terms text,
  created_by text, created_at timestamptz default now());
create table invoice_items (id uuid primary key default gen_random_uuid(), invoice_id uuid references invoices on delete cascade,
  description text, quantity numeric default 1, unit_price bigint default 0);
alter table transactions add foreign key (invoice_id) references invoices;

create table activity_log (id bigint generated always as identity primary key, at timestamptz default now(),
  actor text, action text, table_name text, record_id uuid, before jsonb, after jsonb);

create or replace function log_activity() returns trigger language plpgsql as $$
begin insert into activity_log(actor,action,table_name,record_id,before,after)
 values (coalesce(current_setting('app.actor',true),'unknown'), tg_op, tg_table_name,
  coalesce((new).id,(old).id), case when tg_op<>'INSERT' then to_jsonb(old) end, case when tg_op<>'DELETE' then to_jsonb(new) end);
 return coalesce(new,old); end $$;
do $$ declare t text; begin foreach t in array array['transactions','clients','projects','employees','salary_dues','invoices','settings'] loop
  execute format('create trigger trg_log after insert or update or delete on %I for each row execute function log_activity()', t);
  execute format('alter table %I enable row level security', t); end loop;
  execute 'alter table invoice_items enable row level security'; execute 'alter table activity_log enable row level security'; end $$;

alter publication supabase_realtime add table transactions, clients, projects, employees, salary_dues, invoices;
