// ====== ISI DUA BARIS INI dari Supabase (Project Settings → API) ======
const SUPABASE_URL = "https://ozlzzteppdpnwscilbug.supabase.co";
const SUPABASE_KEY = "sb_publishable_GDLinjDv1cM0cu_Zo1SjfA_uS5MEYMa";
// =====================================================================

const KEY = "pengeluaran-v1"; // kunci data lama (sebelum ada akun)
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const KAT = {
  out: ["Makan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Lainnya"],
  in: ["Gaji", "Bonus", "Usaha", "Investasi", "Hadiah", "Lainnya"],
};
const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ADA_SB = /^https?:\/\//.test(SUPABASE_URL) && !SUPABASE_KEY.startsWith("ISI_") && !!window.supabase;
// Ambil alamat dasarnya saja, buang sisa seperti /rest/v1/ kalau ikut tertempel
const sb = ADA_SB ? window.supabase.createClient(new URL(SUPABASE_URL.trim()).origin, SUPABASE_KEY.trim()) : null;

let user = null;     // akun yang sedang masuk (null = mode lokal saja)
let sk = KEY;        // kunci localStorage yang dipakai
let delQ = [];       // id yang menunggu dihapus di server
let legacy = false;  // ada data lama yang belum dipindah ke akun
let data = [];

function muat(key) {
  try {
    const a = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return [];
  }
}
function normalisasi() {
  data.forEach((d) => {
    d.type = d.type === "in" ? "in" : "out"; // data lama = pengeluaran
    d.id = Number(d.id);
    d.amt = Number(d.amt);
    d.note = d.note || "";
    d.sync = d.sync === true;
  });
}
function simpan() {
  try { localStorage.setItem(sk, JSON.stringify(data)); } catch (e) {}
}
function simpanDel() {
  try { localStorage.setItem(sk + ":del", JSON.stringify(delQ)); } catch (e) {}
}

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const rp = (n) => (n < 0 ? "-" : "") + "Rp" + Math.abs(Math.round(n)).toLocaleString("id-ID");
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const now = new Date();
let tahun = now.getFullYear();
let bulan = now.getMonth();
let jenis = "out"; // jenis transaksi yang sedang diisi
let baruId = null; // id transaksi yang baru ditambah (untuk animasi masuk)

/* ---------- Helper animasi ---------- */

// Hitung naik/turun angka dengan easing halus
function angka(el, ke) {
  const dari = el._cur ?? 0;
  cancelAnimationFrame(el._raf);
  el._cur = ke;
  if (dari !== ke && !REDUCE) putar(el, "pop", ["pop"]);
  if (REDUCE || dari === ke) { el.textContent = rp(ke); return; }
  const t0 = performance.now();
  const dur = 700;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 4); // easeOutQuart
    el.textContent = rp(dari + (ke - dari) * e);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

// Putar ulang animasi CSS pada elemen
function putar(el, cls, hapusDulu) {
  el.classList.remove(...hapusDulu);
  void el.offsetWidth; // paksa reflow agar animasi mulai ulang
  el.classList.add(cls);
}
const ARAH = ["dari-kanan", "dari-kiri"];

function setTanggal() {
  const t = new Date();
  const bulanIni = t.getFullYear() === tahun && t.getMonth() === bulan;
  $("date").value = `${tahun}-${pad(bulan + 1)}-${bulanIni ? pad(t.getDate()) : "01"}`;
}

function setJenis(j) {
  const ubah = j !== jenis;
  jenis = j;
  $("t-out").classList.toggle("on", j === "out");
  $("t-in").classList.toggle("on", j === "in");
  $("seg").classList.toggle("in", j === "in");
  if (ubah) putar($("seg"), "squish", ["squish"]); // efek kenyal kotak penanda
  $("add").classList.toggle("out", j === "out");
  $("cat").innerHTML = KAT[j].map((k) => `<option>${k}</option>`).join("");
  $("add").textContent = j === "in" ? "Tambah pemasukan" : "Tambah pengeluaran";
  // Ulangi animasi dropdown kategori
  $("cat").classList.remove("ganti");
  void $("cat").offsetWidth;
  $("cat").classList.add("ganti");
}

