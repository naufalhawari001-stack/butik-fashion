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
