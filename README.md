# NPDC – Aplikasi Akuntansi (Supabase)

Aplikasi akuntansi Nusa Penida Dive Center. Data jurnal, laporan, dan pengguna tersimpan di Supabase (project **npdc-pos**).

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Aplikasi (akuntansi + POS Diving) |
| `tamu.html` | Form persetujuan & data peserta untuk tamu (link/QR `?f=`) |
| `booking.html` | Form booking + unggah bukti DP untuk tamu (link `?b=`) |
| `icon.svg`, `icon-192.png`, `icon-512.png` | Ikon aplikasi |
| `apple-touch-icon.png` | Ikon saat dipasang di layar iPhone |
| `favicon.png` | Ikon di tab browser |
| `manifest.webmanifest` | Supaya bisa dipasang di layar HP seperti aplikasi |
| `supabase/sql/whatsapp.sql` | Tabel dan fungsi database untuk catat transaksi lewat WhatsApp |
| `supabase/functions/wa-masuk/` | Penerima pesan WhatsApp (Supabase Edge Function, `verify_jwt = false`) |
| `uji/` | Uji pencatatan WA: `node --test uji/uji-wa.mjs`. Setelah mengubah `BacaKalimat` di `index.html`, jalankan `node uji/salin-pembaca.mjs` lalu pasang ulang `wa-masuk` |

## Memasang di GitHub Pages

1. Unggah semua file di folder ini ke repo (Add file → Upload files → Commit changes).
2. Settings → Pages → Branch: **main**, folder **/(root)** → Save.
3. Buka `https://<akun-github>.github.io/<nama-repo>/`.

## Catatan

- Kunci di `index.html` adalah kunci **publik** Supabase. Aman ditaruh di repo publik karena data dilindungi aturan akses per peran (Operator, Pemilik, Admin/FO, Supervisor).
- Bukti DP dari tamu disimpan di Supabase Storage (bucket `bukti-dp`, privat).
- Link tamu dibentuk dari POS > Pengaturan > "Alamat halaman link" (sekarang `https://agungswn.github.io/supa-npdc/`).
