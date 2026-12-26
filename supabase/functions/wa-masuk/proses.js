/* Pesan WhatsApp -> usulan jurnal. Semua sambungan luar lewat `d` supaya bisa diuji tanpa Meta. */
import { BacaKalimat } from './baca-kalimat.js';

const GRAPH = 'https://graph.facebook.com/v26.0/';
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const rp = n => 'Rp' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');
const tgl = s => { const [y, m, h] = s.split('-').map(Number); return h + ' ' + BULAN[m - 1] + ' ' + y; };
const KOSONG = BacaKalimat.siapkan([], []);
const CONTOH = 'Contoh: catat bayar sewa 2 juta dari Bank Jago';

/* ---------- Membaca isi pesan ---------- */
const CATAT = /(?<![a-z])(?:tercatat|dicatat|catatkan|catatin|catetin|catat|catet)(?![a-z])/i;
const SAPAAN = /^(?:tolong|tlg|tolongin|mohon|minta|bantu|pak|mas|bang|mbak|mba|bu|agung|gung|min|admin|halo|hallo|hai|hi|ya|untuk|utk|di|npdc)(?![a-z0-9])[\s,.:!-]*/i;
const AWAL = /^(?:ya|dong|(?:(?:untuk|utk|di|ke)\s+)?npdc)(?![a-z0-9])[\s,.:!-]*/i;
const AKHIR = /[\s,.!-]*(?<![a-z])(?:ya+|dong|makasih|makasi|terima\s*kasih|trims|thanks|thank you|thx|tks|suwun|pak|mas|gung|tolong|mohon)[\s,.!]*$/i;
const buang = (s, re) => { let a; do { a = s; s = s.replace(re, ''); } while (s !== a && s); return s.trim(); };
const tepi = s => s.replace(/^[\s,.:;!*•-]+/, '').replace(/[^\p{L}\p{N}.)\]%]+$/u, '');
const angka = s => { const h = BacaKalimat.baca(s, KOSONG, '2026-01-01'); return h.nominal > 0 || h.pilihanNominal.length > 0; };

function isiPerintah(s) {
  s = tepi(s);
  const m = CATAT.exec(s);
  if (!m) return tepi(buang(s, AKHIR));
  const sblm = s.slice(0, m.index), ssdh = s.slice(m.index + m[0].length);
  const inti = angka(ssdh) || !angka(sblm) ? buang(tepi(ssdh), AWAL) : buang(tepi(sblm), SAPAAN);
  return tepi(buang(tepi(inti), AKHIR));
}

/* Hasil: {jenis:'abaikan'|'tanpaCatat'|'sumbawa'|'tanpaNominal'|'catat', kalimat:[]} */
export function bacaPesan(teks) {
  const baris = String(teks || '').split(/\n+/).map(s => s.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, '').trim()).filter(Boolean);
  const semua = baris.join(' ');
  if (!CATAT.test(semua)) return { jenis: angka(semua) ? 'tanpaCatat' : 'abaikan', kalimat: [] };
  /* Nama usaha hanya dihitung bila ditulis di depan. "catat kirim dana ke Sumbawa 5 juta" tetap milik NPDC. */
  const depan = buang(semua, SAPAAN), ssdh = tepi(semua.slice(CATAT.exec(semua).index).replace(CATAT, ''));
  const usaha = /^(?:(?:untuk|utk|di|ke)\s+)?(?:sumbawa|sdc)(?![a-z0-9])/i;
  if (usaha.test(depan) || usaha.test(ssdh)) return { jenis: 'sumbawa', kalimat: [] };
  if (!angka(semua)) return { jenis: 'tanpaNominal', kalimat: [] };
  const isi = baris.filter(angka);
  return { jenis: 'catat', kalimat: (isi.length > 1 ? isi : [semua]).map(isiPerintah).filter(Boolean).slice(0, 10) };
}

