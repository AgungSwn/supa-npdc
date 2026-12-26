/* node --test uji/uji-wa.mjs  (tanpa internet dan tanpa database, semua data karangan) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import { ambil, tujuan } from './salin-pembaca.mjs';
import { bacaPesan, tangani } from '../supabase/functions/wa-masuk/proses.js';

test('pembaca kalimat sama dengan yang di index.html', () => assert.equal(fs.readFileSync(tujuan, 'utf8'), ambil()));

const kal = t => { const b = bacaPesan(t); return b.jenis === 'catat' ? b.kalimat : b.jenis; };
test('memilah isi pesan', () => {
  for (const [t, h] of [
    ['tolong catat bayar sewa 2 juta', ['bayar sewa 2 juta']],
    ['Mas Agung, tolong catat ya: bayar sewa 2 juta, makasih mas', ['bayar sewa 2 juta']],
    ['NPDC catat beli solar 200rb', ['beli solar 200rb']],
    ['catat untuk NPDC beli solar 200rb terima kasih', ['beli solar 200rb']],
    ['bayar listrik 350.000 tolong dicatat ya', ['bayar listrik 350.000']],
    ['Catat:\n- bayar sewa 2 juta\n- beli solar 200rb', ['bayar sewa 2 juta', 'beli solar 200rb']],
    ['catat beli sabun\nkas kecil\n20.000', ['beli sabun kas kecil 20.000']],
    ['catat kirim dana ke Sumbawa 5 juta', ['kirim dana ke Sumbawa 5 juta']],
    ['Sumbawa catat bayar sewa 2 juta', 'sumbawa'], ['tolong catat Sumbawa bayar sewa 2 juta', 'sumbawa'],
    ['besok jadi ke lokasi?', 'abaikan'], ['ok', 'abaikan'], ['bayar sewa 2 juta', 'tanpaCatat'], ['tolong dicatat ya', 'tanpaNominal'],
  ]) assert.deepEqual(kal(t), h, t);
});

const RAHASIA = 'a'.repeat(32);
function alat(ubah = {}) {
  const log = { catat: [], kirim: [], tandai: [] }, lihat = new Set();
  const d = {
    log, bolehAtur: async () => false,
    rpc: async (n, p) => {
      if (n === 'wa_dalam_rahasia') return { aktif: true, phoneId: '111', wabaId: '222', token: 'T', rahasia: RAHASIA, sandiWebhook: 'sandi', ...ubah };
      if (n === 'wa_dalam_pengirim') return p.p_nomor === '6281000000001' ? { nomor: p.p_nomor, terkunci: false, verifikator: 'Supervisor' } : null;
      if (n === 'wa_dalam_bahan') return { hist: Array(5).fill(['SEWA PERAHU', '617', '119']), akun: [['617','BEBAN SEWA','Beban',''],['119','KAS BANK JAGO','Aset','Kas & Bank'],['112','KAS KECIL','Aset','Kas & Bank']].map(a => ({ Kode_Akun: a[0], Nama_Akun: a[1], Kategori: a[2], Subkategori: a[3] })) };
      if (n === 'wa_dalam_catat') { if (lihat.has(p.p_id)) return { ulang: true }; lihat.add(p.p_id); log.catat.push(p); return { items: p.p_items.map(() => ({ sama: null })) }; }
      if (n === 'wa_dalam_tandai') { log.tandai.push(p.d); return null; }
    },
    fetch: async (u, o) => { log.kirim.push(JSON.parse(o.body)); return new Response('{}'); },
  };
  return d;
}
function pesan(isi, { dari = '6281000000001', id = 'w1', phone = '111', rahasia = RAHASIA } = {}) {
  const b = JSON.stringify({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: phone }, messages: [{ from: dari, id, timestamp: '1798309800', type: 'text', text: { body: isi } }] } }] }] });
  return new Request('https://x/wa-masuk', { method: 'POST', body: b, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', rahasia).update(b).digest('hex') } });
}

test('pesan yang diizinkan menjadi draf dan dibalas', async () => {
  const d = alat(); assert.equal((await tangani(pesan('tolong catat bayar sewa 2 juta'), d)).status, 200);
  const [i] = d.log.catat[0].p_items;
  /* 1798309800 = 26 Des 2026 18:30 UTC, sudah tanggal 27 di WITA */
  assert.deepEqual(i, { kalimat: 'bayar sewa 2 juta', tanggal: '2026-12-27', keterangan: 'BAYAR SEWA', akunDebit: '617', akunKredit: '119', nominal: '2000000' });
  assert.equal(d.log.kirim[0].to, '6281000000001'); assert.match(d.log.kirim[0].text.body, /BAYAR SEWA\nRp2\.000\.000, 27 Des 2026/);
});
test('kiriman ulang dari Meta tidak dicatat dua kali', async () => {
  const d = alat(); await tangani(pesan('catat bayar sewa 2 juta'), d); await tangani(pesan('catat bayar sewa 2 juta'), d);
  assert.equal(d.log.catat.length, 1); assert.equal(d.log.kirim.length, 1);
});
test('nomor lain, obrolan biasa, nomor bisnis lain, dan saat dimatikan: diam', async () => {
  for (const [d, p] of [[alat(), pesan('catat bayar sewa 2 juta', { dari: '6281999999999' })], [alat(), pesan('besok jadi ke lokasi?')],
    [alat(), pesan('catat bayar sewa 2 juta', { phone: '999' })], [alat({ aktif: false }), pesan('catat bayar sewa 2 juta')]]) {
    assert.equal((await tangani(p, d)).status, 200); assert.deepEqual([d.log.catat, d.log.kirim], [[], []]);
  }
});
test('tanda tangan palsu ditolak', async () => {
  const d = alat(); assert.equal((await tangani(pesan('catat bayar sewa 2 juta', { rahasia: 'b'.repeat(32) }), d)).status, 401);
  assert.equal((await tangani(pesan('catat x 2 juta'), alat({ rahasia: null }))).status, 401); assert.equal(d.log.catat.length, 0);
});
test('dua nominal dalam satu kalimat ditanyakan, tidak ditebak', async () => {
  const d = alat(); await tangani(pesan('catat bayar sewa 2 juta dan solar 200rb'), d);
  assert.equal(d.log.catat[0].p_items.length, 0); assert.match(d.log.kirim[0].text.body, /lebih dari satu angka/);
});
test('verifikasi webhook Meta', async () => {
  const u = s => new Request('https://x/wa-masuk?hub.mode=subscribe&hub.challenge=123&hub.verify_token=' + s);
  assert.equal(await (await tangani(u('sandi'), alat())).text(), '123'); assert.equal((await tangani(u('salah'), alat())).status, 403);
});
test('tombol Sambungkan menolak yang bukan Operator/Pemilik', async () =>
  assert.equal((await tangani(new Request('https://x/wa-masuk?aksi=sambung', { method: 'POST' }), alat())).status, 403));
