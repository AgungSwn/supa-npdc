/* DISALIN OTOMATIS dari index.html oleh uji/salin-pembaca.mjs. Jangan diubah di sini. */
/* Pembaca kalimat. Fungsi murni: tidak menyentuh halaman, supaya mudah diuji. */
export const BacaKalimat=(function(){
'use strict';
const norm=s=>String(s==null?'':s).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]+/g,' ').trim();
const himpun=s=>new Set(s.split(' '));

/* Ejaan lain → satu bentuk */
const EJAAN={BYR:'BAYAR',BYAR:'BAYAR',MBAYAR:'BAYAR',PEMBAYARAN:'PAYMENT',PEMBELIAN:'BELI',MEMBELI:'BELI',BLI:'BELI',BELANJA:'BELI',CASHBON:'KASBON',TISSUE:'TISU',TISUE:'TISU',TISSU:'TISU',PORSTEK:'PORSTEX',
  MTR:'MOTOR',MKN:'MAKAN',SERVIS:'SERVICE',TICKET:'TIKET',FRMN:'FIRMAN',QRIS:'QR',TF:'TRANSFER',TRF:'TRANSFER',TRANSFERAN:'TRANSFER',UTANG:'HUTANG',DR:'DARI',PAKE:'PAKAI',JERIGEN:'JIRIGEN',
  GORPO:'GOPRO',SPEARPART:'SPAREPART',FOTOKOPI:'FOTOCOPY',ANGSURAN:'CICILAN',RENTAL:'SEWA',RENT:'SEWA',MENYEWA:'SEWA',KARTU:'CARD',TUNAI:'CASH',AGEN:'AGENT',STAF:'STAFF'};
/* Kata sejenis: dipakai hanya bila kata aslinya belum pernah ada di riwayat */
const SEJENIS=[
  'SABUN DETERJEN DETERGEN SUNLIGHT RINSO HANDSOAP PORSTEX TISU PELL SUPERPELL SOKLIN CLING SABUT PEWANGI PEMBERSIH SHAMPO',
  'BENSIN BBM PERTAMAX PERTALITE SOLAR','MAKAN LUNCH DINNER SARAPAN BREAKFAST NASI KATERING CATERING',
  'GALON AQUA AIR','KOPI TEH GULA BISKUIT ROMA SUSU CEMILAN SNACK JAJAN','LISTRIK PLN TOKEN PDAM WIFI INTERNET INDIHOME PULSA HOSTING','ONGKIR CARGO KURIR PAKET JNE EKSPEDISI',
  'GRAB GOJEK OJEK TAXI TAKSI TRAVEL BUS TOL ETOLL PARKIR','KERTAS HVS PULPEN SPIDOL ATK BALPOINT FOTOCOPY PRINT TINTA','BAN OLI AKI BUSI SERVICE SPAREPART BENGKEL REPARASI PERBAIKAN',
  'TIKET RETRIBUSI ENTRANCE','OBAT BEROBAT DOKTER KLINIK','TUKANG SEMEN PASIR KERAMIK BATA','SUMBANGAN BANTUAN DONASI IURAN'].map(s=>s.split(' '));
const HENTI=himpun('YANG YG DI KE DARI UNTUK UTK BUAT DAN ATAU DENGAN DGN PADA OLEH INI ITU AMBIL NGAMBIL UANG DUIT PAKAI MENGGUNAKAN GUNAKAN LEWAT VIA MELALUI SEBESAR SENILAI SEHARGA TOTAL HARGA RP IDR TGL TANGGAL PCS BUAH BIJI KG TADI SAYA KITA KAMI SUDAH PAK BU MAS KAS BANK JADI ADA SAMA LAGI AN');
const DEPAN=himpun('AMBIL NGAMBIL DIAMBIL UANG UANGNYA DUIT DUITNYA DANA SALDO DARI PAKAI MEMAKAI MENGGUNAKAN GUNAKAN LEWAT VIA MELALUI DENGAN DGN KE DI MASUK MASUKKAN MASUKIN BY');
const BLN={JAN:1,FEB:2,MAR:3,APR:4,MEI:5,MAY:5,JUN:6,JUL:7,AGU:8,AGS:8,AUG:8,SEP:9,OKT:10,OCT:10,NOV:11,DES:12,DEC:12};

