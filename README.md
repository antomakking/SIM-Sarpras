# SIM Sarpras — SMK IT Ibnul Qayyim

Sistem Informasi Manajemen Sarana & Prasarana sekolah yang mencakup **seluruh siklus hidup aset**:

| Tahap | Menu | Isi |
|---|---|---|
| Perencanaan & pengadaan | **Pengadaan** | Usulan kebutuhan → persetujuan Kepala Sekolah → pembelian → penerimaan (BAST). Barang yang diterima otomatis masuk Inventaris / stok BHP. |
| Pencatatan | **Inventaris Sarpras**, **Bahan Habis Pakai**, **Perpustakaan** | Kode aset & kode per unit, label QR, kondisi per unit, sumber dana, penyusutan, impor Excel. |
| Pemanfaatan | **Peminjaman**, **Fasilitas dan Ruangan**, **Pindai QR** | Peminjaman barang/ruang, jadwal ruangan, pindai label. |
| Pemeliharaan | **Pemeliharaan** | Tiket servis/perbaikan, jadwal servis berkala, biaya. |
| Pengawasan | **Stok Opname**, **Laporan**, **Log Aktivitas** | Sensus fisik, KIR, Buku Inventaris, laporan PDF/Excel, jejak audit. |
| Penghapusan | **Penghapusan Aset** | Usulan → pemeriksaan tim → persetujuan Kepala Sekolah → Berita Acara; unit otomatis keluar dari inventaris. |

## Cara kerja

Aplikasi terdiri dari **satu server** yang dipasang di salah satu komputer sekolah (atau VPS). Semua guru/staf membuka aplikasi lewat browser di jaringan sekolah, dan **semua melihat data yang sama**.

- Data tersimpan di `data/db.json` di komputer server.
- **Backup otomatis harian** di `data/backups/` (30 hari terakhir).
- Login dengan kata sandi terenkripsi, sesi berlaku 7 hari.
- Perubahan dari pengguna lain muncul otomatis (±8 detik). Jika dua orang mengubah data yang sama bersamaan, perubahan keduanya digabung.

## Instalasi (sekali saja)

1. Pasang **Node.js versi 18 atau lebih baru** dari <https://nodejs.org> (pilih versi LTS).
2. Unduh aplikasi ini (tombol **Code → Download ZIP** di GitHub), lalu ekstrak, misalnya ke `D:\SIM-Sarpras`.
3. Buka terminal/Command Prompt di folder tersebut, lalu jalankan:

   ```bash
   npm install
   npm run build
   npm start
   ```

   Di **Windows** cukup klik dua kali `start-windows.bat`.

4. Terminal akan menampilkan alamat, misalnya:

   ```
   - Komputer ini : http://localhost:3000
   - Jaringan     : http://192.168.1.10:3000
   ```

   Bagikan alamat **Jaringan** kepada guru & staf. Mereka cukup membukanya di browser (komputer atau HP) yang terhubung ke WiFi/LAN sekolah.

> Agar alamat tidak berubah, atur **IP statis** untuk komputer server di router sekolah. Jika Windows Firewall bertanya, pilih **Izinkan akses** untuk Node.js.

## Langkah pertama setelah instalasi

1. Login sebagai `admin@smkit.sch.id`, kata sandi `password123`.
2. **Segera ganti kata sandi** (klik nama Anda di pojok kiri bawah). Semua akun bawaan memakai `password123` dan akan diminta menggantinya.
3. Buka **Pengaturan Sistem**:
   - Lengkapi **identitas sekolah** (NPSN, alamat, kontak) dan **pejabat penandatangan**. Data ini tercetak di kop dan kolom tanda tangan semua laporan.
   - Aplikasi berisi **data contoh** untuk latihan. Bila sudah siap memakai data asli, pilih **Kosongkan seluruh data**, ketik `HAPUS`, lalu jalankan. Akun pengguna tetap ada.
4. Buka **Kelola Pengguna**: sesuaikan akun dan buat akun untuk setiap guru/staf.
5. Masukkan data **Ruangan** terlebih dahulu (menu Fasilitas dan Ruangan), lalu inventaris. Untuk data banyak, gunakan **Inventaris → Unduh Templat → isi → Impor Excel**.

## Peran pengguna

| Peran | Hak utama |
|---|---|
| Super Admin / IT Admin | Semua menu, kelola pengguna, pengaturan, backup/restore |
| Kepala Sekolah | Semua menu, **menyetujui** pengadaan & penghapusan |
| Admin Sarpras | Mengelola seluruh siklus aset |
| Kepala Lab | Mengelola aset lab, peminjaman, pemeliharaan |
| Guru & Staf | Pengajuan peminjaman, pengadaan, pelaporan kerusakan |

## Backup — wajib dilakukan

- Server otomatis menyimpan salinan harian di `data/backups/`.
- Tetap **unduh backup manual minimal seminggu sekali** (Pengaturan Sistem → Unduh Backup Sekarang), lalu simpan di flashdisk atau Google Drive sekolah.
- Untuk memindahkan aplikasi ke komputer lain, salin seluruh folder `data/` atau pulihkan dari file backup.

## Foto sampul halaman login

Letakkan foto sekolah dengan nama `cover-1.jpg`, `cover-2.jpg`, `cover-3.jpg` di folder `public/`, lalu jalankan `npm run build` lagi. Ukuran yang disarankan: lebar 1600 px, ukuran di bawah 500 KB. Bila belum ada foto, halaman login menampilkan latar warna sekolah.

## Pengaturan lanjutan (opsional)

Salin `.env.example` menjadi `.env` atau atur variabel lingkungan berikut:

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port server |
| `DATA_DIR` | `./data` | Lokasi database & backup |
| `SEED_MODE` | `demo` | Isi awal database baru: `demo` atau `empty` |

Agar server berjalan otomatis saat komputer menyala:

- **Windows**: buat shortcut `start-windows.bat` di folder *Startup* (`Win+R` → `shell:startup`).
- **Linux**: gunakan `pm2` (`npm i -g pm2 && pm2 start dist-server/index.cjs --name sim-sarpras && pm2 save && pm2 startup`).

## Pengembangan

```bash
npm run dev        # server API (3000) + Vite dengan hot reload (5173)
npm run dev:demo   # hanya frontend, data di localStorage browser (mode demo)
npm run lint       # pemeriksaan TypeScript
npm run build      # build frontend (dist/) + server (dist-server/)
```

Struktur kode:

```
server/            API Express: autentikasi, data, log, backup
src/store/         sinkronisasi data klien ⇄ server, data awal, model pengadaan/penghapusan
src/pages/         halaman aplikasi
src/utils/         ekspor PDF/Excel, impor Excel
```
