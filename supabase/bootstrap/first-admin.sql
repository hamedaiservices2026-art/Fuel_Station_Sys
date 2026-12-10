-- Run once in the Supabase SQL editor of a new project, after the migrations, to create the
-- organization and its first Management user. The demo seed (supabase/seed.sql) is NOT for a real
-- project. Before running: Authentication > Users > Add user, with email adm-1@okten.local
-- (the user code followed by @okten.local) and a strong password, "Auto confirm" ticked.
-- Then change the names below if needed and run this script.
with org as (
  insert into public.organizations (name_ar, name_en) values ('أوكتن', 'Okten')
  returning id
)
insert into public.profiles (id, org_id, code, full_name, role)
select u.id, org.id, 'ADM-1', 'Okten Admin', 'management'
from auth.users u, org
where u.email = 'adm-1@okten.local';
