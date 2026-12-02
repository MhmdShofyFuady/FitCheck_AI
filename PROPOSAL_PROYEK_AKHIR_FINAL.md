# PROPOSAL PROYEK AKHIR (FINAL)

## FitCheck AI — Virtual Closet, AI Body Scanner & Multi-Category Fitting Studio

| Atribut | Keterangan |
| :--- | :--- |
| **Jenis Aplikasi** | Aplikasi Mobile Lintas Platform (iOS & Android) |
| **Framework & Runtime** | Expo SDK 58, React Native 0.88.1, React 19.3, TypeScript 6 |
| **Backend & Sinkronisasi** | Hybrid Architecture: Supabase (Auth, PostgreSQL + RLS, Private Storage, Edge Functions) + Persistent Local Account & Closet Store |
| **Mesin Kecerdasan Buatan** | Google Gemini Vision (`gemini-flash-latest` / `gemini-3.1-flash-lite`) untuk Body Scan & OCR Size Chart + Multi-Tier VTON (`Gemini Image` → `Hugging Face IDM-VTON` → `Edge Function` → `SVG Silhouette Cutout`) |
| **Dasar Penyusunan** | Pemindaian langsung seluruh kode sumber aktual di repositori |

---

## 01. MASALAH & PENGGUNA

### 1.1 Latar Belakang Masalah & Pain Points Nyata
Tingginya angka ketidakcocokan ukuran dan retur pada belanja pakaian daring disebabkan oleh kesenjangan informasi antara spesifikasi datar (*flat-lay size chart*) dari penjual dengan dimensi tiga dimensi tubuh pembeli. Berdasarkan implementasi kode di repositori ini, **FitCheck AI** menyelesaikan enam *pain point* utama:

1. **Kesulitan Konversi Ukuran Datar ke Lingkar Tubuh**: Pembeli sering keliru membandingkan *lebar dada kaos datar* (mis. 54 cm) dengan *lingkar dada tubuh* (mis. 96 cm), serta mengabaikan toleransi *layering* pada jaket/kemeja luar maupun lingkar pinggang pada celana. Aplikasi menghitung kelonggaran (*ease*) secara deterministik berdasarkan kategori pakaian (`Atasan`, `Outer / Kemeja`, `Celana`) dan kelenturan kain (`Kaku`, `Semi Stretch`, `Stretch`).
2. **Ketidaktahuan Ukuran Tubuh Sendiri**: Banyak pengguna tidak memiliki pita ukur untuk mengukur lingkar dada, lebar bahu, dan pinggang. Fitur **AI Body Scan** berbasis **Google Gemini Vision** memperkirakan dimensi tubuh langsung dari foto setengah badan yang diambil mengikuti frame pemandu.
3. **Repot Menyalin Tabel Ukuran Toko Daring**: Menyalin angka dari gambar *size chart* marketplace satu per satu rawan salah ketik. Fitur **Scan Size Chart (AI OCR)** membaca screenshot tabel ukuran secara otomatis dan merekomendasikan ukuran paling ideal (`S`–`XXL`).
4. **Ketidakpastian Visual Saat Dipakai**: Pengguna sulit membayangkan jatuhnya pakaian di badan. Pipeline **AI Virtual Try-On** merender pakaian pada foto tubuh pengguna, dilengkapi kanvas interaktif *pinch-to-zoom* (50%–400%) serta mode simulasi siluet SVG ketika kuota GPU publik penuh.
5. **Kualitas Foto Input yang Tidak Seragam**: Pose miring atau foto terlalu jauh menurunkan akurasi AI. Komponen **Kamera Berpemandu Setengah Badan + Timer Otomatis (`3d / 5d / 10d`)** memastikan posisi kepala, bahu, dada, dan pinggang proporsional.
6. **Ketergantungan Koneksi Cloud & Privasi Foto Tubuh**: Proyek cloud gratis dapat mengalami jeda (*paused*) atau gangguan jaringan. Arsitektur **Hybrid Cloud + Persistent Local Store** menjamin pendaftaran akun, login, profil ukuran, dan koleksi Lemari tetap berfungsi 100% secara luring maupun daring, serta dilindungi *Row Level Security* (RLS) dan fitur hapus permanen.

