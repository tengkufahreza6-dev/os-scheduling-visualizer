import {
  runFCFS,
  runSJF,
  runSRTF,
  runRoundRobin,
  runAllComparisons
} from './algoritma.js';

// State utama aplikasi
let processes = [];
let currentSim = null;
let currentStepIdx = -1;
let playTimer = null;
let lastRenderedBlockCount = 0;

// Referensi DOM
const sampleBtn = document.getElementById('sample-btn');
const resetAllBtn = document.getElementById('reset-all-btn');
const processCountBadge = document.getElementById('process-count-badge');

const processForm = document.getElementById('process-form');
const pidInput = document.getElementById('pid');
const arrivalInput = document.getElementById('arrival');
const burstInput = document.getElementById('burst');
const processListBody = document.getElementById('process-list');

const algoSelect = document.getElementById('algorithm-select');
const quantumInput = document.getElementById('quantum');
const autoplayToggle = document.getElementById('autoplay-toggle');

const eventStatusBadge = document.getElementById('event-status-badge');
const activeAlgoBadge = document.getElementById('active-algo-badge');

const playPauseBtn = document.getElementById('play-pause-btn');
const stepBtn = document.getElementById('step-btn');
const instantBtn = document.getElementById('instant-btn');
const replayBtn = document.getElementById('replay-btn');
const speedSelect = document.getElementById('speed-select');
const timelineProgressBar = document.getElementById('timeline-progress-bar');

const futureQueueDisplay = document.getElementById('future-queue-display');
const readyQueueDisplay = document.getElementById('ready-queue-display');
const cpuStageBox = document.getElementById('cpu-stage-box');
const currentTimeDisplay = document.getElementById('current-time-display');
const currentCpuDisplay = document.getElementById('current-cpu-display');
const cpuSubInfo = document.getElementById('cpu-sub-info');

const ganttHoverInfo = document.getElementById('gantt-hover-info');
const ganttContainer = document.getElementById('gantt-container');

const avgWtEl = document.getElementById('avg-wt');
const avgTatEl = document.getElementById('avg-tat');
const avgRtEl = document.getElementById('avg-rt');
const cpuUtilEl = document.getElementById('cpu-util');

const resultListBody = document.getElementById('result-list');
const comparisonListBody = document.getElementById('comparison-list');

function getProcessColor(pid) {
  let hash = 0;
  for (let i = 0; i < pid.length; i++) {
    hash = pid.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash * 53) % 360;
  return `hsl(${hue}, 64%, 42%)`;
}

function getNextSuggestedPid() {
  let counter = processes.length + 1;
  while (processes.some(p => p.pid === `P${counter}`)) {
    counter++;
  }
  return `P${counter}`;
}

function stopPlayback() {
  if (playTimer !== null) {
    clearInterval(playTimer);
    playTimer = null;
  }
  playPauseBtn.innerHTML = '&#9654; Play';
  playPauseBtn.classList.remove('btn-secondary');
  playPauseBtn.classList.add('btn-success');
}

function updateEventBadge(type, label) {
  eventStatusBadge.className = 'event-badge';
  if (type === 'EXECUTING') eventStatusBadge.classList.add('ev-exec');
  else if (type === 'PREEMPTED') eventStatusBadge.classList.add('ev-preempt');
  else if (type === 'IDLE') eventStatusBadge.classList.add('ev-idle');
  else if (type === 'COMPLETED') eventStatusBadge.classList.add('ev-done');
  eventStatusBadge.textContent = label;
}

function updateCpuVisualState(stateClass, pidText, subText) {
  cpuStageBox.classList.remove('is-running', 'is-preempted', 'is-idle');
  if (stateClass) cpuStageBox.classList.add(stateClass);
  currentCpuDisplay.textContent = pidText;
  cpuSubInfo.textContent = subText;
}

