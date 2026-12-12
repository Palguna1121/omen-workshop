# Validasi MVP — 8 Oktober 2026

## Diagnosis lag, Pantai Bara, dan Pak Ranu — 13 Desember 2026

- **Biaya draw, bukan sekadar jumlah segitiga.** Pada isi layar yang sama di Brave, isolasi Ringan menunjukkan 61 panggilan gambar besar (~142 ribu segitiga) sekitar 16,5 ms; 243 panggilan kecil (~17,5 ribu segitiga) masih memerlukan sekitar 34,1 ms. Angka ini adalah uji isolasi, bukan FPS rilis. Desain render tetap menolak objek di luar pandangan dan menyatukan benda statis yang kompatibel per zona.
- **Rute pembanding produksi, Brave desktop 1597×702, 8,3 detik.** Standar awal 448–451 draw median, 74–102 frame, p50 81,4–91 ms, p95 107,8–306,8 ms. Kandidat final 175 draw median, 157 frame, p50 52,3 ms, p95 70,3 ms. Ringan awal 240–243 draw median, 200–235 frame, p50 34,6–38,5 ms, p95 53,4–63,3 ms; kandidat final 99 draw, 325 frame, p50 25,1 ms dan p95 37,4 ms. Posisi kamera dan rute sama; DPR aktual tetap mengikuti batas adaptif. Standar belum mencapai 60 FPS di Brave pada tes ini. Bayangan tetap aktif sesuai preset, 4K masih opsional; Standar memakai anti-alias yang lebih ringan. Simulasi tetap 60 Hz, mengejar maksimal 8 langkah setelah jeda panjang.
- **Kompositor HUD.** Uji A/B/B/A pada pandangan Standar yang sama: blur di atas kanvas bergerak memerlukan 83,7–83,8 ms, dibanding 75,7–76,4 ms tanpa blur. Saat bermain, HUD kini berwarna solid dan tidak membaca ulang latar 3D; tata letak dan kontrol tidak berubah.
- **Unggah relief.** Pada tes terkontrol Chromium/Vulkan dengan respons atlas terlambat saat tombol jalan ditahan, unggah 4096² memblokir panggilan WebGL ~106 ms dan celah frame mencapai 233 ms di build sebelumnya. Kandidat menunda unggah sampai aman, mempertahankan atlas lama selama pergantian tier, dan tidak membaca atlas ketika kontribusinya sudah hilang. Ini menghindari unggah 4K di tengah input, bukan menghilangkan biaya unggah itu sendiri.
- **Pantai.** Material air menggunakan satu render permukaan: pilihan cerah tetap senja hangat, sedangkan saat petir sorotan dingin, ombak, buih, dan semprotan diperjelas. Karang lepas pantai tetap satu batch, 8.546 segitiga penuh dan 6.165 Ringan; tes lintasan kamera, kapal, dan lubang karang lolos. Fase pancing dan hadiah tidak diubah. Build gabungan Pantai lolos di Chromium desktop: kedai → inspeksi Pak Ranu/kios → Petir dan Cerah → naik perahu → sentak/gulung → tangkap/jual → merapat → Arcade. p95 rute dayung dan lempar 16,7 ms pada viewport 1280×800. Emulasi sentuh Ringan lolos pada 390×844, sekitar 30 FPS saat bergerak (292×633 buffer); belum ada uji HP fisik.
- **Pak Ranu.** Menoleh dan menyapa pelanggan, mengangguk/berkedip, lalu memegang dan memutar gulungan pancing. Gerakan dibatasi oleh jarak dan visibilitas, menghormati Kurangi Gerakan, memakai batch kios yang sama, dan tidak mengubah isi inventaris. Inspeksi desktop dan emulasi HP terverifikasi.

## Workshop, motor, HUD dan sandar haluan — 13 Desember 2026

