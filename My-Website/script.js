const KEY = "pengeluaran-v1"; // kunci tetap sama agar data lama tetap terbaca
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const KAT = {
  out: ["Makan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Lainnya"],
  in: ["Gaji", "Bonus", "Usaha", "Investasi", "Hadiah", "Lainnya"],
};
const REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Muat data dari localStorage
let data = [];
try {
  data = JSON.parse(localStorage.getItem(KEY) || "[]");
  if (!Array.isArray(data)) data = [];
} catch (e) {
  data = [];
}
// Data lama belum punya jenis → dianggap pengeluaran
data.forEach((d) => { if (d.type !== "in") d.type = "out"; });

function simpan() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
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
  jenis = j;
  $("t-out").classList.toggle("on", j === "out");
  $("t-in").classList.toggle("on", j === "in");
  $("seg").classList.toggle("in", j === "in");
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
  });
  simpan();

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
    simpan();
    render();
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

setJenis("out");
setTanggal();
render();