function beda1(a,b){ /* sama, atau beda paling banyak satu huruf */
  if(a===b)return true;
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;
  return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i);
}
function geser(iso,n){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}

/* ---------- Nominal ---------- */
function angka(s,unit){
  if(unit){
    const t=/^\d{1,3}([.,]\d{3})+$/.test(s)?s.replace(/[.,]/g,''):s.replace(',','.');
    return Math.round(Number(t)*(/^j/i.test(unit)?1e6:1e3));
  }
  return Number(s.replace(/[.,]\d{1,2}$/,'').replace(/[.,]/g,''));
}
function cariNominal(teks){
  const re=/(rp\.?\s*|idr\s*)?(\d+(?:[.,]\d+)*)(?:\s*(juta|jt|ribu|rebu|rb)(?![a-z])|(k)(?![a-z0-9]))?/gi;
  let a=[],m;
  while((m=re.exec(teks))){
    const unit=m[3]||m[4]||'',s=m[2],awal=m.index,akhir=awal+m[0].length;
    const sblm=teks.slice(0,awal),ssdh=teks.slice(akhir);
    if(/[a-z0-9\/]$/i.test(sblm)&&!/\dx$/i.test(sblm))continue;            /* 20/12, XL1 */
    const ribuan=/^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(s);
    if(!unit&&!m[1]){
      if(!ribuan&&!/^\d{4,}$/.test(s))continue;
      if(/^\s*[\/-]\s*\d/.test(ssdh)||/^(l|v|w|watt|liter|kg|m)\b/i.test(ssdh.trim()))continue;
      if(/^20\d\d$/.test(s)&&/(^|[^a-z])(jan|feb|mar|apr|mei|may|jun|jul|agu|ags|aug|sep|okt|oct|nov|des|dec)[a-z]*\s*$|(tahun|thn)\s*$/i.test(sblm))continue;
      if(/^0\d/.test(s))continue;                                            /* nomor HP */
    }
    const v=angka(s,unit);if(!(v>0))continue;
    const satuan=/^\s*(\/|per\b)\s*[a-z]/i.test(ssdh);
    a.push({v:v,awal:awal,akhir:akhir,unit:unit,satuan:satuan});
  }
  /* "1 juta 500 ribu" */
  for(let i=0;i+1<a.length;i++){
    if(/^j/i.test(a[i].unit)&&a[i+1].unit&&!/^j/i.test(a[i+1].unit)&&/^\s*$/.test(teks.slice(a[i].akhir,a[i+1].awal))){a[i].v+=a[i+1].v;a[i].akhir=a[i+1].akhir;a.splice(i+1,1);}
  }
  /* "3 x 20.000" atau "3 galon @ 20.000" */
  a.forEach(x=>{
    const k=/(\d{1,3})\s*(?:x|×|[a-z]+\s*@|@)\s*$/i.exec(teks.slice(0,x.awal));
    if(k&&Number(k[1])>0&&!/[\d.,]$/.test(teks.slice(0,k.index))){x.kali=Number(k[1]);x.harga=x.v;x.v*=x.kali;x.satuan=false;}
  });
  const utama=a.filter(x=>!x.satuan);if(utama.length)a=utama;
  const tot=a.filter(x=>/(total|jumlah|totalnya)\W*$/i.test(teks.slice(0,x.awal)));
  return {semua:a,pilih:tot.length===1?tot[0]:(a.length===1?a[0]:null)};
}