function blokKategori(items, tipe, label) {
  const sub = items.filter((d) => d.type === tipe);
  if (!sub.length) return "";
  const total = sub.reduce((s, d) => s + d.amt, 0);
  const per = {};
  sub.forEach((d) => (per[d.cat] = (per[d.cat] || 0) + d.amt));
  const rows = Object.entries(per).sort((a, b) => b[1] - a[1]).map(([k, v], i) => `
      <div class="row"><span>${esc(k)}</span><span>${rp(v)} · ${Math.round((v / total) * 100)}%</span></div>
      <div class="bar ${tipe}"><i style="width:${(v / total) * 100}%;--d:${i * 70}ms"></i></div>`).join("");
  return `<div class="grp">${label}</div>${rows}`;
}

function render(arah) {
  $("mon").textContent = BULAN[bulan] + " " + tahun;

  const prefix = `${tahun}-${pad(bulan + 1)}`;
  const items = data
    .filter((d) => d.date.startsWith(prefix))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const masuk = items.filter((d) => d.type === "in").reduce((s, d) => s + d.amt, 0);
  const keluar = items.filter((d) => d.type === "out").reduce((s, d) => s + d.amt, 0);
  const saldo = masuk - keluar;

  // Total saldo tersisa dari seluruh transaksi (semua bulan)
  const sisa = data.reduce((s, d) => s + (d.type === "in" ? d.amt : -d.amt), 0);
  angka($("sisa"), sisa);
  $("sisa").classList.toggle("neg", sisa < 0);

  angka($("total"), saldo);
  $("total").classList.toggle("neg", saldo < 0);
  angka($("tin"), masuk);
  angka($("tout"), keluar);
  $("cnt").textContent = items.length + " transaksi bulan ini";

  // Rincian per kategori
  const html = blokKategori(items, "in", "Pemasukan") + blokKategori(items, "out", "Pengeluaran");
  $("cats").innerHTML = html || '<div class="empty">Belum ada data</div>';

  // Riwayat
  $("list").innerHTML = items.length
    ? items.map((d) => {
        const [, mm, dd] = d.date.split("-");
        const masukItem = d.type === "in";
        return `
        <div class="itemw${d.id === baruId ? " baru" : ""}">
          <div class="ik">
            <div class="item">
              <div class="m">
                <div>${esc(d.note || d.cat)}</div>
                <div class="sub">${+dd} ${BULAN[+mm - 1].slice(0, 3)} · ${esc(d.cat)}</div>
              </div>
              <div class="amt ${masukItem ? "in" : ""}">${masukItem ? "+" : "-"}${rp(d.amt)}</div>
              <button class="x" data-id="${d.id}" aria-label="Hapus">✕</button>
            </div>
          </div>
        </div>`;
      }).join("")
    : '<div class="empty">Belum ada transaksi di bulan ini</div>';
  baruId = null;

  // Geser konten sesuai arah ganti bulan
  if (arah && !REDUCE) {
    [$("mon"), $("cnt"), $("cats"), $("list")].forEach((el) => putar(el, arah, ARAH));
  }
}

// Format titik otomatis saat mengetik nominal
$("amt").addEventListener("input", () => {
  const digits = $("amt").value.replace(/\D/g, "");
  $("amt").value = digits ? Number(digits).toLocaleString("id-ID") : "";
});

// Pilih jenis transaksi
$("t-out").onclick = () => setJenis("out");
$("t-in").onclick = () => setJenis("in");

