const STORAGE_KEY = "cpns_2026_progress_v1";
const SESSION_STORAGE_KEY = "cpns_2026_active_session_v1";

const state = {
  bank: { updated_at: "", sources: [], questions: [] },
  activeQuestions: [],
  currentIndex: 0,
  answers: {},
  reviewMode: false,
  timerSeconds: 0,
  timerInterval: null,
  currentModeIsTryout: false,
  withTimer: false,
  modeLabel: "Latihan",
};

function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      tryoutCount: Number(raw.tryoutCount || 0),
      seenIds: Array.isArray(raw.seenIds) ? raw.seenIds : [],
      history: Array.isArray(raw.history) ? raw.history : [],
    };
  } catch {
    return { tryoutCount: 0, seenIds: [], history: [] };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Abaikan jika storage penuh/diblokir
  }
}

function loadSavedSession() {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || "null");
    if (!raw || !Array.isArray(raw.questionIds) || !raw.questionIds.length) {
      return null;
    }
    return {
      questionIds: raw.questionIds,
      currentIndex: Number(raw.currentIndex || 0),
      answers: raw.answers && typeof raw.answers === "object" ? raw.answers : {},
      modeLabel: typeof raw.modeLabel === "string" ? raw.modeLabel : "Latihan",
      withTimer: Boolean(raw.withTimer),
      timerSeconds: Number(raw.timerSeconds || 0),
      isTryout: Boolean(raw.isTryout),
      updatedAt: raw.updatedAt || "",
    };
  } catch {
    return null;
  }
}

function saveCurrentSession() {
  if (state.reviewMode || !state.activeQuestions.length) return;
  try {
    const payload = {
      questionIds: state.activeQuestions.map((q) => q.id),
      currentIndex: state.currentIndex,
      answers: state.answers,
      modeLabel: state.modeLabel || els.quizModeBadge.textContent || "Latihan",
      withTimer: state.withTimer,
      timerSeconds: state.timerSeconds,
      isTryout: state.currentModeIsTryout,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika storage penuh/diblokir
  }
}

function clearSavedSession() {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Abaikan jika storage diblokir
  }
}

function resolveSessionQuestions(session) {
  if (!session) return [];
  const byId = new Map((state.bank.questions || []).map((q) => [q.id, q]));
  return session.questionIds.map((id) => byId.get(id)).filter(Boolean);
}