/* ---------- Tanggal ---------- */
function cariTanggal(teks,hariIni){
  let tgl=hariIni,sebut='',m;const hapus=[];
  const atur=(re,f)=>{const x=re.exec(teks);if(x&&!sebut){tgl=f(x);sebut=x[0].trim();hapus.push([x.index,x.index+x[0].length]);}};
  atur(/\b(kemarin lusa|kemaren lusa)\b/i,()=>geser(hariIni,-2));
  atur(/\b(\d{1,2}) hari (yang |yg )?lalu\b/i,x=>geser(hariIni,-Number(x[1])));
  atur(/\b(kemarin|kemaren|kmrn)\b/i,()=>geser(hariIni,-1));
  atur(/\bhari ini\b/i,()=>hariIni);
  let usul='';
  m=/\b(?:tgl|tanggal)\.?\s*(\d{1,2})(?:\s*[\/-]\s*(\d{1,2})(?!\d)|\s+([a-z]{3})[a-z]*)?/i.exec(teks);
  if(m&&!sebut){
    const h=hariIni.split('-').map(Number),hr=Number(m[1]);
    let bl=m[2]?Number(m[2]):(m[3]&&BLN[m[3].toUpperCase()])||h[1],th=h[0];
    const buat=()=>th+'-'+String(bl).padStart(2,'0')+'-'+String(hr).padStart(2,'0');
    if(hr>=1&&hr<=31&&bl>=1&&bl<=12){
      if(buat()>hariIni&&(m[2]||(m[3]&&BLN[m[3].toUpperCase()]))&&bl-h[1]>6)th--;
      const u=buat(),d=new Date(u+'T00:00:00Z');
      if(u<hariIni&&u>=geser(hariIni,-60)&&!isNaN(d)&&d.getUTCDate()===hr)usul=u;
    }
  }
  return {tgl:tgl,sebut:sebut,usul:usul,hapus:hapus};
}

/* ---------- Kas / bank yang disebut ---------- */
const adalahKas=a=>String(a.Subkategori||'').toUpperCase()==='KAS & BANK';
function cariKas(kata,akun,pakai){
  const ks=akun.filter(adalahKas).map(a=>({kode:String(a.Kode_Akun),k:norm(a.Nama_Akun).split(' ').filter(t=>t!=='KAS'&&t!=='BANK')})).filter(x=>x.k.length);
  const kelompok={};ks.forEach(x=>{(kelompok[x.k[0]]=kelompok[x.k[0]]||[]).push(x);});
  const LAIN={KCL:'KECIL',BSR:'BESAR',BRANKAS:'BRANGKAS'};
  const hasil=[];
  for(let i=0;i<kata.length;i++){
    let awal=i,j=i,t=kata[i].t,diKas=false;
    if(t==='PETTY'){hasil.push({kode:(kelompok.KECIL||[{}])[0].kode,awal:i,akhir:kata[i+1]&&kata[i+1].t==='CASH'?i+1:i});i=hasil[hasil.length-1].akhir;continue;}
    while((t==='KAS'||t==='BANK')&&j+1<kata.length){diKas=true;j++;t=kata[j].t;}
    t=LAIN[t]||t;
    let g=kelompok[t];
    if(!g&&diKas&&t.length>=4){const mirip=Object.keys(kelompok).filter(n=>n.length>=4&&beda1(n,t));if(mirip.length===1)g=kelompok[mirip[0]];}
    if(!g)continue;
    if(!diKas&&(t==='KECIL'||t==='BESAR'))continue;           /* "ember kecil" bukan kas kecil */
    let akhir=j,pilih=g[0],ragu=false;
    if(g.length>1||g[0].k.length>1){
      let kena=null;
      for(let n=j+1;n<=j+2&&n<kata.length&&!kena;n++){kena=g.find(x=>x.k.slice(1).indexOf(kata[n].t)>=0);if(kena)akhir=n;}
      if(kena)pilih=kena;
      else if(g.length>1){ragu=true;pilih=g.slice().sort((a,b)=>(pakai[b.kode]||0)-(pakai[a.kode]||0))[0];}
    }
    hasil.push({kode:pilih.kode,awal:awal,akhir:akhir,ragu:ragu?g.map(x=>x.kode):null});
    i=akhir;
  }
  hasil.forEach(h=>{
    h.arah='';
    for(let n=h.awal-1;n>=0&&DEPAN.has(kata[n].t);n--){
      const t=kata[n].t;h.awal=n;
      if(!h.arah&&(t==='KE'||/^MASUK/.test(t)))h.arah='ke';
      else if(!h.arah&&(t==='DARI'||t==='PAKAI'||t==='AMBIL'||t==='MENGGUNAKAN'||t==='GUNAKAN'))h.arah='dari';
    }
  });
  return hasil.filter(h=>h.kode);
}