### 1.2 Persona Pengguna & Skenario Penggunaan

| Persona | Karakteristik | Kebutuhan Utama | Skenario Penggunaan di Aplikasi |
| :--- | :--- | :--- | :--- |
| **P1 — Pembelanja Fashion Daring (Rina, 22 th)** | Mahasiswi, aktif membeli kaos, kemeja outer, dan celana di marketplace | Mengetahui ukuran paling pas tanpa pita ukur & melihat pratinjau visual sebelum *checkout* | Memotret setengah badan dengan timer 3 detik → Gemini Vision memindai ukuran tubuh → *Scan Size Chart* screenshot toko → memilih ukuran rekomendasi ★ → melihat hasil AI Try-On & perbandingan S–XXL |
| **P2 — Kolektor Gaya & Kurator Lemari (Bima, 27 th)** | Pekerja kreatif yang sering memadupadankan pakaian | Menyimpan katalog pakaian favorit per kategori, mencoba ulang tanpa unggah ulang, dan membagikan hasil | Mendaftar akun → memberi label merek/ukuran pada pakaian → memfilter *Atasan / Outer / Celana / Favorit* di tab Lemari → menyimpan hasil ke galeri HP atau membagikannya ke media sosial |
| **P3 — Pengguna Peduli Privasi (Sari, 30 th)** | Berhati-hati terhadap penyimpanan foto tubuh di internet | Kendali penuh atas data pribadi, isolasi akun, dan penghapusan permanen | Mengelola profil tubuh tersimpan, memantau status penyimpanan akun, serta menggunakan tombol *Hapus Semua Data* untuk membersihkan berkas lokal dan bucket privat Supabase |
| **P4 — Penguji / Evaluator Akademis** | Dosen pembimbing atau penguji sidang yang mengevaluasi aplikasi | Menguji seluruh fitur secara instan meskipun tanpa konfigurasi server eksternal | Masuk menggunakan **Mode Demo** atau mendaftar akun lokal instan, memakai tombol *Contoh* di Studio, lalu menguji gestur *pinch-to-zoom* dan kalkulasi multi-size |

---

## 02. USER STORY & ACCEPTANCE CRITERIA

### Modul 1 — Registrasi & Autentikasi Hybrid (`RegisterScreen.tsx`, `LoginScreen.tsx`, `AuthContext.tsx`, `localAccountStore.ts`)
- **US-01**: *Sebagai pengguna baru, saya ingin mendaftarkan akun pada halaman khusus pendaftaran agar profil ukuran tubuh dan koleksi pakaian saya tersimpan permanen dan dapat digunakan kembali di kemudian hari.*
  - **AC-01.1**: Validasi menolak pendaftaran bila nama kosong, format email tidak valid, password `< 6` karakter, atau konfirmasi password tidak cocok (menampilkan indikator batas merah & teks peringatan langsung).
  - **AC-01.2**: Saat Supabase aktif, akun dibuat melalui `supabase.auth.signUp()` dengan menyimpan `full_name` ke `user_metadata` dan (bila diisi) ukuran awal ke tabel `profiles` serta dicerminkan ke penyimpanan lokal.
  - **AC-01.3**: Apabila server Supabase mengalami gangguan DNS / berstatus *paused* (`isNetworkOrDnsError`), sistem otomatis mendaftarkan akun secara permanen di perangkat (password di-*hash*, UUID unik) dan langsung mengaktifkan sesi pengguna tanpa error.
  - **AC-01.4**: Ketika pengguna keluar (*Keluar akun*) dan masuk kembali di kemudian hari melalui `LoginScreen`, kredensial tervalidasi baik terhadap Supabase maupun penyimpanan lokal, serta sesi bertahan lintas mulai-ulang aplikasi.

