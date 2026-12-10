const KEY = "pengeluaran-v1"; // kunci tetap sama agar data lama tetap terbaca
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const KAT = {
  out: ["Makan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Lainnya"],
  in: ["Gaji", "Bonus", "Usaha", "Investasi", "Hadiah", "Lainnya"],
};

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

function setTanggal() {
  const t = new Date();
  const bulanIni = t.getFullYear() === tahun && t.getMonth() === bulan;
  $("date").value = `${tahun}-${pad(bulan + 1)}-${bulanIni ? pad(t.getDate()) : "01"}`;
}

function setJenis(j) {
  jenis = j;
  $("t-out").classList.toggle("on", j === "out");
  $("t-in").classList.toggle("on", j === "in");
  $("cat").innerHTML = KAT[j].map((k) => `<option>${k}</option>`).join("");
  $("add").textContent = j === "in" ? "Tambah pemasukan" : "Tambah pengeluaran";
}

function blokKategori(items, tipe, label) {
  const sub = items.filter((d) => d.type === tipe);
  if (!sub.length) return "";
  const total = sub.reduce((s, d) => s + d.amt, 0);
  const per = {};
  sub.forEach((d) => (per[d.cat] = (per[d.cat] || 0) + d.amt));
  const rows = Object.entries(per).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
      <div class="row"><span>${esc(k)}</span><span>${rp(v)} · ${Math.round((v / total) * 100)}%</span></div>
      <div class="bar ${tipe}"><i style="width:${(v / total) * 100}%"></i></div>`).join("");
  return `<div class="grp">${label}</div>${rows}`;
}

function render() {
  $("mon").textContent = BULAN[bulan] + " " + tahun;

  const prefix = `${tahun}-${pad(bulan + 1)}`;
  const items = data
    .filter((d) => d.date.startsWith(prefix))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const masuk = items.filter((d) => d.type === "in").reduce((s, d) => s + d.amt, 0);
  const keluar = items.filter((d) => d.type === "out").reduce((s, d) => s + d.amt, 0);
  const saldo = masuk - keluar;

  $("total").textContent = rp(saldo);
  $("total").classList.toggle("neg", saldo < 0);
  $("tin").textContent = rp(masuk);
  $("tout").textContent = rp(keluar);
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
        <div class="item">
          <div class="m">
            <div>${esc(d.note || d.cat)}</div>
            <div class="sub">${+dd} ${BULAN[+mm - 1].slice(0, 3)} · ${esc(d.cat)}</div>
          </div>
          <div class="amt ${masukItem ? "in" : ""}">${masukItem ? "+" : "-"}${rp(d.amt)}</div>
          <button class="x" data-id="${d.id}" aria-label="Hapus">✕</button>
        </div>`;
      }).join("")
    : '<div class="empty">Belum ada transaksi di bulan ini</div>';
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
    return;
  }
  $("err").textContent = "";

  data.push({
    id: Date.now(),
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
  tahun = +yy;
  bulan = +mm - 1;
  render();
};

// Hapus transaksi
$("list").onclick = (e) => {
  const btn = e.target.closest(".x");
  if (!btn) return;

  const id = +btn.dataset.id;
  const item = data.find((d) => d.id === id);
  const nama = item ? (item.note || item.cat) + " (" + rp(item.amt) + ")" : "catatan ini";

  if (!confirm("Hapus " + nama + "?")) return;

  data = data.filter((d) => d.id !== id);
  simpan();
  render();
};

// Ganti bulan
$("prev").onclick = () => {
  bulan--;
  if (bulan < 0) { bulan = 11; tahun--; }
  setTanggal();
  render();
};
$("next").onclick = () => {
  bulan++;
  if (bulan > 11) { bulan = 0; tahun++; }
  setTanggal();
  render();
};

setJenis("out");
setTanggal();
render();
