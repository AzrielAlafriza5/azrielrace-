# AZRIL RACING + AZRIL CONTROLLER

Ekosistem game balap 3D multiplayer lokal untuk laptop (Windows 11 / macOS / Linux) yang dimainkan menggunakan hingga **4 smartphone Android/iPhone sebagai wireless controller** langsung melalui browser tanpa instalasi.

## Fitur Utama

- **Main Console Laptop (`/`)**: Game balap 3D bergaya arcade (Three.js + React Three Fiber) dengan mode **1–4 Player Split-Screen**, 8 mobil di **3D Garage**, 4 sirkuit (`GREEN VALLEY`, `NEON CITY`, `DESERT RUSH`, `SKY CIRCUIT`), serta 5 power-up item (`Speed Boost`, `Shield`, `Oil Trap`, `Rocket`, `Slow Down`).
- **Multiplayer QR Code Join (`/lobby` -> `/controller?room=...&token=...`)**: Laptop membuat Room ID + Token + QR Code dinamis. Smartphone yang scan QR Code otomatis bergabung dan mendapatkan slot unik `PLAYER 1`..`PLAYER 4` dengan warna identitas masing-masing (Cyan, Magenta, Lime, Orange).
- **AZRIL CONTROLLER (`/controller` & `/controller-standalone`)**: Virtual gamepad horizontal fullscreen dengan Pointer Events multitouch, kalibrasi analog, haptic feedback, opsi Kiri/Kanan, auto-neutral safety saat putus/blur, serta halaman **Test Mode (`/test`)**.
- **Optimasi Laptop Intel Core i3 / RAM 8GB**: Single `<Canvas>` scissor split-screen renderer, instanced scenery, pooled particles, dan preset grafis `LOW` / `MEDIUM` / `HIGH`.

## Menjalankan di Laptop (Wi-Fi Lokal)

1. Pastikan laptop dan smartphone terhubung pada jaringan **Wi-Fi / Hotspot yang sama**.
2. Jalankan aplikasi:
   ```bash
   npm install
   npm run dev
   ```
3. Buka `http://localhost:3000` di browser laptop.
4. Klik **PLAY LOCAL MULTIPLAYER** lalu scan **QR Code** dari kamera smartphone.
   - Untuk port Windows Firewall jika HP belum bisa mengakses laptop: izinkan port TCP `3000` (dan `3001` bila menjalankan `npm run server` terpisah).

## Kontrol Keyboard Cadangan (Solo / Player 1)

- `W` / `ArrowUp`: Gas
- `S` / `ArrowDown`: Rem / Mundur
- `A` / `D` atau `ArrowLeft` / `ArrowRight`: Belok
- `Space`: Drift (tahan di tikungan untuk Mini-Turbo)
- `Shift`: Nitro Boost
- `E`: Gunakan Power-Up Item
- `H`: Klakson (Horn)
- `Esc`: Pause / Resume
