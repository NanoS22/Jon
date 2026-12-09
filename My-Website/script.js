const KEY = "pengeluaran-v1";
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Muat data dari localStorage
let data = [];
try {
  data = JSON.parse(localStorage.getItem(KEY) || "[]");
  if (!Array.isArray(data)) data = [];
} catch (e) {
  data = [];
}

function simpan() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
}

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const rp = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const now = new Date();
let tahun = now.getFullYear();
let bulan = now.getMonth();

function setTanggal() {
  const t = new Date();
  const bulanIni = t.getFullYear() === tahun && t.getMonth() === bulan;
  $("date").value = `${tahun}-${pad(bulan + 1)}-${bulanIni ? pad(t.getDate()) : "01"}`;
}

function render() {
  $("mon").textContent = BULAN[bulan] + " " + tahun;

  const prefix = `${tahun}-${pad(bulan + 1)}`;
  const items = data
    .filter((d) => d.date.startsWith(prefix))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const total = items.reduce((s, d) => s + d.amt, 0);
  $("total").textContent = rp(total);
  $("cnt").textContent = items.length + " transaksi bulan ini";

  // Rincian per kategori
  const perKat = {};
  items.forEach((d) => (perKat[d.cat] = (perKat[d.cat] || 0) + d.amt));
  const urut = Object.entries(perKat).sort((a, b) => b[1] - a[1]);

  $("cats").innerHTML = urut.length
    ? urut.map(([k, v]) => `
        <div class="row"><span>${esc(k)}</span><span>${rp(v)} · ${Math.round((v / total) * 100)}%</span></div>
        <div class="bar"><i style="width:${(v / total) * 100}%"></i></div>`).join("")
    : '<div class="empty">Belum ada data</div>';

  // Riwayat
  $("list").innerHTML = items.length
    ? items.map((d) => {
        const [, mm, dd] = d.date.split("-");
        return `
        <div class="item">
          <div class="m">
            <div>${esc(d.note || d.cat)}</div>
            <div class="sub">${+dd} ${BULAN[+mm - 1].slice(0, 3)} · ${esc(d.cat)}</div>
          </div>
          <div class="amt">${rp(d.amt)}</div>
          <button class="x" data-id="${d.id}" aria-label="Hapus">✕</button>
        </div>`;
      }).join("")
    : '<div class="empty">Belum ada pengeluaran di bulan ini</div>';
}

// Format titik otomatis saat mengetik nominal
$("amt").addEventListener("input", () => {
  const digits = $("amt").value.replace(/\D/g, "");
  $("amt").value = digits ? Number(digits).toLocaleString("id-ID") : "";
});

// Tambah pengeluaran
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

// Hapus pengeluaran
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

setTanggal();
render();