### Modul 2 — Studio Foto & Kamera Berpemandu Setengah Badan (`PhotoUploadScreen.tsx`, `CameraFrameModal.tsx`)
- **US-02**: *Sebagai pengguna, saya ingin mengambil foto tubuh dengan frame pemandu setengah badan dan hitung mundur otomatis agar posisi bahu, dada, dan pinggang pas tanpa terhalang tangan yang memegang ponsel.*
  - **AC-02.1**: Saat memotret tubuh (`target === 'person'`), kamera menampilkan siluet kepala–bahu–torso hingga batas pinggang (tanpa kaki) beserta label `GARIS BAHU`, `LINGKAR DADA`, dan `BATAS PINGGANG`.
  - **AC-02.2**: Timer kamera aktif secara bawaan pada `3d` dan dapat diubah melalui tombol siklus `3d` → `5d` → `10d` → `Off`; setiap detik memicu umpan balik *haptic* dan diakhiri efek *flash* layar sebelum pengambilan gambar.
  - **AC-02.3**: Menekan tombol shutter saat hitung mundur berlangsung akan membatalkan timer seketika.
  - **AC-02.4**: Setelah foto diambil, pengguna dapat memilih *Foto Ulang* atau *Gunakan Foto*, serta menyalakan/mematikan overlay panduan di layar Studio lewat tombol `Frame On / Frame Off`.

### Modul 3 — AI Body Scan, AI Size Chart OCR, & Multi-Kategori (`SizeInputScreen.tsx`, `bodyScannerAi.ts`, `estimator.ts`)
- **US-03**: *Sebagai pembelanja daring, saya ingin aplikasi memperkirakan ukuran tubuh saya dari foto atau memuat profil tersimpan, serta membaca gambar size chart toko agar saya tidak perlu mengetik ukuran secara manual.*
  - **AC-03.1**: Saat membuka layar Ukuran, sistem mengecek profil tubuh tersimpan terlebih dahulu; jika belum ada, sistem otomatis menjalankan **AI Body Scan** melalui model Gemini Vision (`gemini-flash-latest` / `gemini-3.1-flash-lite`) dengan *fallback* analisis proporsi frame.
  - **AC-03.2**: Seluruh foto lokal dikompresi & diperkecil otomatis ke dimensi maks `1080px` (`optimizeLocalImageUri`) sebelum dikirim ke API agar hemat memori dan cepat.
  - **AC-03.3**: Pengguna dapat memilih kategori `Atasan`, `Outer / Kemeja`, atau `Celana`; preset ukuran dan label input menyesuaikan kategori secara dinamis (mis. `Lebar Pinggang *` untuk `Celana`).
  - **AC-03.4**: Menekan `Scan Size Chart` memungkinkan pengguna memilih gambar tabel ukuran dari galeri; Gemini Vision mengekstrak daftar ukuran ke chip pilihan dan memilihkan ukuran rekomendasi (`★`) terbaik secara otomatis.

### Modul 4 — Generasi AI Virtual Try-On, Simulasi Siluet, & Kanvas Interaktif (`tryonApi.ts`, `ResultScreen.tsx`, `GarmentCutoutOverlay.tsx`)
- **US-04**: *Sebagai pembelanja daring, saya ingin melihat pratinjau pakaian pada tubuh saya, memperbesar detailnya dengan jari, membandingkan ukuran S–XXL secara langsung, dan menyimpan atau membagikan hasilnya.*
  - **AC-04.1**: Pemanggilan AI berjalan berlapis: mencoba Gemini Image VTON → Gradio Space `IDM-VTON` → Supabase Edge Function `process-tryon`; bila server GPU publik penuh, aplikasi tetap menampilkan layar hasil dengan **Mode Simulasi Siluet** (`GarmentCutoutOverlay` berbasis SVG `ClipPath` sesuai kategori pakaian) beserta tombol `Generate AI` ulang.
  - **AC-04.2**: Kanvas hasil mendukung gestur *pinch-to-zoom* 2 jari (`50%` hingga `400%`), geser (*pan*) 1–2 jari dengan batas aman, dan *double-tap* untuk zoom cepat `200%` atau reset ke `100%`.
  - **AC-04.3**: Panel detail ukuran menampilkan **Tabel Perbandingan Ukuran Standar (S–XXL)**; mengetuk baris ukuran mana pun langsung memperbarui label fit, angka kelonggaran, dan proporsi simulasi secara *real-time*.
  - **AC-04.4**: Tombol `Simpan ke Galeri` menyimpan gambar ke galeri perangkat (`expo-media-library` `Asset.create`), dan tombol `Bagikan` membuka dialog berbagi sistem (`expo-sharing`).

