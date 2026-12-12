# Status aset

## Pembaruan detail Workshop

- Lampu senja, lapisan awan, dan kilau ombak memakai shader yang dibuat untuk Workshop; referensi visualnya [Storm Passage](https://storm-passage.pages.dev/), tanpa menyalin kode atau aset. Gelombang dekat/jauh dibedakan, kilau kecil memudar ketika tidak lagi cukup besar untuk satu piksel.
- Pohon lentera dibuat ulang dengan batang berakar dan daun berlapis yang berbagi satu atlas lokal. Palem dekat memakai pelepah bersegmen dan instancing; palem yang jauh tetap menggunakan kit ringan. Tebing karst jauh digabung dalam satu mesh.
- Tekstur permukaan berbagi atlas material normal dan roughness. Di desktop yang memadai **Tinggi** dapat memakai atlas 4096×4096; jalur biasa 2048×2048, perangkat terbatas yang memakai preset penuh 1024×1024, dan **Ringan** tidak mengunduh atlas. Desktop yang GPU-nya disamarkan oleh browser bisa mencoba **Prioritaskan tekstur 4K** (tidak berlaku di HP, mode Ringan, atau saat hemat data). Ini bukan satu tekstur 4K per benda; jarak, ukuran di layar, dan memori tetap menentukan detail yang berguna.
- Motor Workshop memakai model prosedural lokal dengan tingkat detail berbeda, bukan kendaraan dari minigame kart.

## Model Omen

- Model: seluruh 28 file dari `/home/nanaaa/Downloads/omen` disalin utuh ke `assets-src/omen/` (gitignored, tidak di-deploy; sebelum 17 Oktober 2026 berada di `public/models/omen/` dan masih ada di riwayat git lama), total 140.567.107 byte. Run/standing-relax diperbarui dari unduhan ulang. SHA-256 seluruh salinan cocok. Laporan: `model-inventory.json`, termasuk nama/durasi/channel setiap klip.
- Runtime: `/models/omen-character.glb`, 1.854.172 byte (sebelumnya 3.530.500), satu mesh/skin/tekstur embedded dan tujuh klip: `sit`, `defeat_03`, `jump`, `idle`, `walk`, `run`, `standing_relax`. Dibuat dengan `npm run prepare:character`; sumber dan checksum dicatat di `character-runtime.json`. Sumber tetap utuh: 27.534 vertex, 37.929 segitiga, 65 joint dan JPEG 2048² asli. Hanya channel yang tetap pada bind pose (toleransi 10⁻⁶) di seluruh klip yang dihapus, dari 195 menjadi 53 channel per klip. Posisi tetap float, normal/UV/bobot memakai 16 bit. Generator mendekode ulang GLB dan mengecek joint, jumlah vertex/indeks, durasi, keyframe bergerak serta checksum tekstur.
- Aktif di web: idle asli 15,33 detik, walk 2,33 detik, run 1,25 detik, standing-relax 17,58 detik, dan hop pertama jump asli (0–0,417 dari sumber 2,21 detik). Jump hanya sekali, root translation dikunci, dan durasi playback diselaraskan ke physics. Root XZ walk/run/relax diselaraskan ke bind pose agar pergantian klip tidak menggeser model dari collider.
- Shift + gerak memakai run asli 1×. Setelah diam 5 detik, idle berganti standing-relax; gerak atau jump membatalkannya. Panel/menu menghentikan animasi dan timer. Run dipercepat dari walk hanya sebagai cadangan bila model pengganti tidak menyediakan run.
- `sit` dipakai saat Omen duduk di sofa dan kursi gaming; `defeat` tersedia sebagai aset tetapi belum dipakai. `chibi-defeat-2.glb` menyediakan `defeat_02`; bundle runtime menyediakan `defeat_03`.
- Referensi visual dunia (16 Oktober 2026): lima gambar dari pemilik disimpan terkompresi di `docs/references/` (tidak ikut deploy): eksterior sunset, pendekatan garasi, interior portal, garasi dengan hotspot, ruang isometrik. Arah yang dipakai: gabungan eksterior ref 1–2, interior ref 3–4, ikon hotspot ref 4–5.
- Environment: lihat bagian "Dunia" di bawah.
- Model/video/master asli tetap disimpan tanpa optimasi atau modifikasi baru. Ukuran penyimpanan semua aset berbeda dari download awal, karena runtime hanya menggunakan bundle animasi.
- Jubah: auto-rig sumber menarik kain ke lengan, membuat lipatan gelap di tengah punggung. Untuk SHA-256 sumber yang dikenali saja, `fitCape` mengalihkan bobot 2.963 vertex kain ke tulang punggung/pinggul secara bertahap; sisi jubah masih mengikuti lengan. Ini koreksi skinning, bukan simulasi kain atau jaminan bebas irisan pada setiap transisi.

## Dunia (sunset garage-lab)

### Sumber dan lisensi

| Sumber | Lisensi | Dipakai untuk |
| --- | --- | --- |
| [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) | CC0 1.0 | Palem, pohon, semak, bunga, lumut, batu |
| [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) | CC0 1.0 | Tanaman pot, speaker, radio, boneka beruang, kardus, lampu lantai |
| [Kenney Survival Kit](https://kenney.nl/assets/survival-kit) | CC0 1.0 | Tong, peti, ember, landasan |
| [Kenney Fantasy Town Kit](https://kenney.nl/assets/fantasy-town-kit) | CC0 1.0 | Diunduh untuk evaluasi; belum dipakai di runtime |
| Dibuat di Blender (repo ini) | Milik proyek | Monstera, pisang, pakis, bougainvillea, pohon peneduh besar |
| Procedural di kode | Milik proyek | Arsitektur rumah/garasi, lentera, neon, portal, kristal, motor, layar, karpet, spanduk, langit, laut, pulau, pagoda |

CC0 tidak mewajibkan atribusi; kredit tetap dicantumkan di sini. Tidak ada aset berbayar, CC-BY, atau hasil generator AI di runtime.

### Pipeline kit props

```sh
npm run fetch:world-assets   # unduh 4 kit Kenney ke .cache/world-assets (gitignored)
npm run build:kit            # Blender headless: kurasi + skala meter + recolor palet + tanaman kustom → optimasi
npm run optimize:kit         # hanya langkah optimasi, bila kit-raw.glb sudah ada
```

- `scripts/blender/build-world-kit.py`: 37 prop, setiap prop satu objek root bernama dengan origin di dasar-tengah, tinggi dalam meter, material Kenney diseragamkan ke palet `kit_*` (sunset). Bisa dijalankan headless (`flatpak run org.blender.Blender -b -P ...`) atau lewat Blender MCP.
- `scripts/optimize-world-kit.mjs`: dedup, prune, weld, reorder, kuantisasi normal/UV, kompresi `EXT_meshopt_compression`. Posisi sengaja tetap float agar shader angin memakai tinggi dalam meter. Palet warna dan metal/roughness berupa dua PNG embedded 64×2 selain colormap asli. Penggabungan hanya di dalam prop yang sama; daun tetap terpisah dari pot/batu. 37 prop, 15.719 vertex dan 15.118 segitiga tetap, dengan 76 → 46 primitive dan 19 → 4 material. Hasil `public/models/world/kit.glb`: 269.124 byte (sebelumnya 282.184, mentah 610.780).
- Runtime (`src/game/world/Kit.tsx`) memuat kit sekali, lalu setiap prop menjadi `InstancedMesh` per bagian mesh. Daun, bunga, dan batang pohon memakai salinan material dengan goyangan angin di vertex shader. Untuk hutan jauh dan lampu desa tanpa shadow, matriks instance yang lolos frustum kamera dipadatkan sebelum upload. Batch pembuat bayangan tidak dipotong per instance supaya bayangan benda di luar layar tetap muncul.
- Terrain memakai jarak 4 m di pusat, 6 m di tengah dan 12 m di kejauhan. Segitiga sepenuhnya di bawah laut opak tidak dikirim. Posisi pohon dan lampu jauh mengikuti bidang segitiga yang terlihat.
- Decoder meshopt dibundel three-stdlib; tidak ada decoder/CDN yang diunduh saat runtime.

### Tekstur dan shader

Semua tekstur (ubin basah, papan, genteng, batu, plester, karpet, spanduk, layar monitor, blueprint, poster, panel ukir, rotan, ikon hotspot) dibuat dari canvas di browser (`src/game/world/textures.ts`), tanpa file gambar. Dua poster dinding menampilkan Operasi Bayangan dan Turbo Tabrak, sementara blueprint menggambar garasi secara isometrik. Ikon hotspot diraster pada 192×225, bukan 256×300. Langit, laut, dan portal adalah shader kustom.

### Referensi arena dan Pantai Bara

- Enam gambar dari pemilik dipakai sebagai referensi visual lokal, bukan sebagai tekstur atau file yang ikut build. Properti 3D dibuat di kode; cuplikan peta di proyek aim trainer lokal hanya menjadi referensi bentuk halangan, bukan sumber model, tekstur, atau kode.
- Portal Pantai Bara di halaman Workshop memakai satu geometri berwarna per vertex untuk rangka. Bukaan memakai lingkaran sederhana tanpa lampu dinamis atau shader portal batu yang lebih berat.

### Studi visual laut Pantai Bara

[Storm Passage](https://storm-passage.pages.dev/) diperiksa saat gameplay. Arah visual yang dipelajari: beberapa skala gelombang, buih di puncak ombak, pantulan langit/lampu yang putus-putus, dan jarak yang melunak ke horizon. Tidak ada aset, tekstur atau shader dari demo itu di repo.

Pantai Bara membuat tekstur angin secara lokal (128² Ringan, 256² lainnya). Satu grid air memindahkan puncak ombak di luar teluk; fungsi gelombang yang sama menentukan naik dan miringnya perahu. Area tempat pelampung jatuh tetap sejajar dengan waterline permainan. Pantulan matahari dan lampu dibuat dalam shader, bukan lewat kamera refleksi tambahan. Deretan awan serta material kayu, batu dan pasir mendapat lapisan detail prosedural; bentuk dasar tetap ringan dan karakter tetap stilisasi.

Mode Cerah, Hujan dan Petir memakai shader langit/air yang sama. Hujan digambar sebagai satu batch garis; petir sesekali disimulasikan di langit, tanpa kedipan layar penuh dan tanpa kilat dalam mode reduced motion. Deru hujan dan gemuruh petir dibuat lewat Web Audio, memakai kontrol suara yang sama.

Kekuatan angin memberi amplitudo/profil riak pada shader, laju buih dan kemiringan hujan, terpisah dari cuaca. Layar tetap merender satu bidang laut, dengan kepadatan grid sesuai preset pantai. Jendela inspeksi kedai memindahkan kamera pada kanvas yang sama, bukan membuat renderer atau layar 3D tambahan.

Kios dan Pak Ranu dikompilasi sebagai satu mesh statis terindeks (20.328 segitiga, 16.761 vertex), termasuk kaca mata, relief papan, rak, etalase umpan, dan model rak joran. Empat joran memakai rancangan warna yang sama di rak dan saat digunakan. Joran tangan memakai geometri lebih rendah pada preset Ringan; lengkung batang, cincin dan senar bergerak bersama. Ikan 3D memiliki profil, sirip dan gerak ekor sesuai kelompoknya. Semua dibuat lokal, tanpa unduhan runtime baru.

Pesisir memakai satu penampang pasir yang juga dipakai shader air untuk menghitung garis kontak. Ombak pecah di area dangkal, buih maju lalu surut dan pasir menyimpan kilap basah sementara. Jukung kayu prosedural memakai satu geometri dengan sekat, cadik, dayung dan sambungan layar; posisi mengikuti sampel gelombang di seputar lambung. Burung terbang dalam satu batch kecil, tanpa aset unduhan atau simulator fisika tambahan.

### Detail pantai dan zona lepas pantai

Karang bercabang, papan dermaga, tali, rumput, daun palem, batu berlapis, bintang laut, kursi, dan mercusuar dibentuk lokal dan digabung per landmark. Jangkar/kemudi memakai model perahu lain: lambung kayu, motor, fender, kotak perbekalan, pelampung, serta dek masuk dari dermaga kanan. Lambung dan dermaga baru memakai dua draw call bersama; jejak air dan respon angin tidak membutuhkan kamera refleksi tambahan.

Kepiting dan jejak kaki masing-masing memakai batch instans berukuran tetap. Kepiting bergerak singkat dan menghindar dari Omen; jejak tumit/tapak mengikuti langkah hanya di pasir, kemudian memudar atau terhapus sapuan air. Tiap ikan punya bentuk dan tekstur proseduralnya sendiri, dengan insang, mata, sirip, serta lapisan sisik atau kulit sesuai jenis. Ikan memakai satu draw call ketika diangkat; mode Ringan memangkas detail kecil, bukan mengganti ikan dengan sprite.

### Perahu dayung dan laut terbuka

Mode dayung mengganti motor pajangan dengan bangku, dudukan joran serta dua dayung. Tangan Omen mengikuti pegangan pada model aslinya. Dayung masuk dan keluar air mengikuti aba-aba kemudi; riak dan busa menggunakan shader air yang sudah ada. Saat jangkar turun, dayung tersimpan di samping lambung. Perahu, senar, dan pelampung membaca gelombang yang sama. Saat memasang umpan atau mengangkat hasil tangkapan, Omen tetap memakai pose duduk.

Jalur dibuka bertahap di luar teluk. Horizon mendapat siluet pulau dan gerbang karang, dengan rambu suar di luar lintasan. Model tambahan masuk ke batch horizon yang sama, tanpa tekstur unduhan.