// Render tabel daftar proses input
function renderProcessTable() {
  processListBody.innerHTML = '';
  processCountBadge.textContent = `${processes.length} Proses`;

  if (processes.length === 0) {
    processListBody.innerHTML = `
      <tr>
        <td colspan="4" style="color: var(--muted);">Belum ada proses ditambahkan.</td>
      </tr>
    `;
    pidInput.value = 'P1';
    return;
  }

  processes.forEach((proc, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${proc.pid}</strong></td>
      <td class="editable-cell" data-index="${index}" data-field="arrival" title="Klik untuk edit Arrival">${proc.arrival}</td>
      <td class="editable-cell" data-index="${index}" data-field="burst" title="Klik untuk edit Burst">${proc.burst}</td>
      <td><button type="button" class="btn btn-danger btn-sm" data-delete-index="${index}">Hapus</button></td>
    `;
    processListBody.appendChild(tr);
  });

  pidInput.value = getNextSuggestedPid();
}

// Render antrean Future Arrivals & Ready Queue
function renderPipelineQueues(futureList, readyList) {
  futureQueueDisplay.innerHTML = '';
  if (!futureList || futureList.length === 0) {
    futureQueueDisplay.innerHTML = `<span class="queue-empty">Tidak ada</span>`;
  } else {
    futureList.forEach(item => {
      const pill = document.createElement('span');
      pill.className = 'queue-pill future-pill';
      pill.textContent = `${item.pid} @t=${item.arrival}`;
      pill.title = `${item.pid} akan tiba pada t=${item.arrival} ms`;
      futureQueueDisplay.appendChild(pill);
    });
  }

  readyQueueDisplay.innerHTML = '';
  if (!readyList || readyList.length === 0) {
    readyQueueDisplay.innerHTML = `<span class="queue-empty">Kosong</span>`;
  } else {
    readyList.forEach(item => {
      const pill = document.createElement('span');
      pill.className = 'queue-pill';
      pill.style.backgroundColor = getProcessColor(item.pid);
      pill.textContent = `${item.pid} (${item.remaining}ms)`;
      pill.title = `${item.pid} siap jalan — sisa burst: ${item.remaining} ms`;
      readyQueueDisplay.appendChild(pill);
    });
  }
}

// Render Gantt Chart dengan sorotan pada blok terkini
function renderGanttChart(timeline, isFinished = false) {
  if (!timeline || timeline.length === 0) {
    lastRenderedBlockCount = 0;
    ganttContainer.innerHTML = `<p class="placeholder-text">Simulasi siap di t=0 ms. Tekan <strong>Play</strong> atau <strong>Step +1 ms</strong>.</p>`;
    return;
  }

  ganttContainer.innerHTML = '';
  const track = document.createElement('div');
  track.className = 'gantt-track';

  const isNewBlockAdded = timeline.length > lastRenderedBlockCount;

  timeline.forEach((block, idx) => {
    const duration = block.end - block.start;
    const isIdle = block.pid === 'IDLE';
    const isLatest = idx === timeline.length - 1 && !isFinished;

    const unit = document.createElement('div');
    unit.className = 'gantt-unit';
    if (!isNewBlockAdded || idx < timeline.length - 1) {
      unit.style.animation = 'none';
    }
    unit.style.flexGrow = duration;

    const blockEl = document.createElement('div');
    blockEl.className = `gantt-block ${isIdle ? 'idle' : ''} ${isLatest ? 'is-latest' : ''}`;
    blockEl.style.minWidth = `${Math.max(duration * 34, 44)}px`;
    if (!isIdle) {
      blockEl.style.backgroundColor = getProcessColor(block.pid);
    }

    blockEl.innerHTML = `
      <span>${block.pid}</span>
      <span class="gantt-duration">${duration} ms</span>
    `;

    blockEl.addEventListener('mouseenter', () => {
      ganttHoverInfo.textContent = `${block.pid} | Mulai: t=${block.start} ms | Selesai: t=${block.end} ms | Durasi: ${duration} ms`;
    });
    blockEl.addEventListener('mouseleave', () => {
      ganttHoverInfo.textContent = 'Arahkan kursor ke blok untuk detail';
    });

    const axis = document.createElement('div');
    axis.className = 'gantt-axis';
    axis.innerHTML = `
      <span>${idx === 0 ? block.start : ''}</span>
      <span>${block.end}</span>
    `;

    unit.appendChild(blockEl);
    unit.appendChild(axis);
    track.appendChild(unit);
  });

  lastRenderedBlockCount = timeline.length;
  ganttContainer.appendChild(track);
  ganttContainer.scrollLeft = ganttContainer.scrollWidth;
}

// Render tabel hasil per proses
function renderResultTable(resultsList) {
  resultListBody.innerHTML = '';

  if (processes.length === 0) {
    resultListBody.innerHTML = `
      <tr>
        <td colspan="7" style="color: var(--muted);">Menunggu dataset proses.</td>
      </tr>
    `;
    return;
  }

  const completedMap = new Map(resultsList.map(r => [r.pid, r]));

  processes.forEach(proc => {
    const res = completedMap.get(proc.pid);
    const tr = document.createElement('tr');
    if (res) {
      tr.className = 'row-completed';
      tr.innerHTML = `
        <td><strong>${res.pid}</strong></td>
        <td>${res.arrival}</td>
        <td>${res.burst}</td>
        <td>${res.completion}</td>
        <td>${res.turnaround}</td>
        <td>${res.waiting}</td>
        <td>${res.response}</td>
      `;
    } else {
      tr.innerHTML = `
        <td><strong>${proc.pid}</strong></td>
        <td>${proc.arrival}</td>
        <td>${proc.burst}</td>
        <td style="color: var(--muted);">...</td>
        <td style="color: var(--muted);">...</td>
        <td style="color: var(--muted);">...</td>
        <td style="color: var(--muted);">...</td>
      `;
    }
    resultListBody.appendChild(tr);
  });
}

// Render frame pada indeks step tertentu
function renderStep(stepIndex) {
  if (!currentSim || processes.length === 0) {
    currentTimeDisplay.textContent = '0';
    updateEventBadge('STANDBY', 'STANDBY');
    updateCpuVisualState('', 'IDLE', 'Menunggu proses');
    renderPipelineQueues([], []);
    timelineProgressBar.style.width = '0%';
    ganttContainer.innerHTML = `<p class="placeholder-text">Tambahkan proses atau klik "Muat &amp; Simulasikan Contoh" di kanan atas.</p>`;
    avgWtEl.textContent = '-';
    avgTatEl.textContent = '-';
    avgRtEl.textContent = '-';
    cpuUtilEl.textContent = '-';
    renderResultTable([]);
    updatePlaybackControls();
    return;
  }

  const totalSteps = currentSim.steps.length;

  // Kondisi awal tepat sebelum tick pertama (t = 0)
  if (stepIndex < 0) {
    currentTimeDisplay.textContent = '0';
    timelineProgressBar.style.width = '0%';
    updateEventBadge('STANDBY', 'SIAP (t=0)');

    const initialReady = processes
      .filter(p => p.arrival === 0)
      .map(p => ({ pid: p.pid, remaining: p.burst }));
    const initialFuture = processes
      .filter(p => p.arrival > 0)
      .sort((a, b) => a.arrival - b.arrival)
      .map(p => ({ pid: p.pid, arrival: p.arrival }));

    renderPipelineQueues(initialFuture, initialReady);
    updateCpuVisualState('', 'READY', `${initialReady.length} proses siap di t=0 ms`);
    renderGanttChart([], false);

    avgWtEl.textContent = '-';
    avgTatEl.textContent = '-';
    avgRtEl.textContent = '-';
    cpuUtilEl.textContent = '-';
    renderResultTable([]);
    updatePlaybackControls();
    return;
  }

  const clampedIdx = Math.min(stepIndex, totalSteps - 1);
  currentStepIdx = clampedIdx;
  const step = currentSim.steps[clampedIdx];
  const isFinished = clampedIdx === totalSteps - 1;

  const progressPct = ((clampedIdx + 1) / totalSteps) * 100;
  timelineProgressBar.style.width = `${progressPct}%`;
  currentTimeDisplay.textContent = String(step.time);

  renderPipelineQueues(step.futureArrivals, isFinished ? [] : step.readyQueue);
  renderGanttChart(step.timelineSnapshot, isFinished);
  renderResultTable(step.completedResults);

  if (isFinished) {
    updateEventBadge('COMPLETED', 'SELESAI');
    updateCpuVisualState('', 'SELESAI', `Total waktu eksekusi: ${step.time} ms`);
    avgWtEl.textContent = `${currentSim.metrics.avgWaitingTime} ms`;
    avgTatEl.textContent = `${currentSim.metrics.avgTurnaroundTime} ms`;
    avgRtEl.textContent = `${currentSim.metrics.avgResponseTime} ms`;
    cpuUtilEl.textContent = `${currentSim.metrics.cpuUtilization}%`;
    stopPlayback();
  } else {
    if (step.executing === 'IDLE') {
      updateEventBadge('IDLE', 'CPU IDLE');
      updateCpuVisualState('is-idle', 'IDLE', step.eventDetail);
    } else if (step.eventType === 'PREEMPTED') {
      updateEventBadge('PREEMPTED', 'PREEMPTED');
      updateCpuVisualState('is-preempted', step.executing, step.eventDetail);
    } else {
      updateEventBadge('EXECUTING', 'EXECUTING');
      updateCpuVisualState('is-running', step.executing, step.eventDetail);
    }

    avgWtEl.textContent = '...';
    avgTatEl.textContent = '...';
    avgRtEl.textContent = '...';
    cpuUtilEl.textContent = '...';
  }

  updatePlaybackControls();
}

function updatePlaybackControls() {
  const hasData = Boolean(currentSim && currentSim.steps.length > 0);
  const isAtEnd = hasData && currentStepIdx >= currentSim.steps.length - 1;

  playPauseBtn.disabled = !hasData;
  stepBtn.disabled = !hasData || isAtEnd;
  instantBtn.disabled = !hasData || isAtEnd;
  replayBtn.disabled = !hasData || currentStepIdx < 0;
}

// Render tabel komparasi seluruh algoritma
function renderComparisonTable() {
  comparisonListBody.innerHTML = '';

  if (processes.length === 0) {
    comparisonListBody.innerHTML = `
      <tr>
        <td colspan="7" style="color: var(--muted);">Tambahkan minimal satu proses untuk melihat perbandingan algoritma.</td>
      </tr>
    `;
    return;
  }

  const quantumVal = Math.max(1, Number(quantumInput.value) || 2);
  const comparisons = runAllComparisons(processes, quantumVal);

  const minWT = Math.min(...comparisons.map(c => c.avgWaitingTime));
  const minTAT = Math.min(...comparisons.map(c => c.avgTurnaroundTime));
  const minRT = Math.min(...comparisons.map(c => c.avgResponseTime));
  const maxUtil = Math.max(...comparisons.map(c => c.cpuUtilization));

  comparisons.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="text-align: left;"><strong>${item.name}</strong></td>
      <td>${item.type}</td>
      <td class="${item.avgWaitingTime === minWT ? 'best-metric' : ''}">${item.avgWaitingTime} ms</td>
      <td class="${item.avgTurnaroundTime === minTAT ? 'best-metric' : ''}">${item.avgTurnaroundTime} ms</td>
      <td class="${item.avgResponseTime === minRT ? 'best-metric' : ''}">${item.avgResponseTime} ms</td>
      <td class="${item.cpuUtilization === maxUtil ? 'best-metric' : ''}">${item.cpuUtilization}%</td>
      <td>${item.contextSwitches}</td>
    `;
    comparisonListBody.appendChild(tr);
  });
}

