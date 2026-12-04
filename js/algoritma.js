// Core CPU scheduling simulation engine (FCFS, SJF, SRTF, Round Robin)

function cloneProcesses(processes) {
  return processes.map((p, index) => ({
    pid: String(p.pid),
    arrival: Number(p.arrival),
    burst: Number(p.burst),
    remaining: Number(p.burst),
    firstStart: null,
    completion: null,
    turnaround: 0,
    waiting: 0,
    response: 0,
    originalIndex: index
  }));
}

function buildFinalSummary(procs, timeline, steps) {
  const n = procs.length;
  if (n === 0) {
    return {
      timeline: [],
      results: [],
      steps: [],
      metrics: {
        avgWaitingTime: 0,
        avgTurnaroundTime: 0,
        avgResponseTime: 0,
        cpuUtilization: 0,
        contextSwitches: 0
      }
    };
  }

  const sortedResults = [...procs]
    .sort((a, b) => a.originalIndex - b.originalIndex)
    .map(({ originalIndex, remaining, firstStart, ...rest }) => rest);

  const totalWT = sortedResults.reduce((sum, p) => sum + p.waiting, 0);
  const totalTAT = sortedResults.reduce((sum, p) => sum + p.turnaround, 0);
  const totalRT = sortedResults.reduce((sum, p) => sum + p.response, 0);
  const totalBurst = sortedResults.reduce((sum, p) => sum + p.burst, 0);

  const startTime = timeline.length > 0 ? timeline[0].start : 0;
  const endTime = timeline.length > 0 ? timeline[timeline.length - 1].end : 0;
  const totalDuration = endTime - startTime;
  const cpuUtilization = totalDuration > 0 ? (totalBurst / totalDuration) * 100 : 0;

  let contextSwitches = 0;
  let lastActivePid = null;
  for (const block of timeline) {
    if (block.pid === 'IDLE') continue;
    if (lastActivePid !== null && lastActivePid !== block.pid) {
      contextSwitches++;
    }
    lastActivePid = block.pid;
  }

  return {
    timeline,
    results: sortedResults,
    steps,
    metrics: {
      avgWaitingTime: Number((totalWT / n).toFixed(2)),
      avgTurnaroundTime: Number((totalTAT / n).toFixed(2)),
      avgResponseTime: Number((totalRT / n).toFixed(2)),
      cpuUtilization: Number(cpuUtilization.toFixed(2)),
      contextSwitches
    }
  };
}

/**
 * Mesin simulasi berbasis tick (1 ms per iterasi)
 * Menghasilkan timeline presisi dan snapshot lengkap tiap milidetik.
 */