- Rute Workshop produksi di Chromium/Vulkan pada Radeon 780M (1280×800, Standar, DPR 1): FPS stabil sekitar 60 pada kedua build, p95 16,7 ms. Median panggilan gambar 459 → 427 pada rute halaman → garasi → putar kamera → halaman. Setelah pengaturan terbuka, jumlah draw tambahan dalam 600 ms turun dari 18.404 ke 0; render kembali saat panel ditutup.
- Rute pembanding Brave 390×844 dalam emulasi Ringan: p95 antar gambar 49,5 → 36,7 ms. Hasil desktop Brave tidak menunjukkan kenaikan FPS; penjadwalan browser sendiri bervariasi. Ini bukan uji HP fisik.
- Preset Tinggi berhasil mengunduh atlas relief 4096² di desktop. Emulasi HP Ringan tidak mengunduh atlas tambahan. Mode tekstur dan resolusi render dipisahkan; pilihan 4K tidak mengubah resolusi kanvas.
- Alur desktop dan sentuh: naik Motor neon, mempercepat, mengerem, turun dan parkir di titik baru. Workshop juga memulihkan motor yang diparkir saat kembali dari Arcade. Pada HUD, pengaturan tersimpan setelah muat ulang dan kontrol tetap bisa dipakai dengan dua jari pada 390×844, 320×660, dan 740×360.
- Pantai Bara: balik dari laut, melambat dengan haluan menghadap dermaga, menyimpan dayung, berjalan menyeberang ke dermaga, jeda/lanjut, naik lagi dari haluan, dan berputar sebelum berangkat. Alur mouse dan sentuh diuji di Chrome.

## Pantai Bara, Operasi Bayangan, Turbo Tabrak — 12 Desember 2026

- **Metode kelancaran:** build produksi lokal, viewport 1280×800 DPR 1, preset Ringan, jalan dari spawn ke garasi lalu belok kamera sambil bergerak dan kembali. Catat selang waktu antar frame yang menggambar (RAF, bukan durasi GPU murni). Tidak mengganti persistensi pengaturan pemain.
- **Baseline jalan/putar:** Radeon 780M Vulkan p95 16,8 ms, draw median 214. Stress test SwiftShader p95 466,7 ms, draw median 232. Pada build perbaikan awal: Radeon p95 16,8 ms, draw median 205; SwiftShader p95 50,1 ms, draw median 188. Uji ulang preview final: SwiftShader median 33,3 ms, p95 50,1 ms, draw median 186, tanpa error halaman. SwiftShader adalah renderer CPU, bukan representasi FPS HP fisik. Tampilan jalur CPU lebih lembut; mode Standar/Tinggi tetap memakai material lengkap.
- **Workshop:** material dan kehijauan terdekat dipertahankan, dedaunan/efek yang tidak terlihat tidak dikirim, serta minimap dan komposit HUD dibatasi pada Ringan. Doorway culling dan jalur Rapier tetap diuji terpisah.
- **Arcade:** Spike fiksi dan tiga reaksi benturan; efek musik/SFX dirancang secara prosedural melalui Web Audio. Kart punya tangki NOS awal 5 detik melalui Shift/tombol sentuh dan Pulse terpisah.
- **Verifikasi:** lint, build produksi dan 58 tes lulus. Chrome Vulkan desktop dan emulasi sentuh menuntaskan campfire → kedai → lempar/sentak/gulung → jual hasil → beli umpan → kembali ke Workshop, tanpa error JavaScript atau request gagal. Arcade juga diuji desktop dan sentuh. Belum diuji di HP fisik.
- **Pantai:** dimuat dari Peta Workshop atau layar awal, dengan kanvas dan aset per zona. Tingkat kesulitan ikan dibedakan lewat zona tegangan bergerak, joran/umpan berbeda, dan koleksi lokal. Mata uang kerang murni dalam game; umpan Roti Laut gratis dan tidak habis.

## Arcade Senja dan optimasi render — 12 Desember 2026

