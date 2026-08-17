<div align="center">

# 🌟 Paimon.moe Scraper, CLI & REST API (Full Edition)

**A High-Performance, Zero-Dependency Genshin Impact Scraper & REST API Server**

[![Node.js](https://img.shields.io/badge/Node.js-v18+-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-blue?style=flat)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Creator](https://img.shields.io/badge/Creator-Lann-orange?style=flat)](#)

</div>

---

## 📖 Tentang Project

Project ini adalah engine scraper data [paimon.moe](https://paimon.moe) yang ditulis menggunakan **Pure JavaScript (Node.js)** tanpa membutuhkan headless browser (seperti Puppeteer/Selenium) maupun dependensi pihak ketiga (*Zero Dependencies*).

Project ini menggabungkan **3 fungsionalitas utama dalam satu file (`index.js`)**:
1. **Engine Scraper**: Mengekstrak data Genshin Impact (Timeline Banner, Karakter + Stats & Ascension, Senjata + Skill Pasif & Substat, 5 Bagian Artefak + Icon, Katalog 513 Item, Jadwal Rotasi Domain Harian, dan 750+ Perabotan Teapot) langsung dari bundle JavaScript statis paimon.moe dalam waktu ~2 detik.
2. **Interactive CLI Tool**: Menampilkan preview ringkas ataupun dump JSON penuh langsung di terminal.
3. **REST API Web Server**: Server API mandiri dengan fitur multi-filter, pencarian fleksibel, auto-cache, dan dukungan CORS.

---

## ✨ Fitur Utama & Kelengkapan Data

- ⚡ **Ultra Fast & Lightweight**: Mengekstrak 1.700+ entitas data lengkap dalam waktu kurang dari 2 detik.
- 📦 **Zero External Dependencies**: Menggunakan library bawaan Node.js (`http`, `fs`, `url`, `path`). Anda tidak perlu menjalankan `npm install`.
- 🛡️ **Future-Proof & Resilient**:
  - **Dynamic Multi-Page Chunk Discovery**: Kebal terhadap perubahan hash atau nama file bundle pada patch-patch baru Genshin Impact.
  - **Robust Quote & Schema Parser**: Menangani single quote, double quote, backtick, dan urutan properti hasil minifikasi.
  - **Graceful Cache Fallback**: Jika server target down atau offline, API tetap berjalan normal melayani data dari cache lokal terakhir.
- 🎯 **Full Data Extraction**:
  - 🎪 **Timeline Events & Banners**: 27+ event aktif & mendatang, tanggal mulai/selesai, gambar banner, dan tautan HoYoLAB.
  - 👤 **Characters**: 121 karakter lengkap dengan Max Stats (HP, ATK, DEF Lv.90), Buku Talenta, Weekly Boss drop, Common drops, dan rincian 6 Fase Ascension (Local Specialty, Boss Mats, Gems, Mora).
  - ⚔️ **Weapons**: 249 senjata lengkap dengan Tipe, Rarity, Base ATK Lv.1, Sub-stat, Source (Wish, Crafting, BP, Event), Lore Description, Nama & Deskripsi Efek Skill Pasif (Refinement 1-5), dan 6 Fase Ascension.
  - 🛡️ **Artifacts**: 45 set artefak lengkap dengan Rarity, Domain Asal, Efek Bonus 2-Piece / 4-Piece, Nama ke-5 Bagian (*Flower, Plume, Sands, Goblet, Circlet*), serta URL icon untuk seluruh bagian.
  - 📦 **Items & Materials**: 513 item Genshin Impact lengkap dengan hari farming (*Monday, Tuesday*, dll), Rarity, Parent Material, dan URL icon.
  - 📅 **Farming Schedule**: Jadwal rotasi harian material buku talenta dan material kenaikan senjata (Senin/Kamis, Selasa/Jumat, Rabu/Sabtu, dan Minggu).
  - 🏰 **Domains**: 12 kompleks domain lengkap dengan sub-level, Adventure Rank (AR), dan level monster.
  - 🪑 **Furnishings (Teapot)**: 750+ perabotan Serenitea Pot & set pendamping beserta Load, Energy, Kategori, dan Tipe.
- 🔍 **Advanced API Filtering**: Dukungan query filter multi-parameter (elemen, senjata, rarity, hari farming, kategori, fuzzy search).
- 🔤 **Flexible ID & Name Matcher**: Mendukung pencarian ID fleksibel (misal: `raiden_shogun`, `Raiden Shogun`, `raiden-shogun`, atau `raidenshogun` semuanya valid).
- 🌐 **CORS Enabled**: Siap diakses langsung dari frontend React, Vue, Svelte, Next.js, Flutter, maupun web HTML biasa.

---

## 📋 Persyaratan Sistem

- **Node.js**: Versi `18.0.0` atau yang lebih baru (Sudah mendukung native `fetch`).
- **Sistem Operasi**: Windows, macOS, atau Linux.

---

## 🚀 Panduan Penggunaan CLI

Buka terminal di folder project dan gunakan perintah berikut:

### 1. Scrape & Tampilan JSON Ringkas (Default)
Mengambil data terbaru, menyimpan ke `paimon_data.json`, dan mencetak contoh data per kategori di terminal agar pas di satu layar.
```bash
node index.js
# atau
npm run scrape
```

### 2. Tampilkan Seluruh Data JSON Lengkap
Mencetak seluruh baris data JSON lengkap ke terminal (cocok untuk piping `| jq` atau redirect output ke file).
```bash
node index.js --all
# atau
npm run scrape:all
```

### 3. Bantuan Perintah CLI
```bash
node index.js --help
```

---

## 🌐 Panduan Menjalankan REST API Server

### 1. Menjalankan Server (Port Default: 3000)
```bash
node index.js --serve
# atau
npm start
```
Server akan aktif di: **`http://localhost:3000`**

### 2. Menjalankan Server di Custom Port
```bash
node index.js --serve --port 8080
```
Server akan aktif di: **`http://localhost:8080`**

---

## 📚 Dokumentasi Endpoint REST API

### Ringkasan Endpoint

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api` | Root endpoint, dokumentasi, dan ringkasan metadata |
| `GET` | `/api/all` | Mengambil seluruh database lengkap dalam 1 file JSON |
| `GET` | `/api/timeline` | Daftar timeline event & banner aktif/mendatang (`?search=`) |
| `GET` | `/api/characters` | Daftar seluruh karakter (`?element=&weapon=&rarity=&search=`) |
| `GET` | `/api/characters/:id` | Detail satu karakter lengkap beserta Stats & 6 Fase Ascension |
| `GET` | `/api/weapons` | Daftar seluruh senjata (`?type=&rarity=&search=`) |
| `GET` | `/api/weapons/:id` | Detail satu senjata lengkap beserta Skill Pasif & Ascension |
| `GET` | `/api/artifacts` | Daftar seluruh set artefak (`?search=`) |
| `GET` | `/api/artifacts/:id` | Detail satu set artefak (5 pieces & icon) |
| `GET` | `/api/items` | Katalog 513 material & item (`?rarity=&day=&search=`) |
| `GET` | `/api/items/:id` | Detail satu item material berdasarkan ID atau Nama |
| `GET` | `/api/farming` | Jadwal rotasi domain harian (`?day=monday/tuesday/wednesday/etc`) |
| `GET` | `/api/domains` | Daftar 12 kompleks domain Genshin (`?search=`) |
| `GET` | `/api/furnishing` | Daftar perabotan Serenitea Pot (`?category=&search=`) |
| `GET` | `/api/refresh` | Memaksa sistem melakukan live scrape ulang dan memperbarui cache |

---

### Detail & Contoh Request Endpoint

#### 1. Root & Metadata (`GET /api`)
Mengembalikan ringkasan data, status, dan panduan endpoint.
```bash
curl http://localhost:3000/api
```
**Response:**
```json
{
  "message": "Paimon.moe REST API by Lann (v2.0 Full Edition)",
  "creator": "Lann",
  "endpoints": { ... },
  "summary": {
    "total_events": 27,
    "total_characters": 121,
    "total_weapons": 249,
    "total_artifacts": 45,
    "total_items": 513,
    "total_furnishings": 750,
    "total_domains": 12,
    "last_updated": "2026-08-17T11:49:10.046Z"
  }
}
```

---

#### 2. Karakter & Material Talenta (`GET /api/characters`)
* **Query Parameter:**
  * `element` *(opsional)*: `pyro`, `hydro`, `electro`, `cryo`, `anemo`, `geo`, `dendro`
  * `weapon` *(opsional)*: `sword`, `claymore`, `polearm`, `bow`, `catalyst`
  * `rarity` *(opsional)*: `4`, `5`
  * `search` *(opsional)*: Pencarian nama atau ID karakter

```bash
# Filter karakter Electro Bintang 5 bertipe Polearm
curl "http://localhost:3000/api/characters?element=electro&rarity=5&weapon=polearm"

# Detail karakter Raiden Shogun (termasuk Stats Lv.90 & 6 Fase Ascension)
curl http://localhost:3000/api/characters/raiden_shogun
```

---

#### 3. Daftar Senjata (`GET /api/weapons`)
* **Query Parameter:**
  * `type` *(opsional)*: `sword`, `claymore`, `polearm`, `bow`, `catalyst`
  * `rarity` *(opsional)*: `1`, `2`, `3`, `4`, `5`
  * `search` *(opsional)*: Kata kunci nama senjata

```bash
# Filter semua Sword Bintang 5
curl "http://localhost:3000/api/weapons?type=sword&rarity=5"

# Detail satu senjata (termasuk Skill Pasif Refinement & Ascension)
curl http://localhost:3000/api/weapons/mistsplitter_reforged
```

---

#### 4. Set Artefak (`GET /api/artifacts`)
* **Query Parameter:**
  * `search` *(opsional)*: Kata kunci nama artefak

```bash
# Cari set Emblem
curl "http://localhost:3000/api/artifacts?search=emblem"

# Detail satu artefak (termasuk nama 5 piece & icon masing-masing)
curl http://localhost:3000/api/artifacts/emblem_of_severed_fate
```

---

#### 5. Katalog Items & Material (`GET /api/items`)
* **Query Parameter:**
  * `rarity` *(opsional)*: `1`, `2`, `3`, `4`, `5`
  * `day` *(opsional)*: `monday`, `tuesday`, `wednesday`, `thursday`, `friday`, `saturday`
  * `search` *(opsional)*: Kata kunci nama/ID item

```bash
# Cari item farming hari Senin
curl "http://localhost:3000/api/items?day=monday"

# Detail satu item
curl http://localhost:3000/api/items/teachings_of_freedom
```

---

#### 6. Jadwal Rotasi Farming Harian (`GET /api/farming`)
* **Query Parameter:**
  * `day` *(opsional)*: `monday`, `tuesday`, `wednesday`, `thursday`, `friday`, `saturday`, `sunday`

```bash
# Cek jadwal farming hari Senin / Kamis
curl "http://localhost:3000/api/farming?day=monday"
```

---

#### 7. Perabotan Teapot (`GET /api/furnishing`)
* **Query Parameter:**
  * `category` *(opsional)*: `Companion`, `Courtyard`, `Building`, dll.
  * `search` *(opsional)*: Kata kunci nama perabotan

```bash
curl "http://localhost:3000/api/furnishing?search=kazuha"
```

---

#### 8. Live Re-Scrape (`GET /api/refresh`)
Memaksa sistem melakukan scraping ulang ke paimon.moe dan memperbarui database lokal secara otomatis.
```bash
curl http://localhost:3000/api/refresh
```

---

## 💻 Contoh Integrasi (Frontend / Client)

### Menggunakan JavaScript (Fetch API)
```javascript
// Mengambil daftar karakter Pyro Bintang 5
async function getPyroCharacters() {
  const response = await fetch('http://localhost:3000/api/characters?element=pyro&rarity=5');
  const result = await response.json();
  console.log(result.data);
}

getPyroCharacters();
```

### Menggunakan cURL / Terminal
```bash
curl -s "http://localhost:3000/api/characters/furina" | jq .
```

---

## 📁 Struktur File Project

```text
PAIMON MOE/
├── index.js          # Core Engine (Scraper + CLI + REST API Server)
├── package.json      # Konfigurasi npm & run scripts
├── paimon_data.json  # Database lokal hasil scraping (Auto Generated)
└── README.md         # Dokumentasi resmi project
```

---

## ⚙️ Penanganan Error (Troubleshooting)

1. **Port Bentrok (`EADDRINUSE`)**:
   Jika port 3000 sedang dipakai oleh aplikasi lain, jalankan server dengan port berbeda:
   ```bash
   node index.js --serve --port 3001
   ```
2. **Koneksi Offline / Target Maintenance**:
   Scraper secara otomatis menggunakan data dari cache lokal `paimon_data.json` jika koneksi ke server target terputus.

---

## 📜 Lisensi & Credit

- **Creator:** Lann
- **Sumber Data:** [Paimon.moe](https://paimon.moe)
- **Lisensi:** [MIT License](LICENSE)