/* ---------- Riwayat ---------- */
function siapkan(hist,akun){
  const kas={},aktif={};
  akun.forEach(a=>{const k=String(a.Kode_Akun);aktif[k]=a;if(adalahKas(a))kas[k]=1;});
  const E=[],pakai={};
  (hist||[]).forEach(h=>{const e=Array.isArray(h)?{ket:h[0],d:String(h[1]),k:String(h[2])}:h;
    if(!aktif[e.d]||!aktif[e.k])return;
    if(kas[e.d])pakai[e.d]=(pakai[e.d]||0)+1;
    if(kas[e.k])pakai[e.k]=(pakai[e.k]||0)+1;
    const jenis=kas[e.d]&&kas[e.k]?'mutasi':(kas[e.d]?'masuk':(kas[e.k]?'keluar':''));
    if(jenis)E.push({jenis:jenis,d:e.d,k:e.k,ts:new Set(norm(e.ket).split(' ').map(t=>EJAAN[t]||t))});
  });
  return {E:E,kas:kas,aktif:aktif,akun:akun,pakai:pakai};
}
function hitung(baris,ambil,isi){ /* sebaran akun untuk baris riwayat yang memuat kata */
  const c={};let n=0;baris.forEach(e=>{if(isi(e)){const a=ambil(e);c[a]=(c[a]||0)+1;n++;}});return {c:c,n:n};
}
function peringkat(baris,ambil,kata,R,arah){
  const skor={},bukti={};let sw=0;
  const tambah=(h,faktor)=>{
    if(!h.n)return false;
    const mx=Math.max.apply(null,Object.values(h.c)),sh=mx/h.n,w=sh*sh*h.n/(h.n+3)*faktor;
    for(const a in h.c){skor[a]=(skor[a]||0)+w*h.c[a]/h.n;bukti[a]=Math.max(bukti[a]||0,h.c[a]);}
    sw+=w;return true;
  };
  kata.forEach((t,i)=>{
    if(!tambah(hitung(baris,ambil,e=>e.ts.has(t)),/^(BELI|BAYAR|FEE|DP|BIAYA|PAYMENT|TAMU|MOTOR|ONGKOS)$/.test(t)?0.35:1)){
      const g=SEJENIS.find(x=>x.indexOf(t)>=0);
      if(g)tambah(hitung(baris,ambil,e=>g.some(x=>e.ts.has(x))),1.5);
    }
    /* dua kata berurutan lebih khas daripada satu kata */
    if(i&&kata[i-1]!==t){const h=hitung(baris,ambil,e=>e.ts.has(t)&&e.ts.has(kata[i-1]));if(h.n>=2)tambah(h,1.2);}
  });
  /* nama akun disebut langsung, mis. "bayar pajak", "bayar hutang pak rudi" */
  const pos=new Set(kata);if(pos.has('PINJAMAN')||pos.has('PINJAM'))pos.add('HUTANG');
  R.akun.forEach(a=>{
    const k=String(a.Kode_Akun);if(R.kas[k])return;
    if(arah==='keluar'&&(a.Kategori==='Ekuitas'||a.Subkategori==='Akumulasi Penyusutan'))return;
    if(arah==='keluar'&&a.Kategori==='Pendapatan')return;
    if(arah==='masuk'&&a.Kategori==='Beban')return;
    const n=norm(a.Nama_Akun).split(' ').filter(x=>['BEBAN','PENDAPATAN','PAK','LAINNYA','UMUM','USAHA'].indexOf(x)<0);
    if(n.length&&n.every(x=>pos.has(x))){const w=n.length>1?2.5:0.5;skor[k]=(skor[k]||0)+w;sw+=w;bukti[k]=Math.max(bukti[k]||0,1);if(n.length>1)bukti['nama'+k]=1;}
  });
  return Object.keys(skor).map(a=>({kode:a,p:sw?skor[a]/sw:0,n:bukti[a]||0,nama:!!bukti['nama'+a]})).sort((x,y)=>y.p-x.p);
}
function terbanyak(baris,ambil){const h=hitung(baris,ambil,()=>true).c;return Object.keys(h).sort((a,b)=>h[b]-h[a]);}