// Tambah transaksi
$("add").onclick = () => {
  const amt = Number($("amt").value.replace(/\./g, ""));
  const date = $("date").value;

  if (!date || !(amt > 0)) {
    $("err").textContent = "Isi tanggal dan jumlah yang valid.";
    putar($("err"), "getar", ["getar"]);
    return;
  }
  $("err").textContent = "";

  const id = Date.now();
  data.push({
    id,
    type: jenis,
    date,
    cat: $("cat").value,
    amt,
    note: $("note").value.trim(),
    sync: false,
  });
  simpan();
  sinkron();

  $("amt").value = "";
  $("note").value = "";

  // Pindah ke bulan dari tanggal yang diisi
  const [yy, mm] = date.split("-");
  const lama = tahun * 12 + bulan;
  const baru = +yy * 12 + (+mm - 1);
  tahun = +yy;
  bulan = +mm - 1;
  baruId = id;
  render(baru > lama ? "dari-kanan" : baru < lama ? "dari-kiri" : null);
};

// Hapus transaksi
$("list").onclick = (e) => {
  const btn = e.target.closest(".x");
  if (!btn) return;
  const baris = btn.closest(".itemw");
  if (baris.classList.contains("hapus")) return;

  const id = +btn.dataset.id;
  const item = data.find((d) => d.id === id);
  const nama = item ? (item.note || item.cat) + " (" + rp(item.amt) + ")" : "catatan ini";

  if (!confirm("Hapus " + nama + "?")) return;

  // Animasi keluar dulu, baru data dihapus
  baris.classList.add("hapus");
  setTimeout(() => {
    data = data.filter((d) => d.id !== id);
    if (user && item && item.sync) { delQ.push(id); simpanDel(); }
    simpan();
    render();
    sinkron();
  }, REDUCE ? 0 : 380);
};

// Ganti bulan
$("prev").onclick = () => {
  bulan--;
  if (bulan < 0) { bulan = 11; tahun--; }
  setTanggal();
  render("dari-kiri");
};
$("next").onclick = () => {
  bulan++;
  if (bulan > 11) { bulan = 0; tahun++; }
  setTanggal();
  render("dari-kanan");
};

/* ---------- Sinkronisasi Supabase ---------- */

function setStat() {} // status sinkron tidak ditampilkan

let sedang = false;
let ulang = false;

async function sinkron() {
  if (!sb || !user) return;
  if (sedang) { ulang = true; return; }
  sedang = true;
  setStat("Menyinkronkan…");
  try {
    if (!navigator.onLine) throw new Error("offline");

    // 1. Hapus di server apa yang dihapus di HP
    if (delQ.length) {
      const { error } = await sb.from("transaksi").delete().in("id", delQ);
      if (error) throw error;
      delQ = [];
      simpanDel();
    }

    // 2. Unggah yang baru
    const baru = data.filter((d) => !d.sync);
    if (baru.length) {
      const rows = baru.map((d) => ({
        id: d.id, user_id: user.id, type: d.type, date: d.date,
        cat: d.cat, amt: d.amt, note: d.note || "",
      }));
      const { error } = await sb.from("transaksi").upsert(rows, { onConflict: "id" });
      if (error) throw error;
      baru.forEach((d) => (d.sync = true));
    }

    // 3. Unduh semua dari server
    const remote = [];
    for (let dari = 0; ; dari += 1000) {
      const { data: rows, error } = await sb
        .from("transaksi")
        .select("id,type,date,cat,amt,note")
        .order("id")
        .range(dari, dari + 999);
      if (error) throw error;
      remote.push(...rows);
      if (rows.length < 1000) break;
    }

    // 4. Gabungkan: server + yang belum terunggah di HP
    const sebelum = data.map((d) => d.id + ":" + d.amt + ":" + d.date).sort().join("|");
    const peta = new Map();
    remote.forEach((r) => {
      const id = Number(r.id);
      if (delQ.includes(id)) return;
      peta.set(id, { id, type: r.type, date: r.date, cat: r.cat, amt: Number(r.amt), note: r.note || "", sync: true });
    });
    data.forEach((d) => { if (!d.sync && !peta.has(d.id)) peta.set(d.id, d); });
    data = [...peta.values()];
    simpan();

    const sesudah = data.map((d) => d.id + ":" + d.amt + ":" + d.date).sort().join("|");
    if (sebelum !== sesudah) render();

    if (legacy) { localStorage.removeItem(KEY); legacy = false; }
    setStat("Tersimpan di server ✓");
  } catch (e) {
    console.error(e);
    const pesan = (e && e.message) ? e.message : "";
    setStat(!navigator.onLine ? "Offline · akan disinkronkan nanti" : "Gagal sinkron" + (pesan ? ": " + pesan : ""));
  } finally {
    sedang = false;
    if (ulang) { ulang = false; sinkron(); }
  }
}