function formatTimerText(seconds) {
  const safe = Math.max(0, Number(seconds || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function renderResumeBanner() {
  const session = loadSavedSession();
  const questions = resolveSessionQuestions(session);
  if (!session || !questions.length) {
    els.resumeBanner.hidden = true;
    return;
  }

  const answeredCount = questions.filter((q) => Boolean(session.answers[q.id])).length;
  const currentNum = Math.min(Math.max(0, session.currentIndex), questions.length - 1) + 1;
  const timeInfo = session.withTimer
    ? `Sisa waktu ${formatTimerText(session.timerSeconds)}`
    : "Tanpa batas waktu";

  els.resumeTitle.textContent = `Lanjutkan: ${session.modeLabel}`;
  els.resumeMeta.textContent = `Posisi Soal ${currentNum} / ${questions.length} • Terjawab ${answeredCount} soal • ${timeInfo}`;
  els.resumeBanner.hidden = false;
}

function confirmReplaceSession() {
  const session = loadSavedSession();
  const questions = resolveSessionQuestions(session);
  if (!session || !questions.length) return true;
  return window.confirm(
    `Anda memiliki sesi "${session.modeLabel}" yang belum selesai. Memulai latihan baru akan mengganti progres tersebut. Lanjutkan?`
  );
}

const els = {
  homeView: document.getElementById("home-view"),
  quizView: document.getElementById("quiz-view"),
  resultView: document.getElementById("result-view"),
  lastUpdated: document.getElementById("last-updated"),
  totalBank: document.getElementById("total-bank"),
  countTwk: document.getElementById("count-twk"),
  countTiu: document.getElementById("count-tiu"),
  countTkp: document.getElementById("count-tkp"),
  filterCategory: document.getElementById("filter-category"),
  filterTopic: document.getElementById("filter-topic"),
  filterNew2026: document.getElementById("filter-new-2026"),
  filteredCount: document.getElementById("filtered-count"),
  sourcesList: document.getElementById("sources-list"),
  quizModeBadge: document.getElementById("quiz-mode-badge"),
  quizProgress: document.getElementById("quiz-progress"),
  timerDisplay: document.getElementById("timer-display"),
  qCategory: document.getElementById("q-category"),
  qTopic: document.getElementById("q-topic"),
  qNewBadge: document.getElementById("q-new-badge"),
  qSourceBadge: document.getElementById("q-source-badge"),
  qText: document.getElementById("q-text"),
  qVisual: document.getElementById("q-visual"),
  qOptions: document.getElementById("q-options"),
  qExplanationBox: document.getElementById("q-explanation-box"),
  qExplanation: document.getElementById("q-explanation"),
  qSource: document.getElementById("q-source"),
  questionGrid: document.getElementById("question-grid"),
  resTotalScore: document.getElementById("res-total-score"),
  resAnsweredSummary: document.getElementById("res-answered-summary"),
  resStatusBadge: document.getElementById("res-status-badge"),
  resTwk: document.getElementById("res-twk"),
  resTiu: document.getElementById("res-tiu"),
  resTkp: document.getElementById("res-tkp"),
  resTwkDetail: document.getElementById("res-twk-detail"),
  resTiuDetail: document.getElementById("res-tiu-detail"),
  resTkpDetail: document.getElementById("res-tkp-detail"),
  historyList: document.getElementById("history-list"),
  resumeBanner: document.getElementById("resume-banner"),
  resumeTitle: document.getElementById("resume-title"),
  resumeMeta: document.getElementById("resume-meta"),
};

async function init() {
  try {
    const res = await fetch("data/questions.json", { cache: "no-store" });
    state.bank = await res.json();
    renderDashboard();
  } catch (err) {
    els.lastUpdated.textContent = "Gagal memuat bank soal";
    console.error(err);
  }
}

function renderDashboard() {
  const qs = state.bank.questions || [];
  els.lastUpdated.textContent = `Update: ${formatDate(state.bank.updated_at)}`;
  els.totalBank.textContent = `${qs.length} Soal`;

  els.countTwk.textContent = qs.filter((q) => q.category === "TWK").length;
  els.countTiu.textContent = qs.filter((q) => q.category === "TIU").length;
  els.countTkp.textContent = qs.filter((q) => q.category === "TKP").length;

  populateTopics(qs);
  updateFilteredCount();
  renderSources(state.bank.sources || []);
  renderHistory();
  renderResumeBanner();
}

function renderHistory() {
  const { history } = loadProgress();
  if (!history.length) {
    els.historyList.innerHTML = `<p class="muted">Belum ada riwayat skor. Selesaikan latihan atau Simulasi CAT untuk mencatat skor Anda.</p>`;
    return;
  }
  els.historyList.innerHTML = history
    .slice(0, 15)
    .map(
      (h) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(h.label)}</strong>
          <span class="muted"> • ${formatDate(h.date)}</span>
        </div>
        <div>
          TWK: <strong>${h.twk}</strong> | TIU: <strong>${h.tiu}</strong> | TKP: <strong>${h.tkp}</strong>
          &nbsp;•&nbsp; <span class="history-score">Total ${h.total}</span>
          (${h.passed ? "Lulus PG" : "Belum PG"})
        </div>
      </div>`
    )
    .join("");
}

function populateTopics(qs) {
  const topics = [...new Set(qs.map((q) => q.topic).filter(Boolean))].sort();
  els.filterTopic.innerHTML = `<option value="ALL">Semua Topik</option>`;
  for (const t of topics) {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    els.filterTopic.appendChild(opt);
  }
}

function getFilteredQuestions() {
  const cat = els.filterCategory.value;
  const topic = els.filterTopic.value;
  const onlyNew = els.filterNew2026.checked;

  return (state.bank.questions || []).filter((q) => {
    if (cat !== "ALL" && q.category !== cat) return false;
    if (topic !== "ALL" && q.topic !== topic) return false;
    if (onlyNew && !q.is_new_2026) return false;
    return true;
  });
}

function updateFilteredCount() {
  els.filteredCount.textContent = getFilteredQuestions().length;
}

function renderSources(sources) {
  const qs = state.bank.questions || [];
  const summaryMap = new Map();
  for (const q of qs) {
    const key = q.source_url || q.source_title || "Kurasi Kisi-Kisi 2026";
    const cur = summaryMap.get(key) || {
      title: q.source_title || "Kurasi Kisi-Kisi 2026",
      url: q.source_url || "",
      count: 0,
    };
    cur.count += 1;
    summaryMap.set(key, cur);
  }

  const ytCards = (sources || []).slice(0, 12).map((s) => {
    const isYt = /youtube\.com|youtu\.be/i.test(s.url || "");
    const prefix = isYt ? "YouTube" : "Web";
    return `
      <div class="source-item">
        <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>
        <div class="source-meta">${prefix}: ${escapeHtml(s.channel)} • ${formatDate(s.published_at)}</div>
      </div>`;
  });

  const summaryCards = [...summaryMap.values()]
    .filter((item) => !item.url)
    .map(
      (item) => `
      <div class="source-item">
        <strong>${escapeHtml(item.title)}</strong>
        <div class="source-meta">${item.count} soal aktif di bank soal</div>
      </div>`
    );

  const combined = [...ytCards, ...summaryCards];
  els.sourcesList.innerHTML = combined.length
    ? combined.join("")
    : `<p class="muted">Belum ada data sumber.</p>`;
}

function startQuiz(questions, modeLabel, withTimer = false, isTryout = false) {
  if (!questions.length) {
    alert("Tidak ada soal yang cocok dengan filter.");
    return;
  }
  state.activeQuestions = questions;
  state.currentIndex = 0;
  state.answers = {};
  state.reviewMode = false;
  state.currentModeIsTryout = isTryout;
  state.withTimer = withTimer;
  state.modeLabel = modeLabel;
  els.quizModeBadge.textContent = modeLabel;

  stopTimer();
  if (withTimer) {
    // Standar CAT BKN: 100 menit (6000 detik) untuk 110 soal, atau proporsional jika lebih sedikit
    state.timerSeconds = questions.length === 110 ? 6000 : Math.max(300, Math.round(questions.length * 55));
    startTimer();
  } else {
    state.timerSeconds = 0;
    els.timerDisplay.textContent = "Tanpa Batas";
  }

  saveCurrentSession();
  switchView("quiz");
  renderQuestion();
  renderGrid();
}

function resumeSavedSession() {
  const session = loadSavedSession();
  const questions = resolveSessionQuestions(session);
  if (!session || !questions.length) {
    clearSavedSession();
    renderResumeBanner();
    alert("Sesi latihan tersimpan tidak ditemukan atau soal sudah diperbarui.");
    return;
  }

  state.activeQuestions = questions;
  state.currentIndex = Math.min(Math.max(0, session.currentIndex), questions.length - 1);
  state.answers = { ...session.answers };
  state.reviewMode = false;
  state.currentModeIsTryout = session.isTryout;
  state.withTimer = session.withTimer;
  state.modeLabel = session.modeLabel;
  els.quizModeBadge.textContent = session.modeLabel;

  stopTimer();
  if (session.withTimer) {
    state.timerSeconds = Math.max(0, session.timerSeconds);
    if (state.timerSeconds <= 0) {
      finishQuiz();
      return;
    }
    startTimer();
  } else {
    state.timerSeconds = 0;
    els.timerDisplay.textContent = "Tanpa Batas";
  }

  switchView("quiz");
  renderQuestion();
  renderGrid();
}

function startTimer() {
  updateTimerDisplay();
  state.timerInterval = setInterval(() => {
    state.timerSeconds -= 1;
    updateTimerDisplay();
    if (state.timerSeconds > 0 && state.timerSeconds % 5 === 0) {
      saveCurrentSession();
    }
    if (state.timerSeconds <= 0) {
      stopTimer();
      finishQuiz();
    }
  }, 1000);
}

function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function updateTimerDisplay() {
  const mins = String(Math.floor(state.timerSeconds / 60)).padStart(2, "0");
  const secs = String(state.timerSeconds % 60).padStart(2, "0");
  els.timerDisplay.textContent = `${mins}:${secs}`;
}

function renderQuestion() {
  const q = state.activeQuestions[state.currentIndex];
  const total = state.activeQuestions.length;

  els.quizProgress.textContent = `Soal ${state.currentIndex + 1} / ${total}`;
  els.qCategory.textContent = q.category;
  els.qTopic.textContent = q.topic || "Umum";
  els.qNewBadge.hidden = !q.is_new_2026;
  const isYtSource = /youtube\.com|youtu\.be/i.test(q.source_url || "");
  els.qSourceBadge.textContent = q.source_url
    ? `Sumber: ${isYtSource ? "YouTube" : "Web"} (${q.source_title || "Referensi"})`
    : `Sumber: ${q.source_title || "Kisi-Kisi 2026"}`;
  els.qText.textContent = q.question;

  if (q.visual) {
    els.qVisual.hidden = false;
    els.qVisual.textContent = q.visual;
  } else {
    els.qVisual.hidden = true;
    els.qVisual.textContent = "";
  }

  const userChoice = state.answers[q.id];
  els.qOptions.innerHTML = "";

  Object.entries(q.options).forEach(([key, text]) => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    if (userChoice === key) btn.classList.add("selected");

    if (state.reviewMode) {
      if (q.category === "TKP") {
        const bestKey = Object.entries(q.tkp_scores || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
        if (key === bestKey) btn.classList.add("correct");
        else if (userChoice === key) btn.classList.add("wrong");
      } else {
        if (key === q.answer) btn.classList.add("correct");
        else if (userChoice === key) btn.classList.add("wrong");
      }
    }

    btn.innerHTML = `<span class="option-key">${key}</span><span>${escapeHtml(text)}</span>`;
    btn.addEventListener("click", () => {
      if (state.reviewMode) return;
      state.answers[q.id] = key;
      saveCurrentSession();
      renderQuestion();
      renderGrid();
    });
    els.qOptions.appendChild(btn);
  });

  if (state.reviewMode) {
    showExplanation(q);
  } else {
    els.qExplanationBox.hidden = true;
  }
}

function showExplanation(q) {
  els.qExplanationBox.hidden = false;
  let extra = "";
  if (q.category === "TKP" && q.tkp_scores) {
    const scoreStr = Object.entries(q.tkp_scores)
      .map(([k, v]) => `${k}:${v}`)
      .join(" | ");
    extra = `\n\nBobot Skor TKP: ${scoreStr}`;
  } else {
    extra = `\n\nKunci Jawaban: ${q.answer}`;
  }
  els.qExplanation.textContent = `${q.explanation}${extra}`;
  els.qSource.innerHTML = q.source_url
    ? `Sumber: <a href="${escapeHtml(q.source_url)}" target="_blank" rel="noopener">${escapeHtml(q.source_title || q.source_url)}</a>`
    : `Sumber: ${escapeHtml(q.source_title || "Kurasi Kisi-Kisi 2026")}`;
}

function renderGrid() {
  els.questionGrid.innerHTML = "";
  state.activeQuestions.forEach((q, idx) => {
    const btn = document.createElement("button");
    btn.className = "grid-num";
    btn.textContent = idx + 1;
    if (state.answers[q.id]) btn.classList.add("answered");
    if (idx === state.currentIndex) btn.classList.add("current");
    btn.addEventListener("click", () => {
      state.currentIndex = idx;
      if (!state.reviewMode) saveCurrentSession();
      renderQuestion();
      renderGrid();
    });
    els.questionGrid.appendChild(btn);
  });
}

function finishQuiz() {
  stopTimer();
  let twk = 0;
  let tiu = 0;
  let tkp = 0;
  let twkCorrect = 0;
  let tiuCorrect = 0;
  let answeredCount = 0;

  for (const q of state.activeQuestions) {
    const ans = state.answers[q.id];
    if (!ans) continue;
    answeredCount += 1;
    if (q.category === "TWK" && ans === q.answer) {
      twk += 5;
      twkCorrect += 1;
    }
    if (q.category === "TIU" && ans === q.answer) {
      tiu += 5;
      tiuCorrect += 1;
    }
    if (q.category === "TKP") tkp += (q.tkp_scores && q.tkp_scores[ans]) || 0;
  }

  const total = twk + tiu + tkp;
  els.resTwk.textContent = twk;
  els.resTiu.textContent = tiu;
  els.resTkp.textContent = tkp;
  els.resTotalScore.textContent = total;
  els.resAnsweredSummary.textContent = `Terjawab ${answeredCount} dari ${state.activeQuestions.length} soal`;
  els.resTwkDetail.textContent = `Benar ${twkCorrect} • PG: 65`;
  els.resTiuDetail.textContent = `Benar ${tiuCorrect} • PG: 80`;
  els.resTkpDetail.textContent = `PG: 166`;

  const passed = twk >= 65 && tiu >= 80 && tkp >= 166;
  els.resStatusBadge.textContent = passed
    ? "LULUS AMBANG BATAS (PG: TWK ≥65, TIU ≥80, TKP ≥166)"
    : "BELUM MEMENUHI AMBANG BATAS (PG: TWK ≥65, TIU ≥80, TKP ≥166)";
  els.resStatusBadge.style.background = passed ? "#dcfce7" : "#fee2e2";
  els.resStatusBadge.style.color = passed ? "#15803d" : "#b91c1c";

  const progress = loadProgress();
  const seenSet = new Set(progress.seenIds);
  for (const q of state.activeQuestions) {
    seenSet.add(q.id);
  }
  progress.seenIds = [...seenSet];
  if (state.currentModeIsTryout) {
    progress.tryoutCount += 1;
  }
  progress.history.unshift({
    label: els.quizModeBadge.textContent || "Latihan",
    date: new Date().toISOString(),
    twk,
    tiu,
    tkp,
    total,
    passed,
  });
  progress.history = progress.history.slice(0, 30);
  saveProgress(progress);
  clearSavedSession();
  renderHistory();
  renderResumeBanner();

  switchView("result");
}

function switchView(name) {
  els.homeView.classList.toggle("active", name === "home");
  els.quizView.classList.toggle("active", name === "quiz");
  els.resultView.classList.toggle("active", name === "result");
}

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Event bindings
els.filterCategory.addEventListener("change", updateFilteredCount);
els.filterTopic.addEventListener("change", updateFilteredCount);
els.filterNew2026.addEventListener("change", updateFilteredCount);

document.getElementById("btn-start-daily").addEventListener("click", () => {
  if (!confirmReplaceSession()) return;
  const sorted = [...(state.bank.questions || [])].sort((a, b) =>
    (b.added_at || "").localeCompare(a.added_at || "")
  );
  startQuiz(sorted.slice(0, 20), "Soal Terbaru", false);
});

function pickCatSet(questions) {
  const seenSet = new Set(loadProgress().seenIds);
  const sortNewestUnseenFirst = (arr) =>
    [...arr].sort((a, b) => {
      const unseenDiff = Number(seenSet.has(a.id)) - Number(seenSet.has(b.id));
      if (unseenDiff !== 0) return unseenDiff;
      return (b.added_at || "").localeCompare(a.added_at || "");
    });
  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const pickQuota = (cat, quota) => {
    const ordered = sortNewestUnseenFirst(questions.filter((q) => q.category === cat));
    const unseen = shuffle(ordered.filter((q) => !seenSet.has(q.id)));
    const seen = shuffle(ordered.filter((q) => seenSet.has(q.id)));
    return [...unseen, ...seen].slice(0, quota);
  };
  return [...pickQuota("TWK", 30), ...pickQuota("TIU", 35), ...pickQuota("TKP", 45)];
}

function launchNextTryout() {
  const nextNum = loadProgress().tryoutCount + 1;
  const catSet = pickCatSet(state.bank.questions || []);
  startQuiz(catSet, `Tryout #${nextNum} (${catSet.length} Soal)`, true, true);
}

document.getElementById("btn-start-tryout").addEventListener("click", () => {
  if (!confirmReplaceSession()) return;
  launchNextTryout();
});
document.getElementById("btn-next-tryout").addEventListener("click", launchNextTryout);

document.getElementById("btn-start-filtered").addEventListener("click", () => {
  if (!confirmReplaceSession()) return;
  startQuiz(getFilteredQuestions(), "Latihan Filter", false);
});

document.getElementById("btn-resume-quiz").addEventListener("click", resumeSavedSession);

document.getElementById("btn-discard-session").addEventListener("click", () => {
  if (!window.confirm("Hapus sesi latihan yang tersimpan?")) return;
  clearSavedSession();
  renderResumeBanner();
});

document.getElementById("btn-pause-quiz").addEventListener("click", () => {
  if (!state.reviewMode) {
    saveCurrentSession();
  }
  stopTimer();
  renderResumeBanner();
  switchView("home");
});

document.getElementById("btn-prev").addEventListener("click", () => {
  if (state.currentIndex > 0) {
    state.currentIndex -= 1;
    if (!state.reviewMode) saveCurrentSession();
    renderQuestion();
    renderGrid();
  }
});

document.getElementById("btn-next").addEventListener("click", () => {
  if (state.currentIndex < state.activeQuestions.length - 1) {
    state.currentIndex += 1;
    if (!state.reviewMode) saveCurrentSession();
    renderQuestion();
    renderGrid();
  }
});

document.getElementById("btn-check").addEventListener("click", () => {
  const q = state.activeQuestions[state.currentIndex];
  showExplanation(q);
});

document.getElementById("btn-finish-quiz").addEventListener("click", finishQuiz);

document.getElementById("btn-review-answers").addEventListener("click", () => {
  state.reviewMode = true;
  state.currentIndex = 0;
  switchView("quiz");
  renderQuestion();
  renderGrid();
});

document.getElementById("btn-back-home").addEventListener("click", () => {
  stopTimer();
  renderHistory();
  renderResumeBanner();
  switchView("home");
});

window.addEventListener("beforeunload", () => {
  if (els.quizView.classList.contains("active") && !state.reviewMode) {
    saveCurrentSession();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && els.quizView.classList.contains("active") && !state.reviewMode) {
    saveCurrentSession();
  }
});

document.getElementById("btn-clear-history").addEventListener("click", () => {
  const progress = loadProgress();
  progress.history = [];
  saveProgress(progress);
  renderHistory();
});

init();