/* ---------- Satu pesan ---------- */
async function kirim(d, r, ke, idAsal, teks) {
  const tujuan = ke.nomor ? { to: ke.nomor } : { recipient: ke.bsuid };
  const j = await d.fetch(GRAPH + r.phoneId + '/messages', {
    method: 'POST', headers: { Authorization: 'Bearer ' + r.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', ...tujuan, context: { message_id: idAsal }, type: 'text', text: { body: teks } })
  });
  if (!j.ok) throw new Error('Meta ' + j.status + ': ' + (await galatMeta(j)));
}
async function galatMeta(j) {
  const t = await j.text();
  try { const e = JSON.parse(t).error; return e.error_user_msg || e.message || t; } catch { return t.slice(0, 200); }
}

async function satuPesan(d, r, m) {
  const ke = { nomor: m.from || null, bsuid: m.from_user_id || null };
  if (!ke.nomor && !ke.bsuid) return;
  const p = await d.rpc('wa_dalam_pengirim', { p_nomor: ke.nomor, p_bsuid: ke.bsuid });
  if (!p) return;                                                     /* bukan nomor yang diizinkan, atau dimatikan */

  let hasil = 'petunjuk', balas = '', items = [], H = [];
  if (m.type !== 'text') {
    if (!['audio', 'image', 'document', 'video'].includes(m.type)) return;
    balas = 'Belum dicatat. Saya hanya bisa membaca pesan tulisan.\n' + CONTOH;
  } else {
    const b = bacaPesan(m.text && m.text.body);
    if (b.jenis === 'abaikan') return;
    if (b.jenis === 'tanpaCatat') balas = 'Belum dicatat. Kalau ini transaksi, tulis kata "catat" di depannya.\n' + CONTOH;
    else if (b.jenis === 'sumbawa') balas = 'Belum dicatat. Nomor ini baru tersambung ke NPDC, belum ke Sumbawa DC.';
    else if (b.jenis === 'tanpaNominal') balas = 'Belum dicatat, nominalnya belum ada.\n' + CONTOH;
    else if (p.terkunci) balas = 'Belum dicatat. Masa uji paralel: transaksi FO masih dicatat di Google Sheet.';
    else {
      const bahan = await d.rpc('wa_dalam_bahan', {}), R = BacaKalimat.siapkan(bahan.hist, bahan.akun);
      const nama = k => { const a = bahan.akun.find(x => x.Kode_Akun === k); return a ? a.Nama_Akun : k; };
      const hariIni = new Date(Number(m.timestamp) * 1000 + 8 * 3600e3).toISOString().slice(0, 10);   /* WITA, saat pesan dikirim */
      const gagal = [];
      b.kalimat.forEach(k => {
        const h = BacaKalimat.baca(k, R, hariIni);
        if (!h.nominal) gagal.push('"' + k + '": ada lebih dari satu angka, tulis satu nominal saja.');
        else if (!h.keterangan) gagal.push('"' + k + '": keterangannya belum ada.');
        else if (!h.debit || !h.kredit || h.debit.kode === h.kredit.kode) gagal.push('"' + k + '": akunnya belum ketemu. Sebutkan kas atau banknya.');
        else {
          H.push({ h, nama });
          items.push({ kalimat: k, tanggal: h.tanggal, keterangan: h.keterangan, akunDebit: h.debit.kode, akunKredit: h.kredit.kode, nominal: String(h.nominal) });
        }
      });
      balas = gagal.length ? 'Belum dicatat:\n' + gagal.join('\n') : '';
      if (items.length) hasil = 'draf';
    }
  }

  let c;
  try { c = await d.rpc('wa_dalam_catat', { p_id: m.id, p_nomor: p.nomor, p_hasil: hasil, p_items: items }); }
  catch (e) {
    if (e.code !== 'P0001') throw e;                                   /* gangguan sementara: Meta akan mengirim ulang */
    H = []; balas = 'Belum dicatat. ' + e.message;
    c = await d.rpc('wa_dalam_catat', { p_id: m.id, p_nomor: p.nomor, p_hasil: 'petunjuk', p_items: [] });
  }
  if (c.ulang) return;

  const baru = [], sama = [];
  H.forEach(({ h, nama }, i) => {
    const s = c.items[i].sama, kepala = h.keterangan + '\n' + rp(h.nominal) + ', ' + tgl(h.tanggal);
    if (s !== null) sama.push(kepala + '\n' + (s ? 'sudah ada di jurnal ' + s : 'sudah menunggu verifikasi'));
    else baru.push(kepala + '\nDebit: ' + nama(h.debit.kode) + (h.debit.yakin ? '' : ' (perkiraan)') + '\nKredit: ' + nama(h.kredit.kode) + (h.kredit.yakin ? '' : ' (perkiraan)'));
  });
  const bagian = [];
  if (baru.length) bagian.push('Dicatat sebagai draf NPDC:\n\n' + baru.join('\n\n') + '\n\nMenunggu verifikasi ' + p.verifikator + '.');
  if (sama.length) bagian.push('Tidak dicatat lagi karena sama persis:\n\n' + sama.join('\n\n') + '\n\nKalau memang transaksi lain, tambahkan pembeda di keterangannya.');
  if (balas) bagian.push(balas);
  try { await kirim(d, r, ke, m.id, bagian.join('\n\n')); }
  catch (e) { await d.rpc('wa_dalam_tandai', { d: { id: m.id, galat: 'Balasan gagal. ' + e.message } }); }
}

/* ---------- Tanda tangan Meta ---------- */
async function tandaSah(mentah, tanda, rahasia) {
  if (!rahasia || !/^sha256=[0-9a-f]{64}$/.test(tanda || '')) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(rahasia), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', k, Uint8Array.from(tanda.slice(7).match(/../g), x => parseInt(x, 16)), mentah);
}

/* ---------- Tombol Sambungkan di aplikasi ---------- */
async function sambungkan(d) {
  const r = await d.rpc('wa_dalam_rahasia', {});
  if (!r.token || !r.phoneId || !r.wabaId) throw new Error('Isi data dari Meta dulu.');
  const meta = async (jalan, isi) => {
    const j = await d.fetch(GRAPH + jalan, { method: isi ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + r.token, 'Content-Type': 'application/json' }, body: isi && JSON.stringify(isi) });
    if (!j.ok) throw new Error('Ditolak Meta: ' + (await galatMeta(j)));
    return j.json();
  };
  const n = await meta(r.phoneId + '?fields=display_phone_number,verified_name,status');
  if (n.status !== 'CONNECTED') {
    const pin = r.pin || String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
    await meta(r.phoneId + '/register', { messaging_product: 'whatsapp', pin });
    await d.rpc('wa_dalam_tandai', { d: { pin } });
  }
  await meta(r.wabaId + '/subscribed_apps', {});
  await d.rpc('wa_dalam_tandai', { d: { nomor: n.display_phone_number || '', nama: n.verified_name || '' } });
}