- **Buka arena:** dari layar Masuk pilih Arcade Senja, atau buka ikon gamepad / tekan G saat bermain. Lintas Senja dan Bumper Senja memakai chunk terpisah. Kanvas dan physics workshop dibongkar saat masuk Arcade; posisi, kamera, dan kristal dipulihkan saat kembali.
- **Render:** bounding box per kelompok dan sel instancing mengikuti frustum kamera. Garasi hanya mengirim geometri di sisi seberang yang bisa terlihat melalui pintu, dengan margin di ambang. Collider, lampu, dan kamera bayangan tidak ikut dimatikan.
- **Aset:** 2 GLB runtime utama 3.812.684 → 2.123.296 byte, turun 44,3%. Rig Omen, tujuh klip, JPEG 2048², dan 37 model kit tetap dipakai. Bobot jubah runtime diperbaiki agar tidak menembus badan pada pose yang diuji; model sumber tidak diubah. Gambar dunia dirapikan lewat material bersama, detail tekstur prosedural, dan poster 3D Arcade.
- **Metode:** bandingkan draw calls median melalui WebGL di Chrome Vulkan pada Radeon 780M. Desktop 1280×800 kualitas Standar; mode sentuh emulasi 390×844 kualitas Ringan. Ukur dari spawn dan setelah masuk garasi dengan input asli. FPS 60 pada perangkat ini dibatasi VSync dan bukan hasil uji Android/iOS fisik.
- **Hasil Chrome:** 750 → 510 draw calls median dari spawn desktop; 624 → 444 saat masuk garasi. Pada viewport sentuh Ringan, spawn 443 → 239. Versi live dan preview keduanya mencapai batas 60 fps pada Radeon 780M di sampel tersebut. Angka ini mencakup pass WebGL, bukan sekadar jumlah objek.
- **Interaksi browser:** W/joystick menuju garasi, G/ikon untuk buka Arcade, Runner mulai/kanan/jeda/lanjut, Kart mulai/gas/jeda/lanjut, balik ke posisi awal di dalam garasi. Kamera portrait diperlebar untuk menjaga pemain terbaca di lajur luar.
- **Dependensi:** Next.js dan konfigurasi ESLint dinaikkan dari 16.4.0 ke patch 16.4.6 setelah peringatan keamanan. Aturan Turbopack khusus Tailwind dibatasi ke globals.css agar CSS Modules kedua arena dimuat dengan benar.

## Persiapan deploy — 17 Oktober 2026

- `public/models/omen/` (135 MB: master 54 + 45 MB, video WhatsApp 8 MB, sumber animasi) dipindah ke `assets-src/omen/` (gitignored) dan dikeluarkan dari index git; riwayat lama tidak diubah sesuai keputusan pemilik. `npm run prepare:character` dari lokasi baru menghasilkan `omen-character.glb` dengan SHA-256 identik. `public/` kini 3,7 MB.
- Open Graph & Twitter card: tag `og:*`/`twitter:*` lengkap dengan gambar 1200 × 630 dan alt; `theme-color` #140c22. URL absolut memakai `SITE_URL` atau domain produksi Vercel.
- Loading bertahap (mesin 3D → Omen & dunia → menyalakan lentera) dengan progres nyata bila tersedia; `<Preload all />` mengompilasi shader sebelum hero. Uji cache dingin: kedua GLB diunduh sekali via `<link rel="preload">` (karakter 2,2 MB transfer, kit 157 KB), tidak ada peringatan preload tak terpakai.

## Widget, peta, kunci kursor, pengaturan — 17 Oktober 2026

- `npm run typecheck`, `npm run lint`, `npm run build`: lolos. `npm run test`: 15/15 lolos (ditambah validasi pengaturan: data rusak, preset → kustom, deteksi perangkat tidak menyimpan).
- Chrome headless + GPU (produksi, 1440 × 900): widget kiri/kanan atas, minimap, peta besar via Tab (buka/tutup), panel pengaturan via Esc, preset Ringan + slider resolusi lewat panah keyboard + saklar FPS tersimpan dan langsung berlaku (chip 60 FPS). Emulasi iPhone 14: tanpa overflow, panel responsif.
- Kunci kursor tidak bisa diverifikasi otomatis: headless menolak pointer lock (`WrongDocumentError`) dan jendela headed otomasi di Wayland kehilangan fokus OS (`document.hasFocus() === false`). Jalur gagal (toast petunjuk) terverifikasi. Perlu dicoba manual: M untuk kunci/lepas, Alt (bisa ditolak Chrome karena modifier tunggal bukan gestur), Esc melepas tanpa membuka pengaturan.

