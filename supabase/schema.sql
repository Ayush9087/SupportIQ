-- Run in the SQL editor as the backend owner. App tables are not exposed over PostgREST.
create extension if not exists vector with schema extensions;
create schema if not exists supportiq;
revoke all on schema supportiq from public, anon, authenticated;
set search_path = supportiq, extensions, public;
create table if not exists profiles(id text primary key, name text not null);
create table if not exists products(id text primary key, name text not null, price integer not null, kind text not null);
create table if not exists orders(id text primary key, owner text references profiles(id), product text references products(id), status text, ordered text, eta text, delivered text);
create table if not exists documents(id text primary key, title text, body text, file_key text);
create table if not exists chunks(id text primary key, document text references documents(id) on delete cascade, body text, embedding vector(384));
create table if not exists messages(id text primary key, owner text references profiles(id), thread text, question text, reply text, created text, feedback integer);
create table if not exists tickets(id text primary key, owner text references profiles(id), message text unique references messages(id), order_id text references orders(id), subject text, details text, status text, note text, created text);
create index if not exists customer_orders on orders(owner);
create index if not exists customer_chats on messages(owner,created);
create index if not exists customer_tickets on tickets(owner,created);
do $block$
declare t text;
begin
  foreach t in array array['profiles','products','orders','documents','chunks','messages','tickets'] loop
    execute format('alter table supportiq.%I enable row level security', t);
  end loop;
end $block$;
-- No browser policies. Only the privileged backend may query this private schema.
insert into storage.buckets (id,name,public) values ('supportiq-policies','supportiq-policies',false) on conflict do nothing;
