# CPU Scheduling Visualizer & Interactive Simulator

Simulator penjadwalan proses CPU berbasis web yang memvisualisasikan eksekusi algoritma sistem operasi secara bertahap per milidetik (*tick-by-tick*). Proyek ini dibangun untuk mempermudah analisis perbandingan performa antaralgoritma melalui *Gantt Chart* dinamis, pemantauan antrean *real-time*, dan kalkulasi metrik penjadwalan.

🔗 **Live Demo:** [Klik Disini]( https://tengkufahreza6-dev.github.io/os-scheduling-visualizer/)

---

## Fitur Utama

1. **Empat Algoritma Penjadwalan Standar**
   - **FCFS (*First-Come, First-Served*)** — *Non-Preemptive*
   - **SJF (*Shortest Job First*)** — *Non-Preemptive*
   - **SRTF (*Shortest Remaining Time First*)** — *Preemptive*
   - **Round Robin (RR)** — *Preemptive* dengan konfigurasi *Time Quantum* kustom (`>= 1 ms`)

2. **Visualisasi Pipeline Eksekusi Per Milidetik**
   - Pelacakan aliran proses secara langsung dari **Future Arrivals** → **Ready Queue** → **CPU Core**.
   - Indikator status peristiwa pada setiap satuan waktu: `EXECUTING`, `PREEMPTED`, `CPU IDLE`, dan `COMPLETED`.
   - Kontrol *playback* interaktif: **Play / Pause**, **Step +1 ms**, **Lompat Akhir**, **Reset ke t=0**, serta pengaturan kecepatan simulasi (`0.08s/ms` hingga `1s/ms`).

3. **Gantt Chart & Manipulasi Dataset Langsung**
   - *Hover inspection* pada setiap blok *Gantt Chart* untuk melihat waktu mulai, waktu selesai, dan durasi eksekusi.
   - *Inline editing* langsung pada sel **Arrival Time** dan **Burst Time** di tabel input tanpa perlu menghapus dan mengetik ulang proses.

4. **Kalkulasi Metrik & Tabel Komparasi Lintas Algoritma**
   - Menghitung **Completion Time (CT)**, **Turnaround Time (TAT)**, **Waiting Time (WT)**, **Response Time (RT)**, **CPU Utilization (%)**, dan jumlah **Context Switches**.
   - Tabel perbandingan otomatis yang mengeksekusi keempat algoritma pada dataset aktif dan menyoroti nilai metrik paling optimal.

---

## Struktur Direktori

```text
├── index.html          # Struktur antarmuka dan tata letak panel simulasi
├── css/
│   └── style.css       # Styling dark-mode, layout grid, dan animasi transisi
├── js/
│   ├── algoritma.js    # Mesin simulasi berbasis tick (FCFS, SJF, SRTF, RR)
│   └── app.js          # Pengendali state UI, playback timer, dan rendering DOM
└── README.md           # Dokumentasi proyek
```

---

## Teknologi yang Digunakan

- HTML5 & CSS3 (CSS Grid, Flexbox, Custom Properties, Keyframe Animations)
- Vanilla JavaScript (ES6 Modules) — dibangun murni tanpa framework atau library eksternal agar ringan dan mudah dijalankan di browser mana pun.

---

## Cara Menjalankan Secara Lokal

Karena proyek ini menggunakan ES6 Modules (`type="module"`), jalankan melalui *local web server* agar tidak terblokir kebijakan CORS browser.

1. Clone repositori ini:

   ```bash
   git clone https://github.com/tengkufareza6-dev/<nama-repo>.git
   cd <nama-repo>
   ```

2. Buka folder proyek menggunakan VS Code, lalu jalankan ekstensi **Live Server** pada file `index.html` (atau letakkan folder di dalam direktori `www/` pada Laragon dan akses via `http://localhost/<nama-repo>`).

---

## Rencana Pengembangan Lanjutan (Backlog)

- [ ] Penambahan algoritma *Priority Scheduling* (*Preemptive* & *Non-Preemptive*).
- [ ] Preset skenario kasus uji klasik (*Convoy Effect*, *Starvation*, dan *High Context-Switch Overhead*).
- [ ] Fitur ekspor hasil perhitungan tabel ke format `.csv`.