## Workshop Omen tanpa portfolio — 17 Oktober 2026

- Halaman `/portfolio`, `/projects`, `/about`, `/experience` dan data portfolio dihapus; build hanya berisi `/` dan 404 (`/portfolio` → 404). Nama pemilik dihapus dari UI dan metadata.
- `npm run typecheck`, `npm run lint`, `npm run build`: lolos. `npm run test`: 12/12 lolos (spot per lantai, radius, kristal, toggle, ketukan).
- Uji produksi (Chrome headless + GPU Radeon 780M, 1440 × 900): hero → Masuk (suara menyala) → lewati intro → duduk di sofa → berdiri → duduk di kursi gaming (monitor menyala) → workbench (hologram, printer, percikan) → motor (lampu & getar) → portal ke atap → ketuk pintu dua kali → ambil kristal teras (toast, counter 01/08, tersimpan setelah reload) → kucing bangun → menu kristal. 60 fps di hero dan interior pada kualitas Standar.
- Bug yang ditemukan dan diperbaiki saat uji: tombol gerak hilang saat berdiri (Controller mengosongkan input ketika status duduk berubah), kristal teras di luar jangkauan, kucing lonjong karena animasi napas menimpa skala dasar, marker HTML menabrak header.
- Emulasi iPhone 14: hero tanpa overflow, overlay gradien diperkuat agar teks terbaca.
- Audio tidak bisa didengar di headless; yang diverifikasi adalah AudioContext berjalan (tombol berubah "Suara nyala") dan tidak ada error.

## Dunia sunset — 16 Oktober 2026

- `npm run typecheck`, `npm run lint`, `npm run build`: lolos. `npm run test`: 11/11 lolos (tes proximity diperbarui ke posisi stasiun baru, ditambah titik spawn halaman).
- Uji Chrome headless dengan GPU (ANGLE Vulkan, AMD Radeon 780M iGPU), server produksi port 3111, 1440 × 900 DPR 1, kualitas Standar: 60 fps di welcome, intro, halaman, dan interior. Kualitas Tinggi (N8AO) turun ke ~51 fps di interior, karena itu AO opsional.
- Emulasi iPhone 14 (390 × 844): 60 fps di GPU desktop (bukan angka perangkat nyata), tanpa overflow horizontal, kontrol sentuh bertema dusk, FOV portrait melebar.
- Chrome headless tanpa GPU (SwiftShader) hanya ~1,4 fps; GSAP lag smoothing membuat intro tampak berhenti di sana. Ini batas renderer CPU, bukan perangkat dengan GPU.
- Alur diuji: loading → welcome → intro 4 shot → halaman; jalan ke interior (W), marker + prompt E stasiun Keahlian muncul; jalan ke tangga rumah lalu naik ke teras (ramp collider); kamera tidak menembus dinding/plafon (raycast Rapier).
- Bloom + MSAA composer (multisampling 4) menghasilkan layar kosong di three r186 + postprocessing 6.39.5; composer memakai multisampling 0 + SMAA.
- Aset dunia: `public/models/world/kit.glb` 282.184 byte (37 prop). Tidak ada request CDN; decoder meshopt dibundel.
- Watcher `next dev` sempat tidak memuat ulang `src/app/globals.css`; menyentuh `layout.tsx` memaksa kompilasi ulang. Build produksi tidak terpengaruh.

## Pemeriksaan akhir