function startPlayback() {
  if (!currentSim || currentSim.steps.length === 0) return;

  if (currentStepIdx >= currentSim.steps.length - 1) {
    currentStepIdx = -1;
    renderStep(-1);
  }

  playPauseBtn.innerHTML = '&#10074;&#10074; Pause';
  playPauseBtn.classList.remove('btn-success');
  playPauseBtn.classList.add('btn-secondary');

  const intervalMs = Number(speedSelect.value) || 550;
  playTimer = setInterval(() => {
    if (currentStepIdx < currentSim.steps.length - 1) {
      currentStepIdx += 1;
      renderStep(currentStepIdx);
    } else {
      stopPlayback();
    }
  }, intervalMs);
}

// Hitung ulang simulasi & jalankan animasi dari t=0 bila Auto-Play aktif
function prepareSimulation({ forceAutoPlay = false } = {}) {
  stopPlayback();
  lastRenderedBlockCount = 0;

  const algo = algoSelect.value;
  const q = Math.max(1, Number(quantumInput.value) || 2);
  quantumInput.disabled = algo !== 'RR';
  activeAlgoBadge.textContent = algo === 'RR' ? `RR (Q=${q}ms)` : algo;

  if (processes.length === 0) {
    currentSim = null;
    currentStepIdx = -1;
    renderStep(-1);
    renderComparisonTable();
    return;
  }

  try {
    if (algo === 'FCFS') currentSim = runFCFS(processes);
    else if (algo === 'SJF') currentSim = runSJF(processes);
    else if (algo === 'SRTF') currentSim = runSRTF(processes);
    else if (algo === 'RR') currentSim = runRoundRobin(processes, q);

    currentStepIdx = -1;
    renderStep(-1);
    renderComparisonTable();

    if (forceAutoPlay || autoplayToggle.checked) {
      startPlayback();
    }
  } catch (err) {
    alert(err.message);
  }
}