window.addEventListener("online", sinkron);
document.addEventListener("visibilitychange", () => { if (!document.hidden) sinkron(); });

/* ---------- Login ---------- */

function tampilApp() {
  $("auth").hidden = true;
  $("app").hidden = false;
  setAvatar();
  setJenis(jenis);
  setTanggal();
  render();
}

function tampilAuth() {
  tutupProfil(true);
  $("app").hidden = true;
  $("auth").hidden = false;
  $("pw").value = "";
}

function masuk(u) {
  user = u;
  sk = KEY + ":" + u.id;
  data = muat(sk);
  try { delQ = JSON.parse(localStorage.getItem(sk + ":del") || "[]"); } catch (e) { delQ = []; }

  // Data lama (sebelum ada akun) ikut dipindahkan dan diunggah
  const lama = muat(KEY);
  legacy = lama.length > 0;
  const ada = new Set(data.map((d) => Number(d.id)));
  lama.forEach((d) => { if (!ada.has(Number(d.id))) data.push({ ...d, sync: false }); });

  normalisasi();
  simpan();
  tampilApp();
  sinkron();
}

function galatAuth(teks, info) {
  $("aerr").textContent = teks;
  $("aerr").classList.toggle("info", !!info);
  if (teks && !info) putar($("aerr"), "getar", ["getar"]);
}

function terjemah(m) {
  if (/invalid login/i.test(m)) return "Email atau kata sandi salah.";
  if (/already registered/i.test(m)) return "Email sudah terdaftar, silakan masuk.";
  if (/password/i.test(m) && /6/.test(m)) return "Kata sandi minimal 6 karakter.";
  if (/different from the old/i.test(m)) return "Kata sandi baru harus berbeda dari yang lama.";
  if (/rate limit/i.test(m)) return "Terlalu banyak percobaan, tunggu sebentar.";
  if (/fetch|network/i.test(m)) return "Tidak ada koneksi internet.";
  return m;
}

async function aksiAuth(daftar) {
  const email = $("em").value.trim();
  const pw = $("pw").value;
  if (!email || pw.length < 6) {
    galatAuth("Isi email dan kata sandi (minimal 6 karakter).");
    return;
  }
  galatAuth("");
  $("masuk").disabled = $("daftar").disabled = true;
  try {
    const { data: d, error } = daftar
      ? await sb.auth.signUp({ email, password: pw })
      : await sb.auth.signInWithPassword({ email, password: pw });
    if (error) { galatAuth(terjemah(error.message)); return; }
    if (!d.session) { galatAuth("Cek email Anda untuk konfirmasi, lalu masuk.", true); return; }
    masuk(d.user);
  } catch (e) {
    galatAuth("Tidak ada koneksi internet.");
  } finally {
    $("masuk").disabled = $("daftar").disabled = false;
  }
}

$("masuk").onclick = () => aksiAuth(false);
$("daftar").onclick = () => aksiAuth(true);
$("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") aksiAuth(false); });


/* ---------- Profil ---------- */

const IKON_ORANG = '<svg viewBox="0 0 24 24" width="55%" height="55%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

const pfEl = $("pf");
const pfCard = $("pfCard");
const pfBg = $("pfBg");
let pfBuka = false;
let drag = null;