- `npm run build`: lolos, Next.js 16.4.0; homepage dan semua halaman portfolio diprerender.
- `npm run typecheck`: lolos.
- `npm run lint`: lolos, tanpa error/warning ESLint.
- `npm run test`: 11 tes lolos, 0 gagal. Mencakup proximity/fase game, fallback idle, klip asli yang dipertahankan, root motion walk/jump, satu hop tanpa pengulangan, durasi playback sesuai physics, dan mixer berhenti saat panel terbuka.
- Salinan model: 28 file, 140.567.107 byte, SHA-256 seluruh salinan cocok dengan Downloads. Header GLB v2 dan dependensi URI diperiksa; tidak ada referensi eksternal pada GLB.

## Run dan standing-relax — 8 Oktober

Unduhan ulang menyediakan `run` (1,25 detik) dan `standing_relax` (17,58 detik), masing-masing 195 channel dengan 65 joint/bind pose yang kompatibel. Keduanya disalin, lalu data animasinya digabungkan ke `public/models/omen-character.glb` (3.530.500 byte). Seluruh sampler, keyframe buffer, dan nama target dua klip hasil gabungan cocok dengan sumber. Bundle memiliki tujuh klip, satu mesh/skin, dan semua buffer view berada dalam batas BIN. Manifest: `character-runtime.json`.

Run memakai klip asli 1× ketika Shift + gerak. Berhenti mengembalikan idle, lalu standing-relax aktif setelah 5 detik. Root XZ walk/run/relax diselaraskan ke bind pose; ini menghapus offset awal Z sekitar 0,338 pada ekspor run agar model tetap sejajar dengan collider. Pose dan gerak vertikal asli tetap dipertahankan. Unit test mencakup offset ini dan memastikan klip sumber tidak berubah.

Uji Chrome headless pada development dan production mengonfirmasi `standing_relax` → `walk` → `run` → `walk` → `idle` → `standing_relax`, termasuk action run dengan weight 1/playback 1× dan root XZ pada anchor bind pose. Uji gerak memakai event keyboard DOM melalui controller yang sama, tanpa mengubah posisi/kecepatan/action secara langsung. Input Space dan Escape menggunakan keyboard browser. Selama menu terbuka, timer, posisi hips, dan quaternion hips tidak berubah; mixer timeScale 0. Space dari standing-relax memakai jump lalu kembali idle setelah mendarat. Production hanya meminta `/models/omen-character.glb` sebesar 3.530.500 byte, tanpa page error.

## Pembaruan animasi sebelumnya — 7 Oktober

8 GLB baru disalin tanpa mengubah Downloads. Entry aktif diganti menjadi `chibi-animation-source.glb` dengan lima klip (`sit`, `defeat_03`, `jump`, `idle`, `walk`). `defeat_02` tersedia pada GLB terpisah. Run dan standing-relax mempunyai 0 klip. Web memakai idle/walk/jump asli; sit/defeat tersimpan untuk interaksi berikutnya, dan run tetap walk dipercepat.

Uji browser terbaru membaca klip aktif, waktu/weight action, dan posisi Rapier melalui React DevTools: idle asli bergerak, walk menggunakan root motion horizontal yang sudah dikunci, Shift memberi velocity 4,6, jump memakai satu segmen 0,417 detik dengan `LoopOnce`. Pada emulasi mobile, tinggi capsule naik dari sekitar 0,899 sampai 2,319 lalu kembali 0,899; klip berpindah `idle` → `jump` → `idle`. Weight jump sudah aktif pada frame awal input, tidak mengulang hop, dan menjadi 0 setelah transisi kembali idle. Model hanya meminta bundle 3.072.132 byte. Menu menghentikan posisi dan pose tulang bersama mixer (timeScale 0). Tidak ada overflow mobile atau page error. Pengujian memakai tombol UI/keyboard tanpa teleport.

Baris MVP lain di bawah mencatat validasi sebelumnya pada hari yang sama; perubahan animasi diuji ulang pada development dan alur utama produksi.

## Browser