// Event: Tambah proses baru
processForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const pid = pidInput.value.trim().toUpperCase();
  const arrival = Number(arrivalInput.value);
  const burst = Number(burstInput.value);

  if (!pid) return;
  if (processes.some(p => p.pid === pid)) {
    alert(`Process ID "${pid}" sudah digunakan.`);
    return;
  }
  if (!Number.isInteger(arrival) || arrival < 0 || !Number.isInteger(burst) || burst < 1) {
    alert('Arrival Time harus bilangan bulat >= 0 dan Burst Time >= 1.');
    return;
  }

  processes.push({ pid, arrival, burst });
  arrivalInput.value = '';
  burstInput.value = '';

  renderProcessTable();
  prepareSimulation();
});

// Event: Hapus proses atau inline edit Arrival / Burst
processListBody.addEventListener('click', (e) => {
  const deleteBtn = e.target.closest('button[data-delete-index]');
  if (deleteBtn) {
    const idx = Number(deleteBtn.dataset.deleteIndex);
    processes.splice(idx, 1);
    renderProcessTable();
    prepareSimulation();
    return;
  }

  const cell = e.target.closest('td.editable-cell');
  if (!cell || cell.querySelector('input')) return;

  const idx = Number(cell.dataset.index);
  const field = cell.dataset.field;
  const oldVal = processes[idx][field];

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'inline-edit-input';
  input.min = field === 'arrival' ? '0' : '1';
  input.max = '999';
  input.value = String(oldVal);

  cell.textContent = '';
  cell.appendChild(input);
  input.focus();
  input.select();

  let committed = false;
  const commitEdit = () => {
    if (committed) return;
    committed = true;

    const newVal = Number(input.value);
    const minAllowed = field === 'arrival' ? 0 : 1;

    if (Number.isInteger(newVal) && newVal >= minAllowed && newVal <= 999) {
      processes[idx][field] = newVal;
    }
    renderProcessTable();
    prepareSimulation();
  };

  input.addEventListener('blur', commitEdit);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      commitEdit();
    } else if (ev.key === 'Escape') {
      committed = true;
      renderProcessTable();
    }
  });
});