/* ---------- Pintu masuk ---------- */
export async function tangani(req, d) {
  const url = new URL(req.url);
  if (url.searchParams.get('aksi') === 'sambung') {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': req.headers.get('access-control-request-headers') || 'authorization, apikey, content-type, x-client-info, x-perangkat' };
    const jawab = o => new Response(JSON.stringify(o), { headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return new Response('', { status: 405, headers: cors });
    if (!(await d.bolehAtur(req))) return new Response('', { status: 403, headers: cors });
    try { await sambungkan(d); return jawab({ ok: true }); } catch (e) { return jawab({ ok: false, pesan: e.message }); }
  }
  if (req.method === 'GET') {
    const r = await d.rpc('wa_dalam_rahasia', {}), q = url.searchParams;
    if (q.get('hub.mode') !== 'subscribe' || q.get('hub.verify_token') !== r.sandiWebhook) return new Response('', { status: 403 });
    await d.rpc('wa_dalam_tandai', { d: { webhook: true } });
    return new Response(q.get('hub.challenge') || '', { headers: { 'Content-Type': 'text/plain' } });
  }
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const mentah = new Uint8Array(await req.arrayBuffer()), r = await d.rpc('wa_dalam_rahasia', {});
  if (!(await tandaSah(mentah, req.headers.get('x-hub-signature-256'), r.rahasia))) return new Response('', { status: 401 });
  if (!r.aktif || !r.token) return new Response('ok');
  const isi = JSON.parse(new TextDecoder().decode(mentah));
  for (const e of isi.entry || []) for (const c of e.changes || []) {
    const v = c.value || {};
    if (c.field !== 'messages' || !v.metadata || v.metadata.phone_number_id !== r.phoneId) continue;
    for (const m of v.messages || []) if (!m.group_id) await satuPesan(d, r, m);
  }
  return new Response('ok');
}