Chrome headless melalui `agent-browser`, desktop 1440 × 900 dan emulasi iPhone 14, 390 × 844. Chrome MCP headful tidak tersedia karena sesi ini tidak memiliki X server. Pemeriksaan dilakukan pada development dan diulang untuk alur utama di server produksi http://127.0.0.1:3110.

Pemeriksaan production setelah build animasi baru mengonfirmasi bundle aktif dan lima klip runtime. Input Space memberi action `jump` dengan weight 1 saat capsule berada di udara, lalu kembali `idle` dengan weight 1 pada tinggi lantai sekitar 0,899. Reload dan intro normal tidak menghasilkan page error.

| Alur | Hasil |
| --- | --- |
| Loading → exterior preview → cinematic → third-person | Berfungsi; cinematic selesai otomatis |
| Lewati intro | Langsung memberikan kontrol |
| Model Omen asli | Berhasil dimuat dan tampil; bundle aktif terbaru 3.530.500 byte |
| WASD dan Shift | Karakter bergerak; Shift meningkatkan kecepatan |
| Idle → lompat → idle | Bone torso bergerak saat diam; lompat memakai pose udara dan kembali idle setelah mendarat |
| Space | Karakter naik dan mendarat di lantai yang sama |
| Space di udara / repeat | Tidak ada double jump atau lompatan otomatis saat Space ditahan |
| Lompat saat menu terbuka | Posisi tidak berubah, physics tetap berhenti |
| Tombol Lompat mobile | Bekerja pada emulasi 390 × 844; ukuran 86 × 54, berada di kanan bawah |
| Drag mouse | Kamera berputar; model dapat dilihat dari depan dan belakang |
| Dinding Rapier | Menahan W di dinding belakang tidak menembus dinding |
| E dan Esc | E dekat papan cerita membuka panel; Esc menutup |
| Panel menghentikan kontrol | Posisi tidak berubah saat tombol gerak ditekan selama panel terbuka |
| Menu → portal/proyek pilihan | Panel HTML AG Center terbuka |
| Portfolio ↔ dunia 3D | Navigasi pergi/kembali bekerja |
| Joystick emulasi mobile | Gerakan menuju papan cerita bekerja |
| Tombol Buka mobile | Membuka panel perjalanan |
| Reduced motion | Cinematic dilewati dan fase langsung playing |
| Overflow horizontal | Tidak terdeteksi pada desktop dan emulasi mobile |
| WebGL tidak tersedia | Fallback menampilkan tautan portfolio |
| Model gagal diunduh | Simulasi fetch GLB ditolak menghasilkan placeholder hooded dan game tetap masuk playing |
| Halaman portfolio tanpa skrip aplikasi | Konten HTML, proyek, navigasi, dan CSS tetap terlihat saat request skrip diblokir |

Pemeriksaan numerik tabrakan membaca posisi capsule dari browser: z berhenti pada -4,551 dan tetap sama setelah input maju ditahan lagi. Saat panel terbuka, posisi sebelum/sesudah input sama. Input dilakukan di browser, tanpa mengubah posisi karakter melalui skrip.

Pada versi fallback sebelumnya, klip `WorkshopIdle`/`WorkshopJump` memverifikasi kontrol Space di udara dan repeat tanpa lompatan tambahan. Versi terbaru menggantinya dengan klip asli; hasil pengujian klip/physics dicatat pada pembaruan animasi di atas. Idle asli mempertahankan weight shift lokal sementara capsule diam.

Ruangan memiliki plafon dan collider plafon, panel sage/kayu, lampu hangat, lampu kabel, rak buku, pegboard beralat, toolbox, bantal sofa/karpet, dan bangku bercollider. Lampu pusat menggunakan spotlight dengan satu shadow map. Referensi gambar asli masih belum ditemukan, jadi perubahan ini mengikuti deskripsi cozy garage-lab. Saat pengembangan, CSS tambahan sempat tersimpan pada cache loader; restart server membuat aturan tombol mobile tampil benar. Build produksi disusun ulang setelah perubahan.

