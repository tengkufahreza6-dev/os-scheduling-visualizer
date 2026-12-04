// Core CPU scheduling algorithms (FCFS, SJF, RR)
// Core CPU scheduling algorithms (FCFS, SJF Non-Preemptive, Round Robin)

function cloneAndIndex(processes) {
  return processes.map((p, index) => ({
    pid: p.pid,
    arrival: Number(p.arrival),
    burst: Number(p.burst),
    originalIndex: index
  }));
}

function buildSummary(results, timeline) {
  const n = results.length;
  if (n === 0) {
    return {
      timeline: [],
      results: [],
      metrics: { avgWaitingTime: 0, avgTurnaroundTime: 0, cpuUtilization: 0 }
    };
  }

  // Urutkan tabel hasil berdasarkan urutan input awal agar mudah dibaca
  const sortedResults = [...results].sort((a, b) => a.originalIndex - b.originalIndex);

  const totalWT = sortedResults.reduce((sum, p) => sum + p.waiting, 0);
  const totalTAT = sortedResults.reduce((sum, p) => sum + p.turnaround, 0);
  const totalBurst = sortedResults.reduce((sum, p) => sum + p.burst, 0);

  const startTime = timeline.length > 0 ? timeline[0].start : 0;
  const endTime = timeline.length > 0 ? timeline[timeline.length - 1].end : 0;
  const totalDuration = endTime - startTime;

  const cpuUtilization = totalDuration > 0 ? (totalBurst / totalDuration) * 100 : 0;

  return {
    timeline,
    results: sortedResults.map(({ originalIndex, ...rest }) => rest),
    metrics: {
      avgWaitingTime: Number((totalWT / n).toFixed(2)),
      avgTurnaroundTime: Number((totalTAT / n).toFixed(2)),
      cpuUtilization: Number(cpuUtilization.toFixed(2))
    }
  };
}

/**
 * 1. First-Come, First-Served (FCFS) - Non-Preemptive
 */
export function runFCFS(processes) {
  const queue = cloneAndIndex(processes).sort((a, b) => {
    if (a.arrival !== b.arrival) return a.arrival - b.arrival;
    return a.originalIndex - b.originalIndex;
  });

  const timeline = [];
  const results = [];
  let currentTime = 0;

  for (const proc of queue) {
    if (currentTime < proc.arrival) {
      timeline.push({ pid: 'IDLE', start: currentTime, end: proc.arrival });
      currentTime = proc.arrival;
    }

    const start = currentTime;
    const end = start + proc.burst;
    currentTime = end;

    timeline.push({ pid: proc.pid, start, end });

    const turnaround = end - proc.arrival;
    const waiting = turnaround - proc.burst;

    results.push({
      ...proc,
      completion: end,
      turnaround,
      waiting
    });
  }

  return buildSummary(results, timeline);
}

/**
 * 2. Shortest Job First (SJF) - Non-Preemptive
 */
export function runSJF(processes) {
  const remaining = cloneAndIndex(processes);
  const timeline = [];
  const results = [];
  let currentTime = 0;

  while (remaining.length > 0) {
    // Filter proses yang sudah tiba pada saat currentTime
    const available = remaining.filter(p => p.arrival <= currentTime);

    if (available.length === 0) {
      // Lompat ke waktu kedatangan proses paling awal berikutnya
      const nextArrival = Math.min(...remaining.map(p => p.arrival));
      timeline.push({ pid: 'IDLE', start: currentTime, end: nextArrival });
      currentTime = nextArrival;
      continue;
    }

    // Pilih burst time terkecil; tie-break dengan arrival lalu urutan input
    available.sort((a, b) => {
      if (a.burst !== b.burst) return a.burst - b.burst;
      if (a.arrival !== b.arrival) return a.arrival - b.arrival;
      return a.originalIndex - b.originalIndex;
    });

    const chosen = available[0];
    const idx = remaining.findIndex(p => p.originalIndex === chosen.originalIndex);
    remaining.splice(idx, 1);

    const start = currentTime;
    const end = start + chosen.burst;
    currentTime = end;

    timeline.push({ pid: chosen.pid, start, end });

    const turnaround = end - chosen.arrival;
    const waiting = turnaround - chosen.burst;

    results.push({
      ...chosen,
      completion: end,
      turnaround,
      waiting
    });
  }

  return buildSummary(results, timeline);
}

/**
 * 3. Round Robin (RR) - Preemptive
 */
export function runRoundRobin(processes, quantum) {
  const q = Number(quantum);
  if (!Number.isFinite(q) || q <= 0) {
    throw new Error('Time quantum harus berupa bilangan bulat positif (> 0).');
  }

  const list = cloneAndIndex(processes)
    .map(p => ({ ...p, remainingBurst: p.burst }))
    .sort((a, b) => {
      if (a.arrival !== b.arrival) return a.arrival - b.arrival;
      return a.originalIndex - b.originalIndex;
    });

  const timeline = [];
  const results = [];
  const readyQueue = [];
  let currentTime = 0;
  let pointer = 0; // Penunjuk proses di `list` yang belum masuk readyQueue

  while (results.length < list.length) {
    // Masukkan semua proses yang tiba <= currentTime ke readyQueue
    while (pointer < list.length && list[pointer].arrival <= currentTime) {
      readyQueue.push(list[pointer]);
      pointer++;
    }

    if (readyQueue.length === 0) {
      // CPU Idle hingga proses berikutnya tiba
      const nextArrival = list[pointer].arrival;
      timeline.push({ pid: 'IDLE', start: currentTime, end: nextArrival });
      currentTime = nextArrival;
      continue;
    }

    const currentProc = readyQueue.shift();
    const execTime = Math.min(q, currentProc.remainingBurst);
    const start = currentTime;
    const end = start + execTime;

    currentTime = end;
    currentProc.remainingBurst -= execTime;

    // Gabungkan blok timeline jika proses yang sama berjalan berturut-turut
    const lastBlock = timeline[timeline.length - 1];
    if (lastBlock && lastBlock.pid === currentProc.pid && lastBlock.end === start) {
      lastBlock.end = end;
    } else {
      timeline.push({ pid: currentProc.pid, start, end });
    }

    // Masukkan proses baru yang tiba selama rentang eksekusi [start, end]
    while (pointer < list.length && list[pointer].arrival <= currentTime) {
      readyQueue.push(list[pointer]);
      pointer++;
    }

    if (currentProc.remainingBurst > 0) {
      readyQueue.push(currentProc);
    } else {
      const turnaround = end - currentProc.arrival;
      const waiting = turnaround - currentProc.burst;
      results.push({
        ...currentProc,
        completion: end,
        turnaround,
        waiting
      });
    }
  }

  return buildSummary(results, timeline);
}