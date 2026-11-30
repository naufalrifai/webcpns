# Website Simulasi CAT CPNS 2026 (Gratis & Auto-Update Harian)

Website latihan soal CAT CPNS yang disesuaikan dengan **KepmenPANRB No. 674 Tahun 2026** dan diperbarui otomatis setiap hari menggunakan **YouTube Search + Gemini AI + GitHub Actions** (semuanya gratis).

## Fitur Utama
- **Kisi-Kisi SKD 2026 Terbaru**:
  - **TWK**: Empat Konsensus Kebangsaan, Bahasa Indonesia (analisis bacaan), Nasionalisme, Integritas, Bela Negara.
  - **TIU**: Penalaran Induktif (baru 2026), Penalaran Matriks (baru 2026), Perbandingan Kuantitatif 2–3 data, Silogisme, Analitis, Numerik.
  - **TKP**: Adaptasi terhadap Perkembangan TIK (baru 2026), Pelayanan Publik, Profesionalisme, Jejaring Kerja, Sosial Budaya, Anti-Radikalisme.
- **Pencarian Channel YouTube Otomatis**: Script mencari video/Shorts CPNS 2026 terbaru secara otomatis tanpa perlu daftar channel manual.
- **Mode Simulasi CAT**: Timer hitung mundur, navigasi nomor soal, hitung skor TWK/TIU/TKP otomatis, dan pembahasan lengkap.

## Cara Menjalankan di Komputer (Lokal)
Jalankan perintah ini di folder proyek:
```bash
python -m http.server 8000
```
Lalu buka browser ke `http://localhost:8000`.

## Cara Deploy Gratis + Aktifkan Auto-Update Harian (5 Menit)
1. **Upload proyek ini ke GitHub** (buat repository **Public** agar GitHub Actions & GitHub Pages 100% gratis).
2. **Aktifkan GitHub Pages**:
   - Buka **Settings → Pages** → Source: **Deploy from a branch** → pilih `main` / `/ (root)`.
3. **Siapkan 2 API Key Gratis**:
   - `GEMINI_API_KEY`: Buat gratis di [Google AI Studio](https://aistudio.google.com/apikey).
   - `YOUTUBE_API_KEY`: Buat gratis di [Google Cloud Console](https://console.cloud.google.com/) → aktifkan **YouTube Data API v3** → buat API Key.
4. **Masukkan ke GitHub Secrets**:
   - Buka **Settings → Secrets and variables → Actions → New repository secret**.
   - Tambahkan `GEMINI_API_KEY` dan `YOUTUBE_API_KEY`.
5. **Uji Jalankan**:
   - Buka tab **Actions** → pilih **Auto-Update Soal CPNS 2026** → klik **Run workflow**.
   - Setelah itu, workflow akan berjalan otomatis setiap hari pukul **05:00 WIB**.