Sampel resource: hanya bundle animasi yang diminta, tidak ada request ke GLB standalone/master saat bermain. Ukuran ini bukan total transfer cold load atau benchmark koneksi lambat.

## HTTP produksi

Homepage, portfolio, daftar/detail proyek yang tersedia, about, experience, dan model memberi 200. `/projects/unknown` dan `/not-a-route` memberi 404. Detail proyek dibatasi ke data yang diprerender menggunakan `dynamicParams = false`.

Pada pemeriksaan normal produksi tidak terdeteksi page error. Console memiliki dua warning upstream: `THREE.Clock` deprecated dan parameter inisialisasi Rapier deprecated; keduanya tidak menghentikan MVP. Saat pengeditan struktur scene lewat hot reload, sempat muncul error DOM unmount yang pulih setelah reload penuh. Navigasi dan interaksi normal produksi diperiksa kembali tanpa error tersebut.

## Batas validasi

- Belum diuji pada ponsel fisik, Safari/Firefox, GPU lain, jaringan publik, atau hosting.
- Kamera dibatasi ke dalam dinding, tetapi belum memiliki collision sweep terhadap seluruh furniture.
- Jubah model sumber memiliki artefak auto-rig pada beberapa pose. Material ditampilkan dua sisi; perbaikan skin weights/jubah belum dilakukan.
- Sit/defeat belum ditautkan ke aksi portfolio. Jump menggunakan excerpt satu hop, bukan seluruh rangkaian hop pada klip sumber.
- Concept art/storyboard asli belum tersedia. Environment procedural masih placeholder, bukan environment final berdasarkan gambar yang sudah diimpor.
- Isi portfolio masih draft dari konteks prototipe sebelumnya.

## Revisi arena, garasi dan Pantai Bara — 12 Desember 2026

- Lokasi uji: build produksi di localhost; situs publik tidak diperbarui.
- Operasi Bayangan: WebGL menampilkan Spike silinder serta tumpukan peti hijau pada lajur yang diblokir. Menghindar, jeda, tabrakan dan Game Over lolos uji input browser.
- Turbo Tabrak: pilihan empat bodi baru, warna dan velg membawa model 3D yang sama ke balapan serta tersimpan saat kembali ke arena. Uji desktop dan emulasi sentuh termasuk NOS sampai habis.
- Pantai Bara: dari portal halaman, uji umpan → lempar → sentak → tarik → ikan terangkat → jual → beli umpan → pindah spot → kembali ke posisi Workshop. Mouse lock desktop bersifat opsional dan bisa dilepas. Alur sentuh 390 × 844 dipakai tanpa lock. Tidak memakai perangkat fisik.
- Jalur berjalan/menoleh di Workshop pada Radeon 780M Vulkan, 1280 × 800, DPR 1, preset Ringan: p95 frame-time tetap 16,7 ms; median draw call 204 → 205. Hasil ini bukan benchmark ponsel.

### Studi laut dan cuaca

Chrome/Vulkan pada Radeon 780M. Pada sesi lempar kail di viewport sentuh 390×844, DPR 1 dan preset Ringan: checkpoint Cerah p95 33,4 ms dan 16 median draw call; revisi mode Petir p95 33,4 ms dan 17 median draw call. Preset desktop pada pengujian cast terpisah ~60 FPS. Angka ini mengukur browser laptop, bukan perangkat Android/iOS fisik. Render diam dibatasi untuk hemat daya. Untuk membandingkan di HP, aktifkan pengukur FPS dan ukur saat melempar atau menggulung, bukan saat diam.

### Angin, grafis lokal dan aset kedai

Chrome/Vulkan pada Radeon 780M: dari layar Workshop, uji pilih angin 0% dan 100% dengan kondisi Cerah yang sama, lalu mode Petir + Ganas. Skala render mengubah ukuran canvas tanpa reload, nilai bertahan saat kembali ke pantai, dan setelan Workshop tidak berubah. Kios/Pak Ranu dapat diperiksa dari dua sudut di satu canvas. Alur ikan sampai dijual dan pindah spot diuji di desktop serta emulasi sentuh.

