# Atelier Sora — butik-fashion
Website butik demo yang orisinal, dengan runway interaktif berbasis CSS dan Vanilla JavaScript; katalog, favorit, keranjang, dan pemesanan melalui WhatsApp; serta CMS visual dengan preview draft dan pustaka media.

## Deployment saat ini
- Website: https://butik-fashion.naufalhawari001.workers.dev/
- Admin: https://butik-fashion.naufalhawari001.workers.dev/admin
- Cloudflare Worker: butik-fashion
- D1: butik-fashion-db
- R2: butik-fashion-media (Standard, private bucket; hanya gambar yang diakses melalui /media)
- Deployment produksi otomatis melalui Cloudflare Workers Builds saat perubahan masuk ke branch `main`. Neon tidak digunakan.

CMS menggunakan kunci admin acak panjang, hanya hash SHA-256 disimpan dalam secret Worker. Session disimpan sebagai hash di D1, cookie HttpOnly/Secure/SameSite Strict; percobaan login dibatasi. Jangan masukkan kunci admin asli ke Git. Untuk mengganti kunci admin, buat kunci acak baru dan ganti secret ADMIN_KEY_HASH dengan SHA-256 dari kunci baru; hapus session lama (DELETE FROM sessions menggunakan D1 bila rotasi). Tidak ada akun customer, pembayaran, atau reservasi stok otomatis. Stok berupa jumlah per produk, warna satu per produk, ukuran dipilih pengguna. Checkout menyalin pesan jika WhatsApp belum dikonfigurasi. Tidak ada pesanan riil atau pembayaran demo. Atur nomor WhatsApp melalui CMS sebelum digunakan.

## Struktur
- public/: frontend dan dashboard CMS
- src/worker.mjs: API, autentikasi, D1 dan R2
- src/assets.mjs: hasil build aset teks (di-generate dari public/)
- media/: delapan gambar orisinal demo yang dihasilkan khusus proyek
- schema.sql dan seed.json: skema dan data awal
- scripts/deploy.mjs: deployment via Cloudflare API
- tests/api.mjs: pengujian handler dengan mock database lokal
- tests/browser.cjs: skenario pengujian browser (memerlukan Playwright dan Chromium terpasang)
- .github/workflows/deploy.yml: CI test otomatis; deployment GitHub Actions opsional

## Penggunaan developer
Gunakan Node 24. npm run build menghasilkan src/assets.mjs. npm test menjalankan tes API dengan database SQLite in-memory, tanpa efek pada data produksi. npm run dev memulai mock server lokal; token test-only-not-production hanya untuk mock server.

## Integrasi GitHub dan Cloudflare Workers Builds
Repository: https://github.com/naufalhawari001-stack/butik-fashion

Worker Cloudflare `butik-fashion` sudah dihubungkan ke repository melalui Settings > Builds > Connect to Git. Konfigurasi: branch produksi `main`, root directory `/`, build command `npm test`, deploy command `npm run deploy`, Node.js 24 (`NODE_VERSION=24`), dan preview branch nonaktif. Setiap push ke `main` memicu build baru; deployment dijalankan setelah pengujian berhasil. Gunakan API token dengan cakupan minimum untuk Worker ini; token tidak disimpan di source code. Jika konfigurasi meminta account ID, gunakan akun Cloudflare pemilik Worker.

Script deploy hanya mengunggah kode ke Worker yang ada, memeriksa binding DB, MEDIA dan ADMIN_KEY_HASH sebelum dan sesudah upload, dan mempertahankan binding yang ada dengan keep_bindings. Tidak menghapus/membuat ulang database, bucket, secrets, atau routes. Gambar demo sudah ada di R2, dan media baru dikelola CMS. Jangan menyimpan API token, kunci admin, atau hash kunci admin ke Git.

CI pada GitHub Actions berjalan setiap push main dan pull request. Jika memilih GitHub Actions sebagai alternatif deploy, set repository variable `DEPLOY_VIA_GITHUB_ACTIONS=true` dan secret `CLOUDFLARE_API_TOKEN` yang berizin edit Worker. Set variable `CLOUDFLARE_ACCOUNT_ID` jika diperlukan. Gunakan hanya satu metode deploy (native Workers Builds atau GitHub Actions). Pastikan branch main hanya menerima perubahan yang dipercaya, terutama karena repository public.

