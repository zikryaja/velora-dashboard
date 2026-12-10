# Velora Dashboard

Frontend staf dengan React, Vite, TypeScript, dan Tailwind CSS. Buka `/login` setelah API dan database demo aktif. Role dari API menentukan halaman `/admin/dashboard`, `/manager/dashboard`, atau `/reception/dashboard`. Dashboard Admin memakai total bulan berjalan, Manager memakai filter hari dengan tren tujuh hari, dan Resepsionis melihat kedatangan/keberangkatan serta aksi cepat. KPI, tren, okupansi, daftar, dan aktivitas berasal dari API.

Tampilan dashboard menggunakan tema gelap charcoal dengan aksen gold. Login tetap memakai panel terang ivory dan foto ilustrasi hotel di sisi kiri, sesuai rancangan Velora. Foto `public/velora-dusk.jpg` adalah ilustrasi arsitektur hotel fiktif, bukan foto properti nyata.

Setelah login, buka **Master Kamar**. Admin dapat menambah, mengedit, dan menonaktifkan kamar atau tipe kamar serta mengelola galeri foto tipe kamar. Upload JPEG/PNG/WebP diproses API menjadi WebP; setiap foto memerlukan teks alternatif Indonesia dan Inggris. Manager dan Resepsionis dapat melihat daftar. Tipe aktif yang dipublikasikan tampil di API katalog publik.

Admin dan Resepsionis dapat membuka **Booking baru** untuk membuat reservasi walk-in. Form meminta quote ke API, lalu mengirim nama/kontak tamu dan pilihan bayar di hotel. Nomor kamar dialokasikan backend. Jika koneksi terputus saat menyimpan, ulangi tombol yang sama agar permintaan memakai idempotency key yang sama; jangan buat reservasi baru sebelum status permintaan pertama jelas.

Menu **Tamu** tersedia untuk Admin dan Resepsionis: cari nama, lihat kontak serta histori reservasi, dan edit data tamu. Admin juga dapat meminta anonimisasi untuk tamu tanpa histori reservasi; API menolak perubahan bila ada histori dan meminta peninjauan kebijakan retensi. Manager tidak mendapat akses ke PII tamu.

Menu **Booking** menampilkan reservasi per tanggal dan menyediakan detail, ledger, pembayaran manual, verifikasi transfer, check-in/out, pembatalan, no-show, serta unduh PDF invoice. Manager hanya mendapat tampilan baca; API tetap memeriksa izin dan status terbaru. Check-in hanya aktif setelah identitas tamu dikonfirmasi dan semua kamar berstatus siap.

Admin dan Manager dapat membuka **Laporan** untuk operasional harian, booking, pendapatan, okupansi, dan performa kamar. Rentang tanggal harus inklusif maksimal 366 hari. PDF/Excel tersedia untuk empat laporan pertama dan dihasilkan API.

Admin dapat membuka **Kelola Website** untuk menyimpan draf judul dan isi dalam bahasa Indonesia dan Inggris, lalu menerbitkan draf tersimpan. API publik menyediakan hasilnya di `/api/v1/public/site`.

Admin dapat mereset kata sandi staf melalui **Pengguna**. Akun baru dan akun yang direset menggunakan kata sandi sementara minimal 12 karakter dan langsung diminta menggantinya saat login. Setelah tersimpan, staf masuk kembali dengan kata sandi baru.

Admin juga mengelola daftar fasilitas pada **Fasilitas**, termasuk deskripsi bilingual, urutan, status publikasi, dan foto. Website hanya menerima fasilitas aktif yang diterbitkan.

Admin dapat mengubah nama hotel dan kebijakan operasional di **Pengaturan**. Perubahan kebijakan memakai nomor versi agar perubahan bersamaan ditolak dan harus dimuat ulang; audit log mencatat perubahan. Status gateway ditampilkan, tetapi tidak dapat diaktifkan dari dashboard demo. **Audit log** menyediakan filter tanggal, aksi, dan jenis entitas tanpa menampilkan metadata atau isi PII.

Di **Kelola Website**, Admin bisa menambahkan atau mengganti satu foto per bagian CMS bersama teks alternatif per bahasa. Foto baru dan draf disimpan terpisah sampai draf dipublikasikan.

Gunakan Node.js 24 LTS. Jalankan dari folder repo ini.

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd run build
npm.cmd run dev
```

Buka `http://localhost:5173`. Proxy Vite meneruskan `/api` ke Velora API di `http://127.0.0.1:3000`.
