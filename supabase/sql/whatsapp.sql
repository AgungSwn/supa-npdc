-- Catat transaksi lewat WhatsApp resmi Meta.
-- Pesan dari nomor yang diizinkan menjadi usulan di Tulis Transaksi (jurnal_usulan) dan tetap
-- diverifikasi Supervisor. Token dan kode rahasia Meta disimpan di Vault, tidak pernah dikirim ke browser.
-- Aman dijalankan ulang.

create table if not exists public.wa_atur (
  satu boolean primary key default true check (satu),
  aktif boolean not null default true,
  phone_id text, waba_id text, nomor text, nama text,
  kata_sandi_webhook text not null default replace(gen_random_uuid()::text, '-', ''),
  tersambung_pada timestamptz, webhook_pada timestamptz
);
insert into public.wa_atur (satu) values (true) on conflict do nothing;

create table if not exists public.wa_nomor (
  nomor text primary key check (nomor ~ '^[1-9][0-9]{7,14}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  opr text not null references public.operator(kode) on update cascade,
  bsuid text,
  dibuat_pada timestamptz not null default now()
);

-- Isi pesan tidak disimpan di sini; kalimat yang dicatat ada di jurnal_usulan.
create table if not exists public.wa_pesan (
  id text primary key,
  nomor text, nama text, hasil text not null, galat text not null default '',
  pada timestamptz not null default now()
);

alter table public.wa_atur enable row level security;
alter table public.wa_nomor enable row level security;
alter table public.wa_pesan enable row level security;
revoke all on public.wa_atur, public.wa_nomor, public.wa_pesan from public, anon, authenticated, service_role;

/* ---------- Bantuan ---------- */
create or replace function public._wa_simpan_rahasia(p_nama text, p_isi text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = p_nama;
  if v_id is null then perform vault.create_secret(p_isi, p_nama, 'WhatsApp NPDC');
  else perform vault.update_secret(v_id, p_isi); end if;
end $$;

create or replace function public._wa_baca_rahasia(p_nama text) returns text
language sql stable security definer set search_path to 'public' as
$$ select decrypted_secret from vault.decrypted_secrets where name = p_nama limit 1 $$;

/* ---------- Dipakai panel Pengaturan (Operator & Pemilik) ---------- */
create or replace function public.wa_status() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare a wa_atur;
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  select * into a from wa_atur where satu;
  return jsonb_build_object(
    'aktif', a.aktif, 'phoneId', coalesce(a.phone_id,''), 'wabaId', coalesce(a.waba_id,''),
    'nomor', coalesce(a.nomor,''), 'nama', coalesce(a.nama,''),
    'token', _wa_baca_rahasia('wa_token') is not null, 'rahasia', _wa_baca_rahasia('wa_app_secret') is not null,
    'pin', coalesce(_wa_baca_rahasia('wa_pin'),''),
    'sandiWebhook', a.kata_sandi_webhook, 'tersambung', a.tersambung_pada is not null, 'webhook', a.webhook_pada is not null,
    'izin', coalesce((select jsonb_agg(jsonb_build_object('nomor', n.nomor, 'nama', coalesce(nullif(p.nama,''), p.email, '?'), 'opr', n.opr) order by n.dibuat_pada)
                      from wa_nomor n left join pos_profil p on p.user_id = n.user_id), '[]'),
    'pengguna', coalesce((select jsonb_agg(jsonb_build_object('id', user_id, 'nama', coalesce(nullif(nama,''), email)) order by nama) from pos_profil where aktif), '[]'),
    'operator', coalesce((select jsonb_agg(jsonb_build_object('kode', kode, 'nama', coalesce(nama,'')) order by kode) from operator where aktif), '[]'),
    'akhir', (select jsonb_build_object('waktu', to_char(pada at time zone 'Asia/Makassar', 'YYYY-MM-DD HH24:MI'), 'nama', nama, 'hasil', hasil, 'galat', galat)
              from wa_pesan order by pada desc limit 1));
end $$;

create or replace function public.wa_simpan(d jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  v_phone text := regexp_replace(coalesce(d->>'phoneId',''), '\s', '', 'g');
  v_waba text := regexp_replace(coalesce(d->>'wabaId',''), '\s', '', 'g');
  v_token text := regexp_replace(coalesce(d->>'token',''), '\s', '', 'g');
  v_rahasia text := lower(regexp_replace(coalesce(d->>'rahasia',''), '\s', '', 'g'));
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  if v_phone !~ '^[0-9]{6,25}$' then raise exception 'Phone number ID berupa angka saja, dan bukan nomor WA-nya.'; end if;
  if v_waba !~ '^[0-9]{6,25}$' then raise exception 'WhatsApp Business Account ID berupa angka saja.'; end if;
  if v_token <> '' and (v_token !~ '^[A-Za-z0-9_-]+$' or length(v_token) < 50) then raise exception 'Access token tidak lengkap. Salin seluruhnya.'; end if;
  if v_rahasia <> '' and v_rahasia !~ '^[0-9a-f]{32}$' then raise exception 'App secret harus 32 huruf dan angka. Tekan Show di Meta, lalu salin.'; end if;
  if v_token = '' and _wa_baca_rahasia('wa_token') is null then raise exception 'Access token belum diisi.'; end if;
  if v_rahasia = '' and _wa_baca_rahasia('wa_app_secret') is null then raise exception 'App secret belum diisi.'; end if;
  if v_token <> '' then perform _wa_simpan_rahasia('wa_token', v_token); end if;
  if v_rahasia <> '' then perform _wa_simpan_rahasia('wa_app_secret', v_rahasia); end if;
  update wa_atur set phone_id = v_phone, waba_id = v_waba, nomor = null, nama = null, tersambung_pada = null where satu;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.wa_nyala(p_aktif boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  update wa_atur set aktif = coalesce(p_aktif, false) where satu;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.wa_nomor_simpan(p_nomor text, p_user uuid, p_opr text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v text := regexp_replace(coalesce(p_nomor,''), '[^0-9]', '', 'g');
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  if v like '0%' then v := '62' || substr(v, 2); elsif v like '8%' then v := '62' || v; end if;
  if v !~ '^[1-9][0-9]{8,14}$' then raise exception 'Nomor WA tidak lengkap. Contoh: 081234567890.'; end if;
  if not exists (select 1 from pos_profil where user_id = p_user and aktif) then raise exception 'Pilih penggunanya dulu.'; end if;
  if not exists (select 1 from operator where kode = p_opr and aktif) then raise exception 'Pilih OPR dulu.'; end if;
  insert into wa_nomor (nomor, user_id, opr) values (v, p_user, p_opr)
  on conflict (nomor) do update set user_id = excluded.user_id, opr = excluded.opr;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.wa_nomor_hapus(p_nomor text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  delete from wa_nomor where nomor = p_nomor;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.wa_putus() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _wajib_peran(array['Operator','Pemilik']);
  delete from vault.secrets where name in ('wa_token', 'wa_app_secret');   -- PIN disimpan: masih diperlukan untuk mengurus nomornya di Meta
  update wa_atur set phone_id = null, waba_id = null, nomor = null, nama = null, tersambung_pada = null, webhook_pada = null where satu;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- Khusus Edge Function wa-masuk (service_role) ---------- */
create or replace function public.wa_dalam_rahasia() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('aktif', aktif, 'phoneId', phone_id, 'wabaId', waba_id, 'sandiWebhook', kata_sandi_webhook,
    'token', _wa_baca_rahasia('wa_token'), 'rahasia', _wa_baca_rahasia('wa_app_secret'), 'pin', _wa_baca_rahasia('wa_pin'))
  from wa_atur where satu
$$;

create or replace function public.wa_dalam_tandai(d jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if d ? 'webhook' then update wa_atur set webhook_pada = now() where satu; end if;
  if d ? 'pin' then perform _wa_simpan_rahasia('wa_pin', d->>'pin'); end if;
  if d ? 'nomor' then update wa_atur set nomor = d->>'nomor', nama = d->>'nama', tersambung_pada = now() where satu; end if;
  if d ? 'galat' then update wa_pesan set galat = left(d->>'galat', 300) where id = d->>'id'; end if;
end $$;

-- null = pengirim tidak diizinkan. BSUID disimpan karena Meta bisa tidak mengirim nomor untuk pengguna yang memakai username.
create or replace function public.wa_dalam_pengirim(p_nomor text, p_bsuid text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n wa_nomor; p pos_profil;
begin
  if not (select aktif from wa_atur where satu) then return null; end if;
  select * into n from wa_nomor where nomor = p_nomor or (p_nomor is null and bsuid = p_bsuid) limit 1;
  if not found then return null; end if;
  select * into p from pos_profil where user_id = n.user_id and aktif;
  if not found then return null; end if;
  if p_nomor is not null and p_bsuid is not null and n.bsuid is distinct from p_bsuid then
    update wa_nomor set bsuid = p_bsuid where nomor = n.nomor;
  end if;
  return jsonb_build_object('nomor', n.nomor,
    'terkunci', p.peran in ('Admin','Supervisor') and coalesce((select nilai from sistem_pengaturan where kunci = 'kunci_input'), '') = 'ya',
    'verifikator', coalesce((select string_agg(coalesce(nullif(nama,''), email), ', ' order by nama) from pos_profil where aktif and peran = 'Supervisor'), 'Supervisor'));
end $$;

-- Bahan tebakan akun, sama dengan prediksi_input di aplikasi
create or replace function public.wa_dalam_bahan() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with e as (
    select j.id, j.nomor, j.tanggal, j.keterangan, count(*) filter (where b.debit>0) nd, count(*) filter (where b.kredit>0) nk,
           max(b.akun_kode) filter (where b.debit>0) ad, max(b.akun_kode) filter (where b.kredit>0) ak
    from jurnal j join jurnal_baris b on b.jurnal_id = j.id where j.status = 'Posted' group by j.id),
  pakai as (select * from e where nd = 1 and nk = 1 and keterangan <> '' order by tanggal desc, nomor desc limit 3000)
  select jsonb_build_object(
    'hist', coalesce((select jsonb_agg(jsonb_build_array(keterangan, ad, ak) order by tanggal, nomor) from pakai), '[]'),
    'akun', (select jsonb_agg(jsonb_build_object('Kode_Akun', kode, 'Nama_Akun', nama, 'Kategori', kategori, 'Subkategori', coalesce(subkategori,'')) order by kode) from akun where aktif))
$$;

-- Satu pesan = satu transaksi database. Pesan yang dikirim ulang oleh Meta (id sama) tidak dicatat dua kali.
create or replace function public.wa_dalam_catat(p_id text, p_nomor text, p_hasil text, p_items jsonb default '[]') returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare n wa_nomor; p pos_profil; x jsonb; v jsonb; r jsonb := '[]'; v_sama text;
begin
  select * into strict n from wa_nomor where nomor = p_nomor;
  select * into strict p from pos_profil where user_id = n.user_id;
  insert into wa_pesan (id, nomor, nama, hasil) values (p_id, p_nomor, coalesce(nullif(p.nama,''), p.email), p_hasil) on conflict do nothing;
  if not found then return jsonb_build_object('ulang', true); end if;
  for x in select * from jsonb_array_elements(p_items) loop
    v := _cek_isian_jurnal(x || jsonb_build_object('opr', n.opr));
    v_sama := null;
    select coalesce(t.nomor, '') into v_sama from (
      select null::text nomor, u.tanggal, u.nominal, u.keterangan from jurnal_usulan u where u.status = 'Menunggu'
      union all
      select j.nomor, j.tanggal, (select sum(debit) from jurnal_baris b where b.jurnal_id = j.id), j.keterangan
      from jurnal j where j.status = 'Posted' and j.tanggal = (v->>'tanggal')::date) t
    where t.tanggal = (v->>'tanggal')::date and t.nominal = (v->>'nominal')::numeric
      and trim(upper(regexp_replace(t.keterangan, '[^A-Za-z0-9]+', ' ', 'g'))) = trim(upper(regexp_replace(v->>'ket', '[^A-Za-z0-9]+', ' ', 'g'))) limit 1;
    if v_sama is null then
      insert into jurnal_usulan (dibuat_oleh, dibuat_oleh_email, dibuat_nama, peran_input, kalimat, tanggal, opr, keterangan, akun_debit, akun_kredit, nominal)
      values (n.user_id, lower(coalesce(p.email,'')), coalesce(nullif(p.nama,''), p.email, '') || ' (lewat WA)',
              case when p.peran = 'Supervisor' then 'Admin' else p.peran end, left(coalesce(x->>'kalimat',''), 300),
              (v->>'tanggal')::date, v->>'opr', v->>'ket', v->>'ad', v->>'ak', (v->>'nominal')::numeric);
    end if;
    r := r || jsonb_build_array(jsonb_build_object('sama', v_sama));
  end loop;
  return jsonb_build_object('items', r);
end $$;

/* ---------- Izin ---------- */
revoke all on function public._wa_simpan_rahasia(text,text), public._wa_baca_rahasia(text),
  public.wa_status(), public.wa_simpan(jsonb), public.wa_nyala(boolean), public.wa_nomor_simpan(text,uuid,text), public.wa_nomor_hapus(text), public.wa_putus(),
  public.wa_dalam_rahasia(), public.wa_dalam_tandai(jsonb), public.wa_dalam_pengirim(text,text), public.wa_dalam_bahan(), public.wa_dalam_catat(text,text,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.wa_status(), public.wa_simpan(jsonb), public.wa_nyala(boolean),
  public.wa_nomor_simpan(text,uuid,text), public.wa_nomor_hapus(text), public.wa_putus() to authenticated;
grant execute on function public.wa_dalam_rahasia(), public.wa_dalam_tandai(jsonb), public.wa_dalam_pengirim(text,text),
  public.wa_dalam_bahan(), public.wa_dalam_catat(text,text,text,jsonb) to service_role;