// Event: Perubahan algoritma atau quantum
algoSelect.addEventListener('change', () => {
  prepareSimulation();
});

quantumInput.addEventListener('input', () => {
  const val = Number(quantumInput.value);
  if (val >= 1) {
    prepareSimulation();
  }
});

// Event: Kontrol Playback
playPauseBtn.addEventListener('click', () => {
  if (playTimer !== null) {
    stopPlayback();
  } else {
    startPlayback();
  }
});

stepBtn.addEventListener('click', () => {
  stopPlayback();
  if (currentSim && currentStepIdx < currentSim.steps.length - 1) {
    currentStepIdx += 1;
    renderStep(currentStepIdx);
  }
});

instantBtn.addEventListener('click', () => {
  stopPlayback();
  if (currentSim && currentSim.steps.length > 0) {
    currentStepIdx = currentSim.steps.length - 1;
    renderStep(currentStepIdx);
  }
});

replayBtn.addEventListener('click', () => {
  stopPlayback();
  lastRenderedBlockCount = 0;
  currentStepIdx = -1;
  renderStep(-1);
});

speedSelect.addEventListener('change', () => {
  if (playTimer !== null) {
    stopPlayback();
    startPlayback();
  }
});

// Event: Muat & Simulasikan Contoh Data
sampleBtn.addEventListener('click', () => {
  processes = [
    { pid: 'P1', arrival: 0, burst: 6 },
    { pid: 'P2', arrival: 2, burst: 3 },
    { pid: 'P3', arrival: 4, burst: 1 },
    { pid: 'P4', arrival: 5, burst: 4 },
    { pid: 'P5', arrival: 16, burst: 3 }
  ];
  renderProcessTable();
  prepareSimulation({ forceAutoPlay: true });
});

// Event: Reset Semua
resetAllBtn.addEventListener('click', () => {
  processes = [];
  arrivalInput.value = '';
  burstInput.value = '';
  renderProcessTable();
  prepareSimulation();
});

// Inisialisasi awal
renderProcessTable();
prepareSimulation();