### Modul 5 — Manajemen Lemari, Sinkronisasi Otomatis, & Privasi (`ClosetScreen.tsx`, `useCloset.ts`, `AccountScreen.tsx`)
- **US-05**: *Sebagai pemilik akun, saya ingin mengelola koleksi pakaian dan hasil try-on per kategori, memantau kuota AI, serta memiliki kendali penuh untuk menghapus data saya.*
  - **AC-05.1**: Tab Lemari menyediakan segmen `Kaos` dan `Hasil`, chip filter (`Favorit`, `Semua`, `Atasan`, `Outer`, `Celana`, `Kaku`, `Semi Stretch`, `Stretch`), penanda favorit terpisah per ID akun, serta hapus satuan item melalui tombol ikon tempat sampah atau tekan-tahan (*long press*).
  - **AC-05.2**: Saat sesi cloud Supabase aktif, layanan `syncLocalDataToSupabase()` otomatis mengunggah profil ukuran dan pakaian lokal yang belum tersinkronisasi ke Supabase.
  - **AC-05.3**: Tab Profil menampilkan nama lengkap & status sinkronisasi akun, panel pemeriksa **Status & Kuota AI Hugging Face** (beserta input token `hf_...`), dan tombol `Hapus semua data` yang membersihkan Storage cloud, tabel database, serta direktori dokumen lokal.

---

## 03. SCOPE MVP (MINIMUM VIABLE PRODUCT)

### 3.1 Fitur In-Scope (Selesai & Berjalan di Kode Saat Ini)
1. **Autentikasi & Sesi Hybrid**: Halaman `LoginScreen`, `RegisterScreen` khusus, Mode Demo, persistensi akun lokal ter-*hash*, dan auto-sync ke Supabase (`AuthContext`, `localAccountStore.ts`).
2. **Kamera Pemandu Setengah Badan & Timer**: `CameraFrameModal` dengan siluet setengah badan & pakaian, timer `3d/5d/10d/Off`, efek *flash* & *haptic*, serta *toggle* panduan di `PhotoUploadScreen`.
3. **AI Body Scan & AI Size Chart OCR**: Integrasi Google Gemini Vision API + kompresi resolusi gambar otomatis `1080px` (`bodyScannerAi.ts`, `tryonApi.ts`).
4. **Multi-Kategori & Multi-Size Fit Estimator**: Perhitungan matematis untuk `Atasan`, `Outer / Kemeja`, dan `Celana`, rekomendasi ukuran otomatis, serta tabel perbandingan interaktif S–XXL (`estimator.ts`, `SizeInputScreen`, `ResultScreen`) yang terverifikasi unit test (`scripts/estimator.test.mjs`).
5. **Multi-Tier AI Virtual Try-On & Kanvas Gestur**: Integrasi VTON + fallback siluet `GarmentCutoutOverlay`, gestur *pinch-to-zoom* & *pan* 60fps (`react-native-gesture-handler` v3 + `react-native-reanimated` v4), simpan ke galeri, dan *share*.
6. **Lemari Digital & Panel Kuota AI**: Filter kategori & bahan, label nama pakaian, favorit per akun, hapus per item (`ClosetScreen`), pemeriksaan kuota Hugging Face, serta skema PostgreSQL + RLS (`supabase/schema.sql`).

