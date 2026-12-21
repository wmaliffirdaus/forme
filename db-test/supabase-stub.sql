-- Minimal stand-in for the parts of Supabase the migrations depend on, so
-- they can be applied and their security checked on plain PostgreSQL.
-- It mirrors Supabase's roles, auth.uid(), and the old "expose everything"
-- default privileges, to prove the migrations revoke them.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (id uuid primary key);

create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