Perhatikan kuota Workers, Builds, D1 dan R2. Tidak ada upgrade paket yang dibutuhkan untuk konfigurasi ini.

## Verifikasi
Handler lokal: login/logout, CSRF, penolakan auth, validasi input, revisi, read katalog, 8 media, upload. Produksi: API /api/health, semua gambar HTTP 200, akses admin anonim 401, login berhasil, simpan konten tanpa perubahan, logout, browser desktop navigasi runway, sinkron produk, detail dan tas. Verifikasi mobile fisik dan tampilan browser otomatis belum selesai (Chromium lokal tidak tersedia). Website belum dihubungkan ke domain brand sendiri.


## SEO & domain
Buka CMS → **SEO & domain** untuk metadata beranda, koleksi dan cerita, preview sosial, pengaturan indexing, verifikasi Search Console dan logo Schema.org. Pada setiap produk, buka **SEO produk & link berbagi** untuk judul, deskripsi, slug, alt text, OG image dan noindex. Koleksi runway punya alt text foto model. Perubahan baru berlaku setelah Simpan & terbitkan.

URL publik: `/`, `/koleksi`, `/cerita`, `/produk/<id>/<slug>`. Link produk menggunakan ID permanen; link slug lama dialihkan 301 ke slug terbit terbaru. Worker merender metadata dan konten HTML dari D1, tanpa JavaScript dan tanpa migrasi database. Sitemap `/sitemap.xml` otomatis mengecualikan halaman noindex; `robots.txt` menunjuk sitemap. Admin dan draft preview noindex. Schema JSON-LD menggunakan harga, stok, foto, nama dan data yang diterbitkan (tanpa rating buatan).

Setelah domain dibeli: (1) hubungkan domain ke Worker yang ada lewat Cloudflare Domains & Routes, (2) pastikan HTTPS domain benar-benar dapat dibuka, (3) masukkan hostname domain di CMS, aktifkan sebagai canonical dan jika dikehendaki aktifkan redirect 301 dari hostname workers.dev lama, lalu terbitkan. (4) Verifikasi properti Search Console melalui DNS TXT atau tag HTML (URL-prefix), lalu submit sitemap domain baru. CMS tidak mengubah DNS atau mendaftarkan domain secara otomatis. Jangan aktifkan canonical/redirect sebelum domain berfungsi. Jika perlu, matikan redirect/domain aktif dari CMS di URL admin lama. SEO memakai origin permintaan selama domain belum diaktifkan.


## Performa desktop & HP
- Buka **SEO & domain → Tes performa desktop & HP** untuk pengukuran lokal pada viewport 1280 × 800 dan 390 × 844. Probe hanya dimuat dengan parameter `perf=1`, tidak mengirim data eksternal, tidak menyimpan hasil, dan halaman pemeriksaan diberi noindex. Hasil lab dan interval frame bukan data CrUX atau skor Lighthouse.
- HTML memakai data katalog publik yang sama dengan render server sehingga frontend tidak perlu melakukan permintaan API katalog kedua. Foto model aktif dan tetangga diprioritaskan; look tersembunyi dimuat saat mendekati area runway. Halaman lain tidak mengunduh model. Foto asli di R2 tidak diubah.
- Proyeksi identik dengan rumus runway sebelumnya; posisi dan skala memakai transform dan ukuran lapisan tetap selama animasi. Uji matematika membandingkan 3.780 kombinasi viewport, progress, jumlah look, dan rasio gambar.
- Aset JS/CSS memakai hash versi, cache immutable dan ETag; gambar publik dari R2 menggunakan cache edge dan revalidasi ETag. HTML, API katalog, dan CMS tetap tidak dicache agar publikasi terlihat segera. Foto baru dapat dioptimasi sebelum unggah; format dan alpha dipertahankan jika hasil lebih kecil.

