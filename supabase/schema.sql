-- =====================================================================================
--  EUROHINCA MAROC – VLR HSE  |  Base de données cloud (Supabase)
--  À exécuter UNE SEULE FOIS : Supabase > SQL Editor > New query > coller > Run.
--  Avant de lancer : remplacez  votre.adresse@exemple.com  (tout en bas) par VOTRE e-mail administrateur.
--
--  Principe de sécurité
--   • Les visiteurs (QR code) n'ont AUCUN droit de lecture. Ils peuvent seulement :
--       1) déposer des photos JPEG dans un chemin qui contient le code secret du projet ;
--       2) appeler la fonction soumettre_vlr() qui vérifie ce code avant d'enregistrer la fiche.
--   • Seul l'administrateur (e-mail listé dans la table admins, connecté) lit, modifie et supprime.
-- =====================================================================================

-- ---------- Tables ----------
create table if not exists public.admins (
  email text primary key
);

create table if not exists public.projets (
  id        uuid primary key default gen_random_uuid(),
  slug      text not null unique check (slug ~ '^[A-Za-z0-9_-]{1,40}$'),
  nom       text not null check (char_length(nom) between 1 and 120),
  code      text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) check (code ~ '^[0-9a-f]{12}$'),
  actif     boolean not null default true,
  cree_le   timestamptz not null default now()
);

create table if not exists public.fiches (
  id        uuid primary key,
  projet_id uuid not null references public.projets(id) on delete restrict,
  langue    text not null default 'fr' check (langue in ('fr','en','es')),
  cree_le   timestamptz not null,                       -- heure du téléphone
  recu_le   timestamptz not null default now(),         -- heure serveur (fait foi pour la synchronisation)
  visiteur  text not null default '',
  reponses  jsonb not null,
  photos    jsonb not null default '[]'::jsonb,         -- [{sec, nom, path}]
  masquee   boolean not null default false              -- fiche écartée par l'administrateur (ex. faux nom)
);
create index if not exists fiches_recu_idx   on public.fiches (recu_le);
create index if not exists fiches_projet_idx on public.fiches (projet_id);

create table if not exists public.actions (
  id          text primary key,                         -- « <id fiche>:<numéro de l'écart> » : jamais de doublon
  fiche_id    uuid not null references public.fiches(id) on delete cascade,
  projet_id   uuid not null references public.projets(id) on delete restrict,
  nature      text not null default '',
  niveau      text not null default '',
  description text not null default '',
  mesure      text not null default '',
  responsable text not null default '',
  delai       date,
  statut      text not null default 'ouverte' check (statut in ('ouverte','en_cours','cloturee')),
  cloture_le  date,
  commentaire text not null default '',
  maj_le      timestamptz not null default now()
);
create index if not exists actions_fiche_idx on public.actions (fiche_id);

-- ---------- Droits : tout est fermé par défaut ----------
alter table public.admins  enable row level security;
alter table public.projets enable row level security;
alter table public.fiches  enable row level security;
alter table public.actions enable row level security;

revoke all on public.admins, public.projets, public.fiches, public.actions from anon, authenticated;
grant select, insert, update, delete on public.projets, public.fiches, public.actions to authenticated;

-- ---------- Fonctions ----------
create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.est_admin() from public;
grant execute on function public.est_admin() to authenticated;

create or replace function public.code_valide(p_slug text, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.projets p where p.slug = p_slug and p.code = p_code and p.actif);
$$;
revoke all on function public.code_valide(text, text) from public;
grant execute on function public.code_valide(text, text) to anon, authenticated;

-- Nom du projet pour la page mobile (ne répond que si le code du QR est correct)
create or replace function public.info_projet(p_slug text, p_code text) returns text
language sql stable security definer set search_path = public as $$
  select p.nom from public.projets p where p.slug = p_slug and p.code = p_code and p.actif;
$$;
revoke all on function public.info_projet(text, text) from public;
grant execute on function public.info_projet(text, text) to anon, authenticated;

-- Dépôt d'une fiche par un visiteur : vérifie le code secret, la taille, le débit, puis enregistre.
-- Envoi répété d'une même fiche = ignoré (le téléphone peut réessayer sans créer de doublon).
create or replace function public.soumettre_vlr(p_id uuid, p_slug text, p_code text, p_fiche jsonb)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_projet uuid;
  v_photos jsonb := '[]'::jsonb;
  v_ph jsonb;
  v_rep jsonb;
  v_prefix text;
  v_cree timestamptz;
  v_n int := 0;
