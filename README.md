# FitCheck AI — Virtual Closet & AI Fitting Studio

<p align="center">
  <img src="https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=900&auto=format&fit=crop&q=80" alt="FitCheck AI Banner" width="100%" style="border-radius: 12px; max-height: 280px; object-fit: cover;" />
</p>

<p align="center">
  <strong>Aplikasi Mobile Uji Coba Pakaian Virtual (AI Virtual Try-On), Pemindai Proporsi Tubuh AI, & Lemari Digital untuk Kaos dan Atasan.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo-SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo" />
  <img src="https://img.shields.io/badge/React_Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React Native" />
  <img src="https://img.shields.io/badge/TypeScript-6.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-Auth_&_Storage-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Gemini_Vision-AI_Body_&_OCR-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Gemini Vision" />
</p>

---

## Tentang FitCheck AI

**FitCheck AI** dirancang untuk menjawab masalah utama saat membeli pakaian secara daring: *"Ukuran apa yang paling pas di badan saya?"* dan *"Bagaimana tampilannya saat dipakai?"*.

Aplikasi ini menggabungkan **4 kapabilitas inti** dalam satu alur kerja:
1. **Kamera Pemandu Setengah Badan & Timer**: Mengambil foto tubuh dan kaos dengan *overlay* siluet bahu, dada, dan pinggang beserta timer otomatis (`3d / 5d / 10d / Off`).
2. **AI Body Scan & AI Size Chart OCR (Gemini Vision)**: Memperkirakan ukuran tubuh otomatis dari foto setengah badan (atau memakai ukuran profil tersimpan) serta mengekstrak angka dari screenshot *size chart* toko online.
3. **Smart Fit Estimator & Size Recommender**: Menghitung kelonggaran dada (*chest ease*), merekomendasikan ukuran terbaik (`S / M / L / XL / XXL`), dan memberi peringatan area bahu & pinggang.
4. **AI Virtual Try-On (`IDM-VTON`) & Interactive Stage**: Merender pakaian ke foto tubuh pengguna dengan dukungan *pinch-to-zoom* bebas (50%–400%), geser (*pan*), simpan ke galeri HP, dan bagikan (*share*).

---

## Fitur Utama

- **Autentikasi Hybrid Cloud + Lokal Permanen**:
  - Halaman **Daftar Akun (`RegisterScreen`)** dan **Masuk (`LoginScreen`)** terintegrasi dengan Supabase Auth, dilengkapi penyimpanan akun lokal persisten (*offline-ready*) saat server cloud sedang *paused* atau tanpa jaringan, serta sinkronisasi otomatis ke cloud saat kembali terhubung.
  - Mendukung **Mode Demo** instan untuk pengujian cepat tanpa registrasi.
- **Kamera Berpemandu (`CameraFrameModal`)**:
  - Siluet khusus setengah badan (kepala–bahu–dada–pinggang) dan siluet kaos datar.
  - Hitung mundur otomatis dengan getaran *haptic* dan efek *flash* layar.
- **Optimasi Gambar Otomatis (`expo-image-manipulator`)**:
  - Mengecilkan dimensi foto kamera resolusi tinggi ke maks `1080px` sebelum diunggah ke server AI dan penyimpanan cloud sehingga proses jauh lebih cepat dan hemat data.
- **AI Body Scan, Rekomendasi Ukuran, & OCR Size Chart**:
  - Memprioritaskan ukuran profil tersimpan pengguna, dengan opsi **Scan Ulang AI** via Gemini Vision kapan saja.
  - **Scan Size Chart**: Pilih screenshot tabel ukuran dari marketplace untuk mengekstrak seluruh ukuran secara otomatis.
- **Layar Hasil Interaktif (`ResultScreen`)**:
  - Gestur *pinch-to-zoom* in/out bebas, geser 1–2 jari, dan *double-tap* menggunakan `react-native-gesture-handler` v3 & `react-native-reanimated` v4.
  - Fallback **Mode Simulasi Komposit** otomatis + tombol **Generate AI** ulang jika kuota GPU publik sedang antre.
  - Tombol **Simpan ke Galeri** (`expo-media-library`) dan **Bagikan** (`expo-sharing`).
- **Tab Lemari (`ClosetScreen`) & Profil (`AccountScreen`)**:
  - Menyimpan koleksi kaos (dengan label nama/ukuran, filter karakter bahan, favorit per akun, dan hapus satuan) serta riwayat hasil try-on.
  - Panel pemeriksa **Status & Kuota AI Hugging Face** langsung di tab Profil.

---

## Rumus & Logika Fit Estimator

Diatur pada [`src/utils/estimator.ts`](src/utils/estimator.ts):

$$\text{Chest Ease (cm)} = (2 \times \text{garment.chest\_width}) - \text{body.chest}$$