### 3.2 Batasan Sistem / Out-of-Scope pada Rilis Ini
- Simulasi kain 3D berbasis fisika (*cloth simulation mesh*) dan *try-on* kombinasi beberapa pakaian sekaligus dalam satu kali render AI.
- Autentikasi OAuth pihak ketiga (Sign in with Google / Apple) dan alur lupa kata sandi via SMTP kustom.
- Pemotongan latar belakang pakaian berbasis segmentasi piksel mendalam (*deep matting*) secara luring di perangkat.
- Integrasi keranjang belanja / pembayaran langsung ke API e-commerce.
- Pekerjaan terjadwal (*cron job*) sisi server untuk menghapus otomatis baris `tryon_jobs` yang melewati kolom `expires_at`.

---

## 04. API / DATA DUE DILIGENCE

### 4.1 Inventaris Layanan Eksternal & SDK Utama

| Layanan / Modul | Kegunaan di Kode | Konfigurasi / Kredensial |
| :--- | :--- | :--- |
| **Supabase Auth, PostgreSQL, Storage, Edge Functions** | Autentikasi cloud, penyimpanan tabel (`profiles`, `garments`, `tryon_jobs`, `fit_results`) ber-RLS, bucket privat `tryon-photos`, fungsi Deno `process-tryon` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` |
| **Google Gemini API (AI Studio)** | Pemindaian ukuran tubuh dari foto (`estimateBodyMeasurementsFromPhoto`), OCR tabel ukuran (`extractSizeChartFromImage`), & percobaan VTON gambar | `EXPO_PUBLIC_GEMINI_API_KEY` |
| **Hugging Face Gradio Spaces (`yisol/IDM-VTON`)** | Inferensi difusi AI Virtual Try-On utama + endpoint pemeriksa status Space & akun (`whoami-v2`) | Opsional `EXPO_PUBLIC_HF_TOKEN` / input token di tab Profil |
| **`expo-camera`, `expo-image-picker`, `expo-image-manipulator`** | Pengambilan foto live ber-frame, akses galeri, dan *downsampling* gambar `1080px` | Plugin izin kamera & foto pada `app.json` |
| **`expo-file-system`, `expo-media-library`, `expo-sharing`** | Pembacaan biner WinterCG `File.bytes()`, penyimpanan lemari persisten di `Paths.document`, simpan ke galeri (`Asset.create`), & dialog *share* | Plugin `expo-media-library` & `expo-sharing` pada `app.json` |
| **`react-native-gesture-handler` (v3) & `react-native-reanimated` (v4)** | Gestur *pinch-to-zoom*, *pan*, dan *double-tap* di thread UI pada layar Hasil | `GestureHandlerRootView` pada `App.tsx` |

### 4.2 Evaluasi Kelayakan, Batas Kuota, & Keamanan Data
1. **Kelayakan & Kuota Layanan**:
   - **Gemini Vision API**: Tersedia pada *Free Tier* Google AI Studio untuk model seri Flash (`gemini-flash-latest`, `gemini-3.1-flash-lite`) dengan batas permintaan per menit/hari yang memadai untuk prototipe dan pengujian; sistem otomatis memilih model cadangan bila salah satu model mengembalikan status sibuk (`503`).
   - **Hugging Face ZeroGPU**: Mode anonim membatasi sekitar ~60 detik GPU/hari per IP publik, sedangkan penambahan token akun gratis meningkatkan kuota sekitar 5x lipat (~5 menit/hari). Aplikasi menyediakan panel pengecekan langsung di tab Profil.
   - **Supabase Free Tier**: Proyek gratis dapat di-*pause* otomatis setelah 7 hari tanpa trafik; risiko ini telah dimitigasi penuh oleh `localAccountStore.ts` beserta sinkronisasi balik otomatis `syncLocalDataToSupabase()`.
2. **Keamanan & Kepatuhan Privasi (UU PDP No. 27 Tahun 2022)**:
   - Seluruh tabel dan objek Storage di Supabase menerapkan *Row Level Security* ketat berbasis `auth.uid()`, serta URL gambar menggunakan *signed URL* sementara (3600 detik).
   - Berkas `.env` dikecualikan melalui `.gitignore` agar kunci API tidak bocor ke repositori publik. Untuk distribusi produksi komersial di masa depan, kunci `EXPO_PUBLIC_GEMINI_API_KEY` dan token HF direkomendasikan untuk dipindahkan sepenuhnya ke variabel rahasia Supabase Edge Function.
   - Hak subjek data untuk menghapus data pribadi dipenuhi melalui fitur **Hapus semua data** pada `AccountScreen`.

---

## 05. WIREFRAME & ANALISIS RISIKO

### 5.1 Peta Rute Navigasi (Route Map)

```mermaid
flowchart TD
    Root[App.tsx: GestureHandlerRootView + AuthProvider] --> Gate{Status Sesi User}
    Gate -- "Belum Login" --> Auth[AuthStack]
    Auth --> Login[LoginScreen 'Masuk / Mode Demo']
    Login -->|Daftar akun| Register[RegisterScreen 'Daftar Akun']
    Register -->|Berhasil / Prefill Email| Login

    Gate -- "Login Cloud / Akun Lokal / Demo" --> Main[MainTab + FloatingDock]
    Main --> Tab1[ClosetTab: ClosetScreen 'Lemari']
    Main --> Tab2[TryOnTab: TryOnStack 'Studio Try-On']
    Main --> Tab3[ProfileTab: AccountScreen 'Profil']

    Tab2 --> S1[PhotoUploadScreen 'Studio']
    S1 -.->|Buka Kamera| Cam[CameraFrameModal: Frame Setengah Badan + Timer]
    S1 -->|Lanjut ukuran| S2[SizeInputScreen 'Ukuran & AI Scan']
    S2 -->|Proses Try-On| S3[ResultScreen 'Model & Pinch-to-Zoom']
    Tab1 -->|Ketuk Pakaian| S1
    S3 -->|Ubah ukuran| S2
    S3 -->|Coba pakaian lain| S1