begin
  select id into v_projet from public.projets where slug = p_slug and code = p_code and actif;
  if v_projet is null then return 'code'; end if;

  if p_fiche is null or jsonb_typeof(p_fiche) <> 'object' or octet_length(p_fiche::text) > 400000 then return 'format'; end if;
  v_rep := p_fiche -> 'reponses';
  if v_rep is null or jsonb_typeof(v_rep) <> 'object' then return 'format'; end if;

  if exists (select 1 from public.fiches where id = p_id) then return 'ok'; end if;   -- déjà reçue

  -- Limite de débit : 60 fiches par minute et par projet (anti-abus)
  if (select count(*) from public.fiches where projet_id = v_projet and recu_le > now() - interval '1 minute') >= 60 then
    return 'limite';
  end if;

  -- Photos : uniquement des chemins du bon projet, du bon code et de la bonne fiche
  v_prefix := p_slug || '/' || p_code || '/' || p_id::text || '/';
  if jsonb_typeof(coalesce(p_fiche -> 'photos', '[]'::jsonb)) = 'array' then
    for v_ph in select * from jsonb_array_elements(coalesce(p_fiche -> 'photos', '[]'::jsonb)) loop
      exit when v_n >= 20;
      if jsonb_typeof(v_ph) = 'object'
         and left(coalesce(v_ph ->> 'path', ''), length(v_prefix)) = v_prefix
         and (v_ph ->> 'path') ~ '^[A-Za-z0-9_-]{1,40}/[0-9a-f]{12}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,40}\.jpg$' then
        v_photos := v_photos || jsonb_build_array(jsonb_build_object(
          'sec',  left(coalesce(v_ph ->> 'sec', ''), 20),
          'nom',  left(coalesce(v_ph ->> 'nom', ''), 80),
          'path', v_ph ->> 'path'));
        v_n := v_n + 1;
      end if;
    end loop;
  end if;

  begin
    v_cree := (p_fiche ->> 'creeLe')::timestamptz;
  exception when others then
    v_cree := now();
  end;
  if v_cree is null or v_cree > now() + interval '1 day' or v_cree < now() - interval '60 days' then v_cree := now(); end if;

  insert into public.fiches (id, projet_id, langue, cree_le, visiteur, reponses, photos)
  values (
    p_id, v_projet,
    case when p_fiche ->> 'langue' in ('fr','en','es') then p_fiche ->> 'langue' else 'fr' end,
    v_cree,
    left(coalesce(v_rep ->> 'visiteur', ''), 120),
    v_rep, v_photos)
  on conflict (id) do nothing;
  return 'ok';
end;
$$;
revoke all on function public.soumettre_vlr(uuid, text, text, jsonb) from public;
grant execute on function public.soumettre_vlr(uuid, text, text, jsonb) to anon, authenticated;

-- ---------- Règles d'accès administrateur ----------
drop policy if exists admin_projets on public.projets;
drop policy if exists admin_fiches  on public.fiches;
drop policy if exists admin_actions on public.actions;
create policy admin_projets on public.projets for all to authenticated using (public.est_admin()) with check (public.est_admin());
create policy admin_fiches  on public.fiches  for all to authenticated using (public.est_admin()) with check (public.est_admin());
create policy admin_actions on public.actions for all to authenticated using (public.est_admin()) with check (public.est_admin());

-- ---------- Photos : bucket privé ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

create or replace function public.chemin_photo_ok(p_nom text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_nom ~ '^[A-Za-z0-9_-]{1,40}/[0-9a-f]{12}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,40}\.jpg$'
     and public.code_valide(split_part(p_nom, '/', 1), split_part(p_nom, '/', 2));
$$;
revoke all on function public.chemin_photo_ok(text) from public;
grant execute on function public.chemin_photo_ok(text) to anon, authenticated;

drop policy if exists vlr_photos_depot   on storage.objects;
drop policy if exists vlr_photos_admin   on storage.objects;
create policy vlr_photos_depot on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos' and public.chemin_photo_ok(name));
create policy vlr_photos_admin on storage.objects for all to authenticated
  using (bucket_id = 'photos' and public.est_admin()) with check (bucket_id = 'photos' and public.est_admin());

-- ---------- Temps réel : l'application Windows est prévenue à chaque nouvelle fiche ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fiches') then
    alter publication supabase_realtime add table public.fiches;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'actions') then
    alter publication supabase_realtime add table public.actions;
  end if;
end $$;

-- ---------- Données de départ ----------
insert into public.projets (slug, nom) values
  ('new-sea-water-intake',   'Projet NEW SEA WATER INTAKE'),
  ('dessalement-casablanca', 'Projet DESSALEMENT CASABLANCA')
on conflict (slug) do nothing;

-- >>> REMPLACEZ l'adresse ci-dessous par VOTRE e-mail (celui du compte administrateur créé dans Authentication > Users)
insert into public.admins (email) values ('votre.adresse@exemple.com') on conflict do nothing;
