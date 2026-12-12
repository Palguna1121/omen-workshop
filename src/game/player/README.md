# Motor neon di Workshop

Masuk garasi dari halaman, lalu dekati motor ungu di sebelah kanan. Saat **Naik motor** muncul:

- **Keyboard:** E naik atau turun. W/S gas atau mundur, A/D belok, Shift untuk menambah laju, Spasi untuk mengerem. Tombol panah juga bisa dipakai.
- **Layar sentuh:** ketuk **Naik**. Dorong joystick ke atas untuk gas, ke bawah untuk mundur, dan ke kiri/kanan untuk belok. Tahan diagonal untuk berbelok sambil melaju. Tahan **Rem** untuk berhenti, ketuk **Turun** untuk parkir. Menggeser pandangan tidak membalik arah gas atau mundur.
- **Gamepad standar:** stik kiri untuk berjalan; A saat dekat motor untuk naik atau turun. Saat berkendara, pakai stik kiri atau RT/LT untuk gas/mundur, stik kiri horizontal untuk belok, RB untuk laju ekstra, dan B untuk mengerem.

Kamera mengikuti perjalanan setelah pandangan manual dilepas. Turun saat melaju akan mengerem dahulu. Jika kedua sisi terhalang, mundur sedikit dan coba lagi. Motor tetap di lokasi parkir terakhir selama sesi Workshop, termasuk setelah kembali dari Arcade. Masuk ulang dari awal mengembalikannya ke garasi.

## Pengecekan

Jalankan `node --import tsx --test src/game/player/bike.test.ts` dari akar proyek. Uji ini memuat GLB Omen tanpa men-decode tekstur, mengecek titik kontak saat setir berbelok, menjalankan tabrakan Rapier pada 15 fps dan memeriksa input gamepad simulasi. Cek manual roda, tangan dan lampu dengan memutar kamera saat berhenti; periksa juga mode gerak minim serta volume Efek.