/* ---------- Utama ---------- */
function baca(teks,R,hariIni){
  teks=String(teks||'').replace(/\s+/g,' ').trim();
  const nom=cariNominal(teks),tg=cariTanggal(teks,hariIni);
  let polos=teks;
  const tutup=(a,b)=>{polos=polos.slice(0,a)+' '.repeat(b-a)+polos.slice(b);};
  (nom.pilih?[nom.pilih]:nom.semua).forEach(x=>tutup(x.awal,x.akhir));
  tg.hapus.forEach(x=>tutup(x[0],x[1]));
  polos=polos.replace(/\b(sebesar|senilai|seharga|sejumlah|harganya|totalnya|total|harga|jumlah)\b(?=\W*$|\W*\s{4,})/gi,s=>' '.repeat(s.length));
  const kata=[];polos.replace(/[A-Za-z0-9\u00c0-\u024f]+/g,(w,i)=>{const n=norm(w);if(n)kata.push({t:EJAAN[n]||n,a:i,b:i+w.length});return w;});
  const kas=cariKas(kata,R.akun,R.pakai);
  const asli=kata.map(x=>x.t),adaKata=s=>asli.some(t=>s.has(t));

  /* jenis transaksi */
  let jenis='',alasan='';
  const beda=kas.filter((x,i)=>kas.findIndex(y=>y.kode===x.kode)===i);
  const gab=' '+asli.join(' ')+' ';
  if(beda.length>=2)jenis='mutasi';
  else if(/ (MUTASI|PINDAH|PINDAHKAN|PEMINDAHAN|TARIK|SETOR|TOPUP) /.test(gab)&&(kas.length||/ CASH /.test(gab)))jenis='mutasi';
  else if(/ (REFUND|CASHBACK|KEMBALIKAN) /.test(gab)&&!/ (TERIMA|DAPAT) /.test(gab))jenis='keluar';
  else if(/ (TERIMA|DITERIMA|PENERIMAAN|MENERIMA|PENDAPATAN|PEMASUKAN|DAPAT) /.test(gab)||/ TAMU( \S+){0,3} BAYAR /.test(gab)||/ BAYAR DARI (?!KAS|BANK)/.test(gab)
    ||/ (BAYAR|LUNASI|KEMBALIKAN|PELUNASAN|PAYMENT|KEMBALI|POTONG|POTONGAN) (\S+ ){0,2}KASBON /.test(gab)||/ (PINJAM|PINJAMAN|MODAL|HUTANG) (\S+ ){0,1}DARI (?!KAS|BANK)/.test(gab))jenis='masuk';
  else if(/ (BELI|BAYAR|SEWA|GAJI|KASBON|ONGKIR|ONGKOS|UPAH|SERVICE|GANTI|ISI|BIAYA|SUMBANGAN) /.test(gab))jenis='keluar';
  if(kas.length===1&&jenis!=='mutasi'){
    if(kas[0].arah==='ke')jenis=jenis==='keluar'?jenis:'masuk';
    else if(kas[0].arah==='dari')jenis='keluar';
  }
  /* kata isi (tanpa sebutan kas, nominal, kata umum) */
  const buang=new Set();kas.forEach(k=>{for(let i=k.awal;i<=k.akhir;i++)buang.add(i);});
  const umum=jenis==='masuk'?himpun('BAYAR TERIMA DITERIMA MENERIMA PENERIMAAN DAPAT'):new Set();
  const isi=[];kata.forEach((x,i)=>{if(buang.has(i)||HENTI.has(x.t)||umum.has(x.t)||x.t.length<2||/^\d+X?$/.test(x.t)||isi.indexOf(x.t)>=0)return;isi.push(x.t);});
  if(!jenis){
    let mk=0,kl=0;
    isi.forEach(t=>{const a=R.E.filter(e=>e.jenis==='masuk'&&e.ts.has(t)).length,b=R.E.filter(e=>e.jenis==='keluar'&&e.ts.has(t)).length,n=a+b;if(n){const w=Math.min(1,n/3);mk+=w*(a/n)*(a/n);kl+=w*(b/n)*(b/n);}});
    jenis=mk>kl?'masuk':'keluar';
  }

  const H={jenis:jenis,tanggal:tg.tgl,tanggalSebut:tg.sebut,tanggalUsul:tg.usul,nominal:nom.pilih?nom.pilih.v:0,kali:nom.pilih&&nom.pilih.kali?nom.pilih:null,
    pilihanNominal:nom.pilih?[]:nom.semua.map(x=>x.v),keterangan:'',debit:null,kredit:null};
  if(H.pilihanNominal.length>1)H.pilihanNominal.push(H.pilihanNominal.reduce((a,b)=>a+b,0));
  const sebut=k=>k.ragu?{kode:k.kode,yakin:false,alasan:'Nama bank kurang lengkap, dipilih yang paling sering dipakai',alt:k.ragu.filter(x=>x!==k.kode)}:{kode:k.kode,yakin:true,alasan:'Disebut di kalimat',alt:[]};
  const tebak=(kode,al,alt)=>kode?{kode:kode,yakin:false,alasan:al,alt:(alt||[]).filter(x=>x!==kode).slice(0,3)}:null;

  if(jenis==='mutasi'){
    let ke=beda.find(k=>k.arah==='ke'),dari=beda.find(k=>k.arah==='dari'&&k!==ke);
    if(beda.length>=2){
      if(!ke&&!dari){if(/ ISI /.test(gab)){ke=beda[0];dari=beda[1];}else{dari=beda[0];ke=beda[1];}}
      else if(!ke)ke=beda.find(k=>k!==dari);
      else if(!dari)dari=beda.find(k=>k!==ke);
    }else if(beda.length&&!ke&&!dari){if(/ (SETOR|ISI|TOPUP) /.test(gab))ke=beda[0];else dari=beda[0];}
    const mu=R.E.filter(e=>e.jenis==='mutasi');
    if(ke)H.debit=sebut(ke);
    if(dari)H.kredit=sebut(dari);
    if(!H.debit){const u=terbanyak(mu.filter(e=>!dari||e.k===dari.kode),e=>e.d);H.debit=tebak(u[0],'Tujuan tidak disebut, diambil dari kebiasaan',u);}
    if(!H.kredit){const u=terbanyak(mu.filter(e=>!ke||e.d===ke.kode),e=>e.k);H.kredit=tebak(u[0],'Asal uang tidak disebut, diambil dari kebiasaan',u);}
    buang.clear();
  }else{
    const masuk=jenis==='masuk',baris=R.E.filter(e=>e.jenis===jenis),akunLawan=masuk?(e=>e.k):(e=>e.d),akunKas=masuk?(e=>e.d):(e=>e.k);
    const pr=peringkat(baris,akunLawan,isi,R,jenis);
    let lawan=null;
    if(pr.length){
      const b=pr[0],yakin=b.nama||(b.p>=0.7&&b.n>=3);
      lawan={kode:b.kode,yakin:yakin,alasan:b.nama?'Nama akun disebut di kalimat':(yakin?'Biasanya begini di jurnal sebelumnya':'Perkiraan dari jurnal yang mirip'),alt:pr.slice(1,4).filter(x=>x.p>=0.08).map(x=>x.kode)};
    }else if(masuk){const u=terbanyak(baris,akunLawan);lawan=tebak(u[0],'Uang masuk biasanya ke akun ini',u);}
    let uang=null;
    if(kas.length)uang=sebut(kas[0]);
    else{
      const cara=masuk?['QR','EDC','CARD','CASH','REVOLUT','WISE','TRANSFER']:['CASH','TRANSFER'];
      const c=cara.find(t=>asli.indexOf(t)>=0);
      let u=c?terbanyak(baris.filter(e=>e.ts.has(c)),akunKas):[];
      if(!masuk&&c==='TRANSFER')u=u.filter(k=>!/KECIL|BESAR|BRANGKAS/.test(norm(R.aktif[k].Nama_Akun)));
      if(!u.length)u=terbanyak(baris.filter(e=>!lawan||akunLawan(e)===lawan.kode),akunKas);
      if(!u.length)u=terbanyak(baris,akunKas);
      uang=tebak(u[0],'Kas/bank tidak disebut, diambil dari kebiasaan',u);
    }
    H.debit=masuk?uang:lawan;H.kredit=masuk?lawan:uang;
  }
  /* keterangan = kalimat tanpa sebutan kas, nominal, dan kata waktu */
  let k=polos;
  if(jenis!=='mutasi')kas.forEach(x=>{const a=kata[x.awal].a,b=kata[x.akhir].b;k=k.slice(0,a)+' '.repeat(b-a)+k.slice(b);});
  k=k.replace(/\(\s*\)/g,' ').replace(/\s+/g,' ').replace(/\s+([,.;)])/g,'$1').replace(/^[\s,.;:=@+-]+|[\s,.;:=@+-]+$/g,'').replace(/^(tadi|td|untuk|utk|buat)\s+/i,'').replace(/\b(\d+) x$/i,'$1X');
  H.keterangan=k.toUpperCase().slice(0,200);
  return H;
}
return {siapkan:siapkan,baca:baca,norm:norm};
})();