function namaMeta() {
  const n = user && user.user_metadata && typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  return n;
}
function fotoMeta() {
  return user && user.user_metadata && typeof user.user_metadata.avatar === "string" ? user.user_metadata.avatar : "";
}
function namaTampil() {
  return namaMeta() || (user && user.email ? user.email.split("@")[0] : "Tamu");
}
function isiAvatar() {
  const foto = fotoMeta();
  if (foto) return `<img src="${foto}" alt="">`;
  const inisial = (namaTampil()[0] || "?").toUpperCase();
  return user ? esc(inisial) : IKON_ORANG;
}
function setAvatar() {
  const isi = isiAvatar();
  $("pfInit").innerHTML = isi;
  $("pfAv").innerHTML = isi;
}

function pesanProfil(teks, info) {
  $("pfMsg").textContent = teks;
  $("pfMsg").classList.toggle("info", !!info);
  if (teks && !info) putar($("pfMsg"), "getar", ["getar"]);
}

function isiProfil() {
  setAvatar();
  const email = user && user.email ? user.email : "";
  $("pfNama").textContent = namaTampil();
  $("pfEmail").textContent = user ? email : "Mode lokal · data hanya di HP ini";
  $("pfNamaInput").value = namaMeta();
  $("pfAvBtn").hidden = !user;
  $("pfTrx").textContent = data.length.toLocaleString("id-ID");
  $("pfBln").textContent = new Set(data.map((d) => d.date.slice(0, 7))).size;
  $("pfAkun").hidden = !user;
  pesanProfil("");
}

function bukaProfil() {
  if (pfBuka) return;
  pfBuka = true;
  isiProfil();
  pfCard.style.transform = "";
  pfBg.style.opacity = "";
  pfEl.classList.add("buka");
  pfEl.setAttribute("aria-hidden", "false");
  document.body.classList.add("pf-on");
  $("pfBtn").setAttribute("aria-expanded", "true");
}

function tutupProfil(cepat) {
  if (!pfBuka) return;
  pfBuka = false;
  if (cepat) { pfCard.style.transition = "none"; pfBg.style.transition = "none"; }
  pfCard.style.transform = "";
  pfBg.style.opacity = "";
  pfEl.classList.remove("buka");
  pfEl.setAttribute("aria-hidden", "true");
  document.body.classList.remove("pf-on");
  $("pfBtn").setAttribute("aria-expanded", "false");
  $("pfEx").classList.remove("buka");
  $("pfSandi").setAttribute("aria-expanded", "false");
  $("pfPw").value = "";
  $("pfNamaEx").classList.remove("buka");
  $("pfUbahNama").setAttribute("aria-expanded", "false");
  if (cepat) {
    void pfCard.offsetWidth;
    pfCard.style.transition = "";
    pfBg.style.transition = "";
  }
}

$("pfBtn").onclick = bukaProfil;
pfBg.addEventListener("click", () => tutupProfil());
document.addEventListener("keydown", (e) => { if (e.key === "Escape") tutupProfil(); });

// Cegah halaman belakang ikut bergulir saat profil terbuka
pfEl.addEventListener("touchmove", (e) => {
  if (!pfCard.contains(e.target)) e.preventDefault();
}, { passive: false });

// Geser ke kanan untuk menutup (kartu mengikuti jari)
pfCard.addEventListener("pointerdown", (e) => {
  if (!pfBuka || (e.pointerType === "mouse" && e.button !== 0)) return;
  if (e.target.closest("input, textarea, select")) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, lt: e.timeStamp, dx: 0, v: 0, aktif: false };
});

pfCard.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.aktif) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      drag.aktif = true;
      try { pfCard.setPointerCapture(e.pointerId); } catch (err) {}
      pfCard.style.transition = "none";
      pfBg.style.transition = "none";
    } else if (Math.abs(dy) > 10) {
      drag = null; // gerakan vertikal = menggulir isi kartu
      return;
    } else {
      return;
    }
  }
  const w = pfCard.offsetWidth;
  const geser = dx > 0 ? dx : dx / 6; // ke kiri terasa berat
  pfCard.style.transform = `translate3d(${geser}px, 0, 0)`;
  pfBg.style.opacity = String(Math.max(0, 1 - Math.max(0, dx) / (w * 1.3)));
  drag.v = (e.clientX - drag.lx) / Math.max(1, e.timeStamp - drag.lt);
  drag.lx = e.clientX;
  drag.lt = e.timeStamp;
  drag.dx = dx;
});

function akhirDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag;
  drag = null;
  if (!d.aktif) return;
  pfCard.style.transition = "";
  pfBg.style.transition = "";
  // Jari sempat berhenti sebelum dilepas = bukan lemparan
  const v = e && e.timeStamp - d.lt > 100 ? 0 : d.v;
  if (d.dx > pfCard.offsetWidth * 0.33 || (v > 0.5 && d.dx > 24)) {
    tutupProfil();
  } else {
    pfCard.style.transform = ""; // kembali ke posisi semula
    pfBg.style.opacity = "";
  }
}
pfCard.addEventListener("pointerup", akhirDrag);
pfCard.addEventListener("pointercancel", akhirDrag);

// Ganti kata sandi
$("pfSandi").onclick = () => {
  const buka = !$("pfEx").classList.contains("buka");
  $("pfEx").classList.toggle("buka", buka);
  $("pfSandi").setAttribute("aria-expanded", String(buka));
  pesanProfil("");
};

$("pfSimpanPw").onclick = async () => {
  const pw = $("pfPw").value;
  if (pw.length < 6) { pesanProfil("Kata sandi minimal 6 karakter."); return; }
  $("pfSimpanPw").disabled = true;
  try {
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) { pesanProfil(terjemah(error.message)); return; }
    $("pfPw").value = "";
    $("pfEx").classList.remove("buka");
    $("pfSandi").setAttribute("aria-expanded", "false");
    pesanProfil("Kata sandi berhasil diganti ✓", true);
  } catch (e) {
    pesanProfil("Tidak ada koneksi internet.");
  } finally {
    $("pfSimpanPw").disabled = false;
  }
};

// Ubah nama tampilan
$("pfUbahNama").onclick = () => {
  const buka = !$("pfNamaEx").classList.contains("buka");
  $("pfNamaEx").classList.toggle("buka", buka);
  $("pfUbahNama").setAttribute("aria-expanded", String(buka));
  pesanProfil("");
};

$("pfSimpanNama").onclick = async () => {
  const nama = $("pfNamaInput").value.trim();
  $("pfSimpanNama").disabled = true;
  try {
    const { data: d, error } = await sb.auth.updateUser({ data: { ...(user.user_metadata || {}), full_name: nama } });
    if (error) { pesanProfil(terjemah(error.message)); return; }
    user = d.user;
    isiProfil();
    $("pfNamaEx").classList.remove("buka");
    $("pfUbahNama").setAttribute("aria-expanded", "false");
    pesanProfil("Nama berhasil disimpan ✓", true);
  } catch (e) {
    pesanProfil("Tidak ada koneksi internet.");
  } finally {
    $("pfSimpanNama").disabled = false;
  }
};

// Ubah foto profil: diperkecil dulu di HP sebelum dikirim ke server
function perkecilFoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const S = 200;
      const sisi = Math.min(img.width, img.height);
      const cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, (img.width - sisi) / 2, (img.height - sisi) / 2, sisi, sisi, 0, 0, S, S);
      resolve(cv.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => reject(new Error("Gagal membaca gambar"));
    img.src = URL.createObjectURL(file);
  });
}

$("pfAvBtn").onclick = () => $("pfFile").click();

$("pfFile").addEventListener("change", async () => {
  const file = $("pfFile").files && $("pfFile").files[0];
  $("pfFile").value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) { pesanProfil("Pilih file gambar."); return; }
  pesanProfil("Mengunggah foto…", true);
  try {
    const foto = await perkecilFoto(file);
    const { data: d, error } = await sb.auth.updateUser({ data: { ...(user.user_metadata || {}), avatar: foto } });
    if (error) { pesanProfil(terjemah(error.message)); return; }
    user = d.user;
    setAvatar();
    pesanProfil("Foto profil diperbarui ✓", true);
  } catch (e) {
    pesanProfil("Gagal mengubah foto, coba foto lain.");
  }
});

