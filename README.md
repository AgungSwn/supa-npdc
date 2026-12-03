# NPDC – Aplikasi Akuntansi (Supabase)

Aplikasi akuntansi Nusa Penida Dive Center. Data jurnal, laporan, dan pengguna tersimpan di Supabase (project **npdc-pos**).

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Aplikasi |
| `icon.svg`, `icon-192.png`, `icon-512.png` | Ikon aplikasi |
| `apple-touch-icon.png` | Ikon saat dipasang di layar iPhone |
| `favicon.png` | Ikon di tab browser |
| `manifest.webmanifest` | Supaya bisa dipasang di layar HP seperti aplikasi |

## Memasang di GitHub Pages

1. Unggah semua file di folder ini ke repo (Add file → Upload files → Commit changes).
2. Settings → Pages → Branch: **main**, folder **/(root)** → Save.
3. Buka `https://<akun-github>.github.io/<nama-repo>/`.

## Catatan

- Kunci di `index.html` adalah kunci **publik** Supabase. Aman ditaruh di repo publik karena data dilindungi aturan akses per peran (Operator, Pemilik, Admin/FO, Supervisor).
- POS Diving masih memakai aplikasi lama (Apps Script) sampai Fase 6 migrasi.