Saat lempar di Petir + Ganas, Detail 1280×800 p95 16,8 ms (17 median WebGL draw call); Ringan 390×844 p95 33,4 ms (15 median draw call). Panel juga diuji di 320×620. Angka bukan pengukuran HP fisik.

### Jukung, burung dan ombak pesisir

Build produksi lokal, 76 tes, lint dan cek tipe lulus. Bandingkan tujuh frame dari sudut tetap saat Cerah + Ganas: burung berpindah dengan kepakan berbeda, buih bergerak maju dan surut di pantai. Jukung terlihat dari Teluk Bulan. Alur portal, ubah grafis/cuaca, lempar, tangkap, jual dan berpindah spot lolos pada desktop serta emulasi sentuh. Saat lempar pada Petir + Ganas, p95 16,8 ms (Detail, 1280×800; 17 draw call median) dan 33,4 ms (Ringan, 390×844; 16 draw call median). Pengukuran belum dilakukan di HP fisik.

### Detail pesisir dan memancing lepas pantai

91 tes lokal lulus; lint, TypeScript, dan build produksi lulus. Dites di Chrome laptop: naik dari dermaga kanan, kemudi keyboard atau tahan tombol sentuh, turunkan jangkar, lempar, sentak, tarik sampai ikan terangkat, jual, lalu merapat otomatis dan turun. Rute berjalan ke tiga spot darat tetap lulus; kamera Teluk Bulan tidak lagi tertutup kios ketika masuk mode mancing. Jejak kaki dan kepiting diperiksa di desktop dan emulasi sentuh. MyHome tidak diperbarui.

Pada Chrome/Vulkan Radeon 780M dengan Petir + Ganas, p95 saat kemudi/lempar 16,7/16,8 ms (Detail, 1280×800) dan 33,4/33,4 ms (Ringan, viewport sentuh 390×844). Bukan pengukuran perangkat HP fisik. Detail geometri pesisir tetap dibatch; untuk delapan batch lingkungan lama, ukuran buffer HD turun dari 5.396.160 ke 3.261.297 byte.

### HUD sentuh, fullscreen, dan PWA

102 tes lulus, termasuk manifest/ikon, kebijakan cache, joystick pantai, dan dua jempol di balapan. Lint, TypeScript, dan build produksi lulus. Uji input browser mencakup jalan sambil mengubah kamera di Workshop, kemudi/lempar/tangkap/merapat di Pantai Bara, pindah lajur dan lompat di Operasi Bayangan, serta tahan gas sambil belok dan membatalkan kedua sentuhan di Turbo Tabrak. Layout dicek pada viewport kecil dan lanskap.

Chrome menerima fullscreen dari ketukan pengguna di Pengaturan; simulasi browser yang menolak fullscreen menampilkan panduan pemasangan. Manifest `standalone` dan tiga ikon cocok ukurannya. Chrome melaporkan tanpa galat installability dan memunculkan prompt instalasi asli di profil uji; tidak memasang apa pun pada profil utama. Service worker menampilkan layar offline saat server uji dimatikan, tanpa menyimpan bundle dunia. Belum diuji di HP fisik; MyHome tidak diperbarui.

### Arcade Pantai Bara, dayung, dan Laut Lepas

114 tes lulus; ESLint, TypeScript dan build produksi bersih. Rute Workshop → Arcade → Pantai Bara → Arcade diuji, termasuk posisi/fokus saat kembali dan Esc untuk jeda. Di desktop, seret untuk mengorbit, M mengunci, Esc pertama melepas kunci, dan R menghadap haluan. Uji sentuh mencakup orbit sambil mendayung. Verifikasi visual mencakup menapak dari dermaga ke buritan lalu duduk, tarikan dan percikan kedua dayung, ambil joran dari sisi perahu, pasang umpan, lempar, tangkap, jual, dan merapat otomatis. Uji desktop mencapai zona Laut Lepas; layar sentuh menggunakan emulasi browser, bukan HP fisik.