```

### 5.2 Tata Letak Komponen Utama (Wireframe Tekstual)

1. **`LoginScreen` & `RegisterScreen`**:
   - `LoginScreen`: Monogram FitCheck → Kartu Input Email & Password (dengan ikon mata tampil/sembunyi) → Tombol utama `Masuk` → Baris sekunder `Daftar akun` & `Mode Demo`.
   - `RegisterScreen`: `TopBar` kembali → Header pengantar → Kartu *Informasi Akun* (Nama Lengkap, Email, Password, Konfirmasi Password tervalidasi langsung) → Kartu *Profil Tubuh Awal (Opsional)* (Tinggi & Lingkar Dada) → Tombol `Buat Akun Sekarang`.
2. **`PhotoUploadScreen` ("Studio") & `CameraFrameModal`**:
   - Panggung layar penuh menampilkan siluet pemandu setengah badan (atau foto tubuh terpilih + tombol `Frame On/Off`) → Tag miniatur pakaian terpilih → Panel bawah berisi carousel (`Kamera`, `Galeri`, dan daftar pakaian dari Lemari) → Tombol `Lanjut ukuran`.
   - `CameraFrameModal`: Header instruksi + tombol siklus timer (`3d/5d/10d/Off`) → Live `CameraView` dengan siluet SVG setengah badan / kaos + overlay angka hitung mundur besar → Bar bawah (`Galeri`, tombol Shutter/Batal, `Depan/Belakang`).
3. **`SizeInputScreen` ("Ukuran")**:
   - `TopBar` (`Kembali` | `Ukuran` | `Simpan`) → Kartu **Ukuran Tubuh** (menampilkan hasil *Profil Tersimpan* atau *Gemini Vision Body Scan*, ringkasan 4 metrik, tombol putar scan ulang, dan lipatan *Edit Manual*) → Pemilih **Kategori Pakaian** (`Atasan` | `Outer / Kemeja` | `Celana`) → Bagian **Pilih Ukuran** + tombol `Scan Size Chart` + banner *Rekomendasi AI ★* + chip ukuran + input nama pakaian opsional + stepper dimensi datar → Chip **Karakter Bahan** → Tombol `Proses Try-On`.
4. **`ResultScreen` ("Model")**:
   - Kanvas `GestureDetector` mendukung *pinch-to-zoom* (50%–400%), *pan*, dan *double-tap* di atas foto hasil AI (atau `GarmentCutoutOverlay` bersiluet rapi) → Pin pakaian di kiri & pin kelonggaran di kanan → Banner status AI + tombol `Generate AI` ulang (bila mode simulasi) → Baris kontrol (`Label Fit · Ease` & `Skala %` *real-time*) → Carousel slot (`Hasil AI/Simulasi`, `Tubuh`, `Kaos`) → Baris aksi utama `Simpan ke Galeri` & `Bagikan` → Modal bawah berisi metrik lengkap dan **Tabel Perbandingan Ukuran Interaktif (S–XXL)**.
5. **`ClosetScreen` ("Lemari") & `AccountScreen` ("Profil")**:
   - `ClosetScreen`: `TopBar` (`Segarkan` | `Lemari` | `Unggah`) → Segmen `Kaos / Hasil` → Deretan chip filter kategori & bahan → Grid 2 kolom kartu pakaian (ikon hapus satuan di kiri atas, favorit hati di kanan atas, label nama & cm di bawah) + modal pratinjau penuh.
   - `AccountScreen`: Kartu identitas (Nama Lengkap, Email, Status Sinkronisasi Cloud/Lokal) → Grid metrik *Ukuran Tubuh Tersimpan* (mode baca & edit) → Kartu *Status & Kuota AI Hugging Face* (input token `hf_...` & cek kuota) → Tombol `Keluar akun` & `Hapus semua data`.

### 5.3 Matriks Risiko Teknis & Mitigasi yang Diterapkan

| Kode | Risiko / Kendala Teknis | Tingkat | Strategi Mitigasi pada Arsitektur Saat Ini |
| :--- | :--- | :---: | :--- |
| **R-01** | Proyek Supabase Free Tier ter-pause otomatis menyebabkan gagal daftar/login (`hostname could not be found`) | Tinggi | **Teratasi**: Sistem autentikasi & penyimpanan lokal persisten (`localAccountStore.ts`) otomatis mengambil alih saat DNS/jaringan gagal, lalu menyinkronkan data kembali via `syncLocalDataToSupabase()` ketika cloud aktif. |
| **R-02** | Antrean panjang atau batas kuota habis pada GPU publik Hugging Face `IDM-VTON` | Tinggi | **Teratasi**: Arsitektur VTON berlapis + fallback instan ke `GarmentCutoutOverlay` (siluet SVG terpotong rapi sesuai proporsi fit) + tombol *Generate AI* ulang + panel token HF di tab Profil untuk menaikkan kuota 5x. |
| **R-03** | Unggahan foto kamera modern (5–8 MB) lambat dan rawan gagal pada jaringan seluler / WinterCG `fetch` | Tinggi | **Teratasi**: `optimizeLocalImageUri()` (`expo-image-manipulator`) mengecilkan foto ke maks `1080px` JPEG sebelum baca biner `expo-file-system` `File.bytes()` yang 100% kompatibel dengan Expo SDK 58. |
| **R-04** | Deprekasi nama model Gemini pada akun Google AI Studio baru (`404` / `503`) | Sedang | **Teratasi**: Rotasi model otomatis (`gemini-flash-latest` → `gemini-3.1-flash-lite` → `gemini-3-flash-preview`) dengan fallback deterministik apabila seluruh endpoint sibuk. |
| **R-05** | Ketidaksesuaian visual AI generatif dengan ukuran matematis sebenarnya | Sedang | **Teratasi**: Keputusan ukuran (*Snug / Regular / Loose*, peringatan bahu/pinggang, dan tabel perbandingan S–XXL) dihitung secara deterministik melalui rumus penjahitan di `estimator.ts` dan diuji otomatis oleh `scripts/estimator.test.mjs`. |
| **R-06** | Eksposur kunci `EXPO_PUBLIC_*` pada paket aplikasi jika dirilis komersial | Sedang | **Mitigasi Lanjutan**: Aman untuk lingkungan pengembangan/akademis (`.env` di-ignore oleh Git); untuk distribusi toko aplikasi publik, pindahkan pemanggilan Gemini & HF sepenuhnya ke dalam Supabase Edge Function. |