function simulateTickBased(processes, mode, quantum = 2) {
  const q = Number(quantum);
  if (mode === 'RR' && (!Number.isFinite(q) || q <= 0)) {
    throw new Error('Time quantum harus berupa bilangan bulat positif (> 0).');
  }

  const procs = cloneProcesses(processes);
  const totalProcs = procs.length;
  if (totalProcs === 0) return buildFinalSummary([], [], []);

  const timeline = [];
  const steps = [];
  const readyQueue = [];
  const arrivedSet = new Set();

  let currentTime = 0;
  let completedCount = 0;
  let activeProc = null;
  let rrSliceUsed = 0;

  const enqueueNewlyArrived = (time) => {
    const newlyArrived = procs
      .filter(p => p.arrival <= time && !arrivedSet.has(p.originalIndex) && p.remaining > 0)
      .sort((a, b) => {
        if (a.arrival !== b.arrival) return a.arrival - b.arrival;
        return a.originalIndex - b.originalIndex;
      });

    for (const p of newlyArrived) {
      arrivedSet.add(p.originalIndex);
      readyQueue.push(p);
    }
  };

  const maxTicks =
    procs.reduce((acc, p) => Math.max(acc, p.arrival), 0) +
    procs.reduce((acc, p) => acc + p.burst, 0) +
    15;

  while (completedCount < totalProcs && currentTime <= maxTicks) {
    let eventType = 'EXECUTING';
    let eventDetail = '';

    // 1. Masukkan proses yang baru tiba pada milidetik ini
    enqueueNewlyArrived(currentTime);

    // 2. Penjadwalan & evaluasi preemption
    if (mode === 'FCFS') {
      if (!activeProc && readyQueue.length > 0) {
        activeProc = readyQueue.shift();
      }
    } else if (mode === 'SJF') {
      if (!activeProc && readyQueue.length > 0) {
        readyQueue.sort((a, b) => {
          if (a.burst !== b.burst) return a.burst - b.burst;
          if (a.arrival !== b.arrival) return a.arrival - b.arrival;
          return a.originalIndex - b.originalIndex;
        });
        activeProc = readyQueue.shift();
      }
    } else if (mode === 'SRTF') {
      if (readyQueue.length > 0) {
        readyQueue.sort((a, b) => {
          if (a.remaining !== b.remaining) return a.remaining - b.remaining;
          if (a.arrival !== b.arrival) return a.arrival - b.arrival;
          return a.originalIndex - b.originalIndex;
        });

        if (!activeProc) {
          activeProc = readyQueue.shift();
        } else if (readyQueue[0].remaining < activeProc.remaining) {
          const preemptedPid = activeProc.pid;
          readyQueue.push(activeProc);
          activeProc = readyQueue.shift();
          eventType = 'PREEMPTED';
          eventDetail = `${activeProc.pid} mengambil alih dari ${preemptedPid}`;
        }
      }
    } else if (mode === 'RR') {
      if (activeProc && rrSliceUsed >= q) {
        const expiredPid = activeProc.pid;
        readyQueue.push(activeProc);
        activeProc = null;
        rrSliceUsed = 0;

        if (readyQueue.length > 0) {
          activeProc = readyQueue.shift();
          if (activeProc.pid !== expiredPid) {
            eventType = 'PREEMPTED';
            eventDetail = `Quantum ${expiredPid} habis -> giliran ${activeProc.pid}`;
          }
        }
      } else if (!activeProc && readyQueue.length > 0) {
        activeProc = readyQueue.shift();
        rrSliceUsed = 0;
      }
    }

    // 3. Rekam snapshot antrean sebelum eksekusi 1 ms
    const runningPid = activeProc ? activeProc.pid : 'IDLE';
    const remainingBeforeTick = activeProc ? activeProc.remaining : 0;

    const futureArrivals = procs
      .filter(p => p.arrival > currentTime && p.remaining > 0)
      .sort((a, b) => a.arrival - b.arrival || a.originalIndex - b.originalIndex)
      .map(p => ({ pid: p.pid, arrival: p.arrival }));

    const queueSnapshot = readyQueue.map(p => ({
      pid: p.pid,
      remaining: p.remaining
    }));

    // 4. Eksekusi 1 ms
    const tickStart = currentTime;
    const tickEnd = currentTime + 1;

    const lastBlock = timeline[timeline.length - 1];
    if (lastBlock && lastBlock.pid === runningPid && lastBlock.end === tickStart) {
      lastBlock.end = tickEnd;
    } else {
      timeline.push({ pid: runningPid, start: tickStart, end: tickEnd });
    }

    if (activeProc) {
      if (activeProc.firstStart === null) {
        activeProc.firstStart = tickStart;
      }
      activeProc.remaining -= 1;
      rrSliceUsed += 1;

      if (!eventDetail) {
        eventDetail = `Sisa burst: ${activeProc.remaining} ms (dari ${activeProc.burst} ms)`;
      }

      if (activeProc.remaining === 0) {
        activeProc.completion = tickEnd;
        activeProc.turnaround = activeProc.completion - activeProc.arrival;
        activeProc.waiting = activeProc.turnaround - activeProc.burst;
        activeProc.response = activeProc.firstStart - activeProc.arrival;
        completedCount += 1;
        eventDetail = `${activeProc.pid} selesai pada t=${tickEnd} ms`;
        activeProc = null;
        rrSliceUsed = 0;
      }
    } else {
      eventType = 'IDLE';
      eventDetail = 'CPU menunggu kedatangan proses berikutnya';
    }

    currentTime = tickEnd;

    steps.push({
      time: currentTime,
      executing: runningPid,
      remainingBeforeTick,
      eventType,
      eventDetail,
      futureArrivals,
      readyQueue: queueSnapshot,
      timelineSnapshot: timeline.map(b => ({ ...b })),
      completedResults: procs
        .filter(p => p.completion !== null)
        .sort((a, b) => a.originalIndex - b.originalIndex)
        .map(({ originalIndex, remaining, firstStart, ...rest }) => ({ ...rest }))
    });
  }

  return buildFinalSummary(procs, timeline, steps);
}

export function runFCFS(processes) {
  return simulateTickBased(processes, 'FCFS');
}

export function runSJF(processes) {
  return simulateTickBased(processes, 'SJF');
}

export function runSRTF(processes) {
  return simulateTickBased(processes, 'SRTF');
}

export function runRoundRobin(processes, quantum) {
  return simulateTickBased(processes, 'RR', quantum);
}

/**
 * Mengeksekusi seluruh algoritma sekaligus untuk tabel komparasi objektif
 */
export function runAllComparisons(processes, quantum = 2) {
  if (!processes || processes.length === 0) return [];

  const q = Math.max(1, Number(quantum) || 2);
  const configs = [
    { id: 'FCFS', name: 'First-Come, First-Served (FCFS)', type: 'Non-Preemptive', fn: () => runFCFS(processes) },
    { id: 'SJF', name: 'Shortest Job First (SJF)', type: 'Non-Preemptive', fn: () => runSJF(processes) },
    { id: 'SRTF', name: 'Shortest Remaining Time First (SRTF)', type: 'Preemptive', fn: () => runSRTF(processes) },
    { id: 'RR', name: `Round Robin (Q = ${q})`, type: 'Preemptive', fn: () => runRoundRobin(processes, q) }
  ];

  return configs.map(cfg => {
    const sim = cfg.fn();
    return {
      id: cfg.id,
      name: cfg.name,
      type: cfg.type,
      ...sim.metrics
    };
  });
}