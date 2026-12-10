-- Photos: meter readings (station supervisors) and delivery notes (Drivers on a Job link, who have
-- no account). Skipped where there is no Supabase Storage, such as the plain-Postgres test database.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;

  -- Signed-in users upload and view photos.
  create policy photos_read on storage.objects for select to authenticated
    using (bucket_id = 'photos');
  create policy photos_upload on storage.objects for insert to authenticated
    with check (bucket_id = 'photos');
  -- A Driver may only add a delivery note: no reading, listing, replacing or deleting.
  -- Release 1 trade-off, recorded in the build notes: a signed upload URL from the gateway is tighter.
  create policy photos_driver_upload on storage.objects for insert to anon
    with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'delivery-notes');
end
$$;
