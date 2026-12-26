/* Menyalin pembaca kalimat dari index.html ke fungsi WhatsApp, supaya keduanya selalu sama.
   Jalankan setelah mengubah BacaKalimat: node uji/salin-pembaca.mjs */
import fs from 'node:fs';
const akar=new URL('../',import.meta.url);
export function ambil(){
  const m=/<script id="kalimatBaca">([\s\S]*?)<\/script>/.exec(fs.readFileSync(new URL('index.html',akar),'utf8'));
  return '/* DISALIN OTOMATIS dari index.html oleh uji/salin-pembaca.mjs. Jangan diubah di sini. */'+m[1].replace('window.BacaKalimat=','export const BacaKalimat=');
}
export const tujuan=new URL('supabase/functions/wa-masuk/baca-kalimat.js',akar);
if(process.argv[1]&&import.meta.url.endsWith('/'+process.argv[1].split('/').pop()))fs.writeFileSync(tujuan,ambil());
