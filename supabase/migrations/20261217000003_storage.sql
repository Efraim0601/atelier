-- Buckets Storage : photos et notes vocales privées (chemin = <atelier_id>/...), logos publics.
insert into storage.buckets (id, name, public) values
  ('photos', 'photos', false),
  ('notes-vocales', 'notes-vocales', false),
  ('logos', 'logos', true)
on conflict (id) do nothing;

create policy medias_atelier_lecture on storage.objects for select to authenticated
  using (bucket_id in ('photos','notes-vocales') and (storage.foldername(name))[1] = public.current_atelier_id()::text);
create policy medias_atelier_ecriture on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','notes-vocales','logos') and (storage.foldername(name))[1] = public.current_atelier_id()::text);
create policy medias_atelier_maj on storage.objects for update to authenticated
  using (bucket_id in ('photos','notes-vocales','logos') and (storage.foldername(name))[1] = public.current_atelier_id()::text);
create policy logos_publics on storage.objects for select to anon, authenticated
  using (bucket_id = 'logos');