// Ekspor data ke file CSV
$("pfEkspor").onclick = () => {
  if (!data.length) { pesanProfil("Belum ada data untuk diekspor."); return; }
  const baris = [["Tanggal", "Jenis", "Kategori", "Nominal", "Keterangan"]];
  [...data]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .forEach((d) => baris.push([d.date, d.type === "in" ? "Pemasukan" : "Pengeluaran", d.cat, d.amt, d.note || ""]));
  const csv = "\ufeff" + baris.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "catatan-keuangan-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  pesanProfil("Data diekspor ✓", true);
};

// Keluar dari akun
$("pfKeluar").onclick = async () => {
  if (!confirm("Keluar dari akun? Data tetap aman di server.")) return;
  tutupProfil(true);
  try { await sb.auth.signOut(); } catch (e) {}
  user = null;
  sk = KEY;
  data = [];
  delQ = [];
  tampilAuth();
};

/* ---------- Mulai ---------- */

if (!sb) {
  // Supabase belum diisi: jalan seperti biasa, data hanya di HP ini
  data = muat(KEY);
  normalisasi();
  tampilApp();
} else {
  sb.auth.getSession().then(({ data: { session } }) => {
    if (session) masuk(session.user);
    else tampilAuth();
  }).catch(tampilAuth);
}


const currentDisplay = document.getElementById("current");
const previousDisplay = document.getElementById("previous");

let current = "0";
let previous = null;
let operator = null;
let resetNext = false;

function updateDisplay() {
    currentDisplay.textContent = current;
}

function inputNumber(number) {
    if (current === "Error") clearAll();

    if (resetNext) {
        current = number;
        resetNext = false;
    } else {
        current = current === "0"
            ? number
            : current + number;
    }

    updateDisplay();
}

function inputDecimal() {
    if (resetNext) {
        current = "0";
        resetNext = false;
    }

    if (!current.includes(".")) {
        current += ".";
    }

    updateDisplay();
}

function chooseOperator(op) {
    if (current === "Error") return;

    if (operator && !resetNext) {
        calculate();
    }

    previous = current;
    operator = op;
    resetNext = true;

    previousDisplay.textContent = previous + " " + op;
}

function calculate() {
    if (operator === null || previous === null) return;

    const a = Number(previous);
    const b = Number(current);
    let result;

    switch (operator) {
        case "+":
            result = a + b;
            break;
        case "-":
            result = a - b;
            break;
        case "*":
            result = a * b;
            break;
        case "/":
            result = b === 0 ? "Error" : a / b;
            break;
    }

    current = result === "Error"
        ? "Error"
        : String(Number(result.toPrecision(12)));

    previous = null;
    operator = null;
    resetNext = true;

    previousDisplay.textContent = "";
    updateDisplay();
}

function clearAll() {
    current = "0";
    previous = null;
    operator = null;
    resetNext = false;

    previousDisplay.textContent = "";
    updateDisplay();
}

function deleteNumber() {
    if (current === "Error" || resetNext) {
        current = "0";
        resetNext = false;
    } else {
        current = current.length > 1
            ? current.slice(0, -1)
            : "0";
    }

    updateDisplay();
}

function percent() {
    if (current === "Error") return;

    current = String(Number(current) / 100);
    updateDisplay();
}

// Event tombol kalkulator
document.querySelector(".buttons").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;

    if (button.dataset.number !== undefined) {
        inputNumber(button.dataset.number);
    }

    if (button.dataset.operator) {
        chooseOperator(button.dataset.operator);
    }

    switch (button.dataset.action) {
        case "clear":
            clearAll();
            break;
        case "delete":
            deleteNumber();
            break;
        case "decimal":
            inputDecimal();
            break;
        case "percent":
            percent();
            break;
        case "equals":
            calculate();
            break;
    }
});
