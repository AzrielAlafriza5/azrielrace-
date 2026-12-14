# AZRIL RACING & CONTROLLER — WebSocket Protocol (`v1.0`)

Protokol komunikasi real-time menggunakan satu server Node.js WebSocket terintegrasi di jalur `/ws` (port `3000` pada `server.ts`, dan opsi standalone port `3001` pada `server/index.ts`).

## 1. Koneksi WebSocket

- **Console Host (Laptop)**:
  `ws://<HOST>:<PORT>/ws?role=console`
- **Smartphone Controller (via QR Code Room)**:
  `ws://<HOST>:<PORT>/ws?role=controller&room=ROOM1234&token=ABCDEF&session=sess_xxx`
- **Standalone Controller (Stage 1 / Test Mode)**:
  `ws://<HOST>:<PORT>/ws?role=controller&id=player1`

## 2. Format Input Controller (`v1.0`)

```json
{
  "type": "controller_input",
  "protocolVersion": "1.0",
  "controllerId": "player1",
  "roomId": "ROOM1234",
  "timestamp": 1730000000000,
  "analog": {
    "x": 0.0,
    "y": 0.0,
    "steering": 0.0
  },
  "buttons": {
    "accelerate": false,
    "brake": false,
    "drift": false,
    "item": false,
    "boost": false,
    "horn": false,
    "start": false,
    "select": false,
    "leftTrigger": false,
    "rightTrigger": false
  }
}
```

## 3. Keamanan Isolasi Slot & Watchdog

- Server mengunci `controllerId` (`player1`..`player4`) berdasarkan slot yang diberikan saat registrasi room sehingga dua smartphone tidak pernah berbagi nomor pemain yang sama dan tidak bisa memalsukan `controllerId` pemain lain.
- Jika koneksi controller terputus atau diam saat tombol aktif (> 3.5 detik), server mengirim paket netral dan menyinkronkan status `disconnected` / `waiting` ke seluruh room melalui event `room_state`.
- Jika controller melakukan reconnect dengan `sessionToken` yang sama, server mengembalikan slot `PLAYER X` sebelumnya.
