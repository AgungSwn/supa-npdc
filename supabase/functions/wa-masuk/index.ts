// Penerima WhatsApp NPDC. Dipasang dengan verify_jwt = false karena Meta tidak membawa JWT:
// pesan dari Meta diperiksa lewat tanda tangan app secret, tombol Sambungkan lewat sesi pengguna.
import { tangani } from './proses.js';

const URL_SB = Deno.env.get('SUPABASE_URL')!;
const KUNCI = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;

async function panggil(nama: string, isi: unknown, headers: Record<string, string>) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${nama}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(isi) });
  const t = await r.text();
  const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw Object.assign(new Error(j?.message || 'Database menolak.'), { code: j?.code });
  return j;
}

const d = {
  fetch: (u: string, o: RequestInit) => fetch(u, { ...o, signal: AbortSignal.timeout(15000) }),
  rpc: (nama: string, isi: unknown) => panggil(nama, isi, { apikey: KUNCI, ...(KUNCI.startsWith('sb_') ? {} : { Authorization: `Bearer ${KUNCI}` }) }),
  // wa_status menolak siapa pun selain Operator dan Pemilik di perangkat terdaftar
  bolehAtur: async (req: Request) => {
    const h = (k: string) => req.headers.get(k) || '';
    if (!h('authorization')) return false;
    try { await panggil('wa_status', {}, { apikey: h('apikey'), Authorization: h('authorization'), 'x-perangkat': h('x-perangkat') }); return true; } catch { return false; }
  },
};

Deno.serve(async (req) => {
  try { return await tangani(req, d); }
  catch (e) { console.error('wa-masuk', (e as Error).message); return new Response('', { status: 500 }); }
});