| Karakter Bahan | Snug Fit (Ketat) | Regular Fit (Pas Ideal) | Loose Fit (Oversized) |
| :--- | :---: | :---: | :---: |
| **Kaku** | $< 6\text{ cm}$ | $6 \le \text{ease} \le 16\text{ cm}$ | $> 16\text{ cm}$ |
| **Semi Stretch** | $< 5\text{ cm}$ | $5 \le \text{ease} \le 16\text{ cm}$ | $> 16\text{ cm}$ |
| **Stretch** | $< 4\text{ cm}$ | $4 \le \text{ease} \le 16\text{ cm}$ | $> 16\text{ cm}$ |

**Peringatan Proporsi Sekunder:**
- `garment.shoulder - body.shoulder < -1` → *"Sempit di bahu"*
- `garment.shoulder - body.shoulder > 3` → *"Jatuh longgar di bahu"*
- `(2 × garment.hem_width) - body.waist < 0` → *"Ketat di pinggang"*

---

## Arsitektur Navigasi & Struktur Proyek

```text
fitcheck-ai/
├── src/
│   ├── components/
│   │   ├── ui/                    # Sistem desain: Pill, CircleButton, TopBar, SegmentedControl, FloatingDock
│   │   └── CameraFrameModal.tsx   # Kamera live dengan siluet pemandu setengah badan & timer
│   ├── context/
│   │   └── AuthContext.tsx        # Sesi hybrid Supabase Cloud + Akun Lokal + Auto-Sync
│   ├── hooks/
│   │   └── useCloset.ts           # Pengelola koleksi kaos & hasil try-on (lokal + signed URL cloud)
│   ├── lib/
│   │   ├── localAccountStore.ts   # Penyimpanan akun, profil, & file lemari lokal + sinkronisasi cloud
│   │   └── supabase.ts            # Klien Supabase Auth, Postgres, & Storage
│   ├── navigation/
│   │   ├── AppNavigator.tsx       # AuthStack, MainTab (FloatingDock), & TryOnStack
│   │   └── types.ts               # Definisi tipe parameter navigasi
│   ├── screens/
│   │   ├── LoginScreen.tsx        # Halaman masuk & Mode Demo
│   │   ├── RegisterScreen.tsx     # Halaman pendaftaran akun baru & profil awal
│   │   ├── ClosetScreen.tsx       # Lemari kaos & hasil try-on (filter, favorit, hapus satuan)
│   │   ├── PhotoUploadScreen.tsx  # Studio pemilihan foto tubuh & kaos
│   │   ├── SizeInputScreen.tsx    # AI Body Scan, AI Size Chart OCR, & kalkulasi ukuran
│   │   ├── ResultScreen.tsx       # Panggung hasil AI dengan pinch-to-zoom, simpan galeri, & share
│   │   └── AccountScreen.tsx      # Profil ukuran tubuh, cek kuota Hugging Face, & hapus semua data
│   ├── utils/
│   │   ├── bodyScannerAi.ts       # Gemini Vision Body Scan, OCR Size Chart, & Size Recommender
│   │   ├── estimator.ts           # Perhitungan matematis kelonggaran pakaian
│   │   └── tryonApi.ts            # Optimasi gambar, klien Gradio IDM-VTON, & cek status kuota HF
│   └── theme.ts                   # Palet warna, tipografi, & radius studio
├── supabase/
│   ├── functions/process-tryon/   # Edge Function Deno untuk pemrosesan AI sisi server
│   └── schema.sql                 # Skema PostgreSQL, Row Level Security (RLS), & Private Bucket
├── PROPOSAL_PROYEK_AKHIR_FINAL.md # Dokumen spesifikasi sistem & analisis arsitektur lengkap
├── App.tsx
└── package.json
```

---

## Instalasi & Menjalankan Proyek

1. **Pasang dependensi:**
   ```bash
   npm install
   ```
2. **Konfigurasi environment:**
   ```bash
   cp .env.example .env
   ```
   Isi variabel pada `.env`:
   - `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY` — kredensial proyek Supabase (jalankan `supabase/schema.sql` pada SQL Editor Supabase).
   - `EXPO_PUBLIC_GEMINI_API_KEY` — API key Google AI Studio (gratis) untuk mengaktifkan Gemini Vision Body Scan & OCR Size Chart.
   - `EXPO_PUBLIC_HF_TOKEN` *(opsional)* — token Hugging Face (`hf_...`) untuk menambah kuota harian ZeroGPU `IDM-VTON` (juga dapat diatur langsung dari tab **Profil** di dalam aplikasi).
3. **Jalankan server pengembangan Expo:**
   ```bash
   npx expo start -c
   ```
4. **Verifikasi tipe TypeScript:**
   ```bash
   npx tsc --noEmit
   ```

---

## Lisensi

Didistribusikan di bawah lisensi MIT. Lihat berkas [`LICENSE`](LICENSE) untuk informasi selengkapnya.