### Respons interaksi dan pembelian
- Event panah, geser, roda dan keyboard hanya memperbarui target gerak. Foto model dimuat saat memasuki area runway, kartu produk ditukar setelah frame gerak, dan lapisan foto yang terlihat siap dikomposisi. Kecepatan, perspektif, opacity, blur dan dukungan reduced-motion tetap mengikuti pengaturan.
- Tes performa mencatat INP lab berdasarkan interaction ID, durasi input/processing/presentation dan long task. Nilai ≤16 ms adalah batas pengamatan, bukan nilai sintetis. Buka tautan tes tanpa iframe untuk menguji browser/perangkat langsung. Data field persentil ke-75 harus diverifikasi melalui data pengguna aktual dan tidak dijamin oleh satu tes lab.
- Pelanggan memilih ukuran dan jumlah, melihat subtotal, lalu **Pesan via WhatsApp** langsung tanpa wajib memakai tas. Isi nomor WhatsApp di CMS → Pengaturan dan terbitkan; selama nomor kosong, tersedia salin rincian (bukan checkout pembayaran). Tas multi-produk tetap tersedia. Pesan WhatsApp berupa draft untuk disetujui dan dikirim pelanggan; stok dan ongkir dikonfirmasi butik.

Nama butik, tagline/nama grup, WhatsApp internasional, dan alamat lengkap dapat diubah di CMS → Pengaturan website. Alamat dan nomor kontak ditampilkan di footer dan metadata organisasi; transaksi WhatsApp menggunakan nomor yang dipublikasikan.

### Uji INP browser (opsional)

Jalankan `npm run dev` dan, dari terminal lain dengan Playwright/Chromium tersedia, `npm run test:inp`. Uji membuka tiga sesi baru per viewport (desktop 1366 × 900 dan HP 390 × 844, CPU HP 4×), melakukan navigasi runway, pembelian preview, perubahan jumlah dan pencarian. Uji berhenti jika INP lab >200 ms, CLS >0,1, browser mengalami cadence frame yang terlalu lambat, atau ada regresi UI. Untuk website produksi, gunakan `BASE_URL=https://butik-fashion.naufalhawari001.workers.dev npm run test:inp`. Opsi: `INP_TRIALS`, `MOBILE_CPU_THROTTLE`, `PLAYWRIGHT_PATH`, `CHROMIUM_EXECUTABLE`. Tidak memasang tracker, mengirim WhatsApp, atau menyimpan pesanan dari mode perf. Hasil lab bukan pengganti CrUX/p75 perangkat pengguna nyata.

## Monitoring Core Web Vitals pengunjung nyata (RUM)

- CMS → **Monitoring CWV** (`/admin/vitals`), hanya untuk sesi admin. Tersedia estimasi p75 LCP/INP/CLS menurut perangkat desktop atau HP/tablet, filter 7/28 hari dan jenis halaman, jumlah sampel, tren harian, dan refresh otomatis setiap 5 menit saat tab aktif. Status kualitas ditampilkan setelah minimal 20 sampel **per metrik**. Data ini bukan skor Lighthouse atau data resmi Google CrUX.
- Pengukuran memakai library resmi Google `web-vitals@6.2.3` (Apache-2.0, dipin dan dihosting sendiri). Skrip tambahan async berprioritas rendah dan cache immutable; tidak memblokir checkout atau animasi. Satu laporan ringkas saat dokumen pertama kali tersembunyi, atau pagehide; tidak ada polling maupun pengiriman ulang. BFCache restore diperlakukan sebagai navigasi baru. Tidak ada identitas, IP, URL lengkap, cookie tracking, atau tindakan pelanggan yang disimpan. Mode preview/perf, bot yang terdeteksi, webdriver, iframe, DNT/GPC tidak diikutkan. INP yang tidak terukur tidak dihitung sebagai nol.
- Agregat histogram di D1 dibatasi hingga 1.000 laporan diterima per hari (WIB), maksimum 280 baris tetap dalam ring 35 hari. Bucket konservatif mempertahankan batas status CWV dan menghemat ruang; angka p75 adalah estimasi batas atas. Batas sampel dapat membuat data kurang representatif. Tidak ada layanan atau paket berbayar baru; penggunaan tetap mengikuti kuota akun Cloudflare (satu permintaan skrip yang dapat dicache dan maksimal satu beacon per navigasi, satu upsert per laporan yang diterima).
- Pemasangan pertama di database lama: jalankan `migrations/001-core-web-vitals.sql` pada database D1 yang terikat sebagai DB **sebelum** deploy; migrasi idempoten dan tidak mengubah data katalog. Instalasi baru sudah mencakup tabel di `schema.sql`. `npm test` memeriksa migrasi, agregasi, otentikasi, validasi laporan, filter privasi, batas harian dan retensi. Data uji hanya memakai database lokal.
