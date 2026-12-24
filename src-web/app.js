import {
  REVIEW_RATINGS, ACCENT_THEMES, uid, todayEpochDay, isoFromEpochDay,
  applySm2Review, previewNextIntervalLabel, parseCloze, buildExamDailyPlan,
  computeStudyStreak, buildHeatmap14Days, computeGradeSummary, kmkPointsToGrade,
  ihkPercentToGrade, computeReadinessScore, parseStudyOcr,
  exportPlainBackup, importPlainBackup, encryptBackup, decryptBackup, isEncryptedBackup, hashPin, verifyPin,
} from "./domain.js";
import { loadState, saveState, createDemoData, resetState } from "./store.js";

const Cap = window.Capacitor?.Plugins || {};
const LernNative = Cap.LernNative;

let state = loadState();
let tab = "cockpit";
let reviewRevealed = false;
let locked = Boolean(state.settings.pinHash);
let nativeFeatures = { documents: false, biometry: "" };

const persist = () => saveState(state);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function toast(msg) { const r = document.getElementById("toast-root"); r.innerHTML = `<div class="toast">${esc(msg)}</div>`; clearTimeout(window.__llT); window.__llT = setTimeout(() => { r.innerHTML = ""; }, 2500); }
function applyTheme() { const t = ACCENT_THEMES.find((a) => a.id === state.settings.accentTheme) || ACCENT_THEMES[0]; document.documentElement.style.setProperty("--accent", t.primary); document.documentElement.style.setProperty("--accent-2", t.secondary); }
function openModal(html, bind) { const r = document.getElementById("modal-root"); r.innerHTML = `<div class="modal-backdrop" id="mbg"><div class="modal-sheet">${html}</div></div>`; document.getElementById("mbg").onclick = (e) => { if (e.target.id === "mbg") closeModal(); }; if (bind) bind(r); }
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
async function shareFile(filename, content, title) {
  try { if (Cap.Filesystem && Cap.Share) { const b64 = btoa(unescape(encodeURIComponent(content))); const res = await Cap.Filesystem.writeFile({ path: filename, data: b64, directory: "CACHE" }); await Cap.Share.share({ title, url: res.uri }); return; } } catch {}
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" })); a.download = filename; a.click(); toast(`${filename} exportiert`);
}

function renderLock() {
  document.getElementById("app").innerHTML = `<div class="lock-screen"><div style="font-size:48px">📚</div><h1>LernLotse gesperrt</h1><div style="width:100%;max-width:260px;margin-top:14px"><div class="field"><input id="pin-in" type="password" inputmode="numeric" placeholder="PIN" style="text-align:center;font-size:20px" /></div><button class="btn btn-primary btn-block" id="pin-go">Entsperren</button></div></div>`;
  document.getElementById("pin-go").onclick = () => { if (verifyPin(document.getElementById("pin-in").value.trim(), state.settings.pinHash)) { locked = false; render(); } else toast("Falsche PIN"); };
}

function renderOnboarding() {
  document.getElementById("app").innerHTML = `<div class="onboarding"><div class="card hero-card" style="text-align:center;padding:24px 18px"><div style="font-size:52px">📚🧭</div><h1 style="margin:6px 0">Willkommen bei LernLotse</h1><p class="topbar-sub" style="line-height:1.5;margin-bottom:16px">Dein 100 % offline Lern-, Karteikarten- (SM-2), Prüfungs- & Noten-Cockpit für Schule, Ausbildung & Studium.</p><div style="text-align:left;font-size:13px;display:grid;gap:7px;margin-bottom:18px"><div>✔ SM-2 Spaced Repetition & Lückentext-Karten ({{c1::...}})</div><div>✔ Prüfungs-Tagesplan, Lern-Streak & 14-Tage-Heatmap</div><div>✔ Notenschnitt, ECTS, KMK-15-Punkte & IHK-Prozentschlüssel</div><div>✔ Skript- & Prüfungsplan-OCR (Apple Vision) direkt zu Karten</div><div>✔ AES-256-GCM Tresor-Backup — 100 % offline</div></div><button class="btn btn-primary btn-block" id="ob-demo">Mit Demo-Studium starten</button><button class="btn btn-block" id="ob-empty" style="margin-top:10px">Leer starten</button></div></div>`;
  document.getElementById("ob-demo").onclick = () => { state = createDemoData(); persist(); render(); toast("Demo geladen"); };
  document.getElementById("ob-empty").onclick = () => { state.settings.onboardingDone = true; persist(); render(); };
}

function renderCockpit() {
  const today = todayEpochDay();
  const score = computeReadinessScore({ cards: state.cards, exams: state.exams, sessions: state.sessions, grades: state.grades, todayDay: today });
  const streak = computeStudyStreak(state.sessions, state.cards, today);
  const hm = buildHeatmap14Days(state.sessions, state.cards, today);
  const dueCount = state.cards.filter((c) => (c.nextDueEpochDay ?? today) <= today).length;
  const hmColors = ["rgba(255,255,255,0.08)", "#312E81", "#4F46E5", "#818CF8", "#34D399"];

  return `
    <div class="card hero-card">
      <div class="row"><div><div class="topbar-sub">Lern-Readiness</div><div class="hero-val">${score.totalScore} / 100</div></div><span class="badge badge-good">🔥 ${streak} Tage Streak</span></div>
      <div class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">Fällige Karten</div><div class="kpi-val">${dueCount}</div></div>
        <div class="kpi-box"><div class="kpi-label">Status</div><div class="kpi-val">${esc(score.statusLabel)}</div></div>
        <div class="kpi-box"><div class="kpi-label">Prüfungen</div><div class="kpi-val">${state.exams.length}</div></div>
        <div class="kpi-box"><div class="kpi-label">Fokus-Sessions</div><div class="kpi-val">${state.sessions.length}</div></div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn btn-primary" style="flex:1" id="log-pom">+ 25 Min. Fokus</button>
        <button class="btn" id="cta-ocr">📷 Skript-OCR</button>
      </div>
    </div>
    <div class="card">
      <strong>14-Tage Lern-Heatmap</strong>
      <div class="heatmap">${hm.map((d) => `<div class="hm-cell" style="background:${hmColors[d.intensityLevel]}" title="${d.focusMinutes} Min."></div>`).join("")}</div>
    </div>
  `;
}

function renderCards() {
  const today = todayEpochDay();
  const due = state.cards.filter((c) => (c.nextDueEpochDay ?? today) <= today);
  const current = due[0];
  return `
    <div class="row" style="margin-bottom:10px"><button class="btn btn-primary" style="flex:1" id="add-card">+ Neue Karte</button><button class="btn" id="ocr-card">📷 OCR → Karten</button></div>
    ${current ? `
      <div class="card hero-card">
        <div class="topbar-sub">Fällige Karte (1 / ${due.length}) · Box ${current.box || 1}</div>
        <div style="font-size:18px;font-weight:700;margin:14px 0;line-height:1.45">${esc(parseCloze(current.front).prompt)}</div>
        ${reviewRevealed ? `
          <div style="padding:12px;border-radius:12px;background:rgba(19,17,48,0.6);margin-bottom:14px;line-height:1.45">${esc(current.back)}</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
            ${Object.values(REVIEW_RATINGS).map((r) => `<button class="btn btn-sm" data-rate="${r.id}" data-cid="${esc(current.id)}">${r.label}<br><span style="font-size:10px;opacity:0.8">${previewNextIntervalLabel(current, r.id, today)}</span></button>`).join("")}
          </div>
        ` : `<button class="btn btn-primary btn-block" id="rev-btn">Antwort zeigen</button>`}
      </div>
    ` : '<div class="card"><div class="topbar-sub">Alle fälligen Karten für heute erledigt! 🎉</div></div>'}
    <div class="card"><strong>Alle Karten (${state.cards.length})</strong>${state.cards.map((c) => `<div class="list-item"><div><strong>${esc(c.front.slice(0, 65))}</strong><div class="topbar-sub">Box ${c.box || 1} · Intervall ${c.intervalDays || 0} T. · EF ${c.easeFactor || 2.5}</div></div></div>`).join("")}</div>
  `;
}

function renderExams() {
  const today = todayEpochDay();
  return `
    <div class="card">
      <div class="row" style="margin-bottom:8px"><strong>Prüfungen & Tagesplan</strong><button class="btn btn-primary btn-sm" id="add-exam">+ Prüfung</button></div>
      ${state.exams.map((ex) => {
        const plan = buildExamDailyPlan(ex, today);
        return `<div class="list-item"><div style="flex:1">
          <div class="row"><strong>${esc(ex.title)}</strong><span class="badge ${plan.urgency === "KRITISCH" ? "badge-bad" : plan.urgency === "HOCH" ? "badge-warn" : "badge-good"}">${plan.urgency}</span></div>
          <div class="topbar-sub">Termin: ${isoFromEpochDay(ex.examEpochDay)} (noch ${plan.daysRemaining} T.) · Fortschritt ${ex.progressPercent}% · Empf. ${plan.recommendedFocusMinutesPerDay} Min./Tag</div>
        </div></div>`;
      }).join("") || '<div class="topbar-sub">Noch keine Prüfungen angelegt.</div>'}
    </div>
  `;
}

function renderGrades() {
  const gs = computeGradeSummary(state.grades, 1.5);
  return `
    <div class="card hero-card">
      <div class="row"><div><div class="topbar-sub">Gewichteter Schnitt</div><div class="hero-val">${gs.weightedAverage != null ? gs.weightedAverage.toFixed(2).replace(".", ",") : "–"}</div></div><span class="badge badge-good">${gs.passedEcts} ECTS bestanden</span></div>
    </div>
    <div class="card" id="ll-conv">
      <strong>KMK-Punkte & IHK-Umrechner</strong>
      <div class="field-grid" style="margin-top:8px">
        <div class="field"><label>KMK-Punkte (0–15)</label><input id="kmk-in" type="number" value="12" min="0" max="15" /></div>
        <div class="field"><label>IHK-Prozent (0–100)</label><input id="ihk-in" type="number" value="85" min="0" max="100" /></div>
      </div>
      <div id="conv-out" class="kpi-grid">
        <div class="kpi-box"><div class="kpi-label">KMK Note</div><div class="kpi-val">${kmkPointsToGrade(12).toFixed(2).replace(".", ",")}</div></div>
        <div class="kpi-box"><div class="kpi-label">IHK Note</div><div class="kpi-val">${ihkPercentToGrade(85).grade.toFixed(1).replace(".", ",")} (${ihkPercentToGrade(85).label})</div></div>
      </div>
    </div>
    <div class="card"><strong>Noten (${state.grades.length})</strong>${state.grades.map((g) => `<div class="list-item"><span>${esc(g.title)} (${g.ects} ECTS)</span><strong>${g.grade.toFixed(1).replace(".", ",")}</strong></div>`).join("")}</div>
  `;
}

function renderMore() {
  return `
    <div class="section-title">Tresor & Backup</div>
    <div class="card"><div style="display:grid;gap:8px">
      <button class="btn" id="exp-json">💾 Backup als Klartext-JSON</button>
      <button class="btn btn-primary" id="exp-vault">🔐 Verschlüsseltes AES-256-GCM Backup</button>
      <button class="btn" id="imp-vault">📥 Backup wiederherstellen</button>
    </div></div>
    <div class="section-title">Sicherheit & Design</div>
    <div class="card">
      <div class="switch-row"><div><strong>App-PIN</strong><div class="topbar-sub">${state.settings.pinHash ? "Aktiv" : "Aus"}</div></div><button class="btn btn-sm" id="set-pin">${state.settings.pinHash ? "Ändern/Aus" : "Einrichten"}</button></div>
      <div class="chip-row" style="margin-top:10px">${ACCENT_THEMES.map((a) => `<button class="chip ${state.settings.accentTheme === a.id ? "active" : ""}" data-acc="${a.id}">${esc(a.name)}</button>`).join("")}</div>
    </div>
    <div class="card">
      <strong>100 % Offline & Datenschutz</strong>
      <div class="row" style="margin-top:10px"><button class="btn btn-sm" id="load-demo">Demo laden</button><button class="btn btn-sm btn-danger" id="wipe-all">Alles löschen</button></div>
      <div class="topbar-sub" style="margin-top:10px">LernLotse iOS v1.0 · © 2026 Andrej Uvalic. Alle Rechte vorbehalten.</div>
    </div>
  `;
}

async function runOcr() {
  let text = "";
  try { if (LernNative && nativeFeatures.documents) { const s = await LernNative.scanDocument(); if (s?.pages?.[0]) { const o = await LernNative.recognize({ data: s.pages[0] }); text = o?.text || ""; } } } catch {}
  if (!text) {
    openModal(`<h3 style="margin:0 0 8px">Skript / Prüfungsplan OCR</h3><div class="field"><textarea id="ot" rows="5" placeholder="z. B. Mitose -> Zellteilung mit identischem Erbgut"></textarea></div><div class="row"><button class="btn" id="mc">Abbrechen</button><button class="btn btn-primary" id="mp">Importieren</button></div>`, (r) => {
      r.querySelector("#mc").onclick = closeModal;
      r.querySelector("#mp").onclick = () => {
        const p = parseStudyOcr(r.querySelector("#ot").value);
        for (const c of p.extractedCards) state.cards.push({ id: uid(), front: c.front, back: c.back, repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0, box: 1, nextDueEpochDay: todayEpochDay() });
        persist(); closeModal(); render(); toast(`${p.extractedCards.length} Karten erstellt`);
      };
    });
    return;
  }
  const p = parseStudyOcr(text);
  for (const c of p.extractedCards) state.cards.push({ id: uid(), front: c.front, back: c.back, repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0, box: 1, nextDueEpochDay: todayEpochDay() });
  persist(); render(); toast(`${p.extractedCards.length} Karten aus OCR erstellt`);
}

function bindEvents() {
  document.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => { tab = b.dataset.tab; reviewRevealed = false; render(); }; });
  const lp = document.getElementById("log-pom"); if (lp) lp.onclick = () => { state.sessions.push({ id: uid(), epochDay: todayEpochDay(), minutes: 25 }); persist(); render(); toast("+25 Min. Fokus verbucht!"); };
  const co = document.getElementById("cta-ocr") || document.getElementById("ocr-card"); if (co) co.onclick = () => runOcr();
  const rb = document.getElementById("rev-btn"); if (rb) rb.onclick = () => { reviewRevealed = true; render(); };
  document.querySelectorAll("[data-rate]").forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.cid, rate = b.dataset.rate;
      state.cards = state.cards.map((c) => (c.id === id ? applySm2Review(c, rate, todayEpochDay()) : c));
      reviewRevealed = false; persist(); render();
    };
  });
  const ac = document.getElementById("add-card");
  if (ac) ac.onclick = () => openModal(`<h3 style="margin:0 0 10px">Neue Lernkarte</h3><div class="field"><label>Vorderseite (auch {{c1::Lücke}})</label><textarea id="cf-f" rows="2"></textarea></div><div class="field"><label>Rückseite</label><textarea id="cf-b" rows="2"></textarea></div><div class="row"><button class="btn" id="mc">Abbrechen</button><button class="btn btn-primary" id="ms">Speichern</button></div>`, (r) => {
    r.querySelector("#mc").onclick = closeModal;
    r.querySelector("#ms").onclick = () => { const f = r.querySelector("#cf-f").value.trim(), b = r.querySelector("#cf-b").value.trim(); if (!f) return; state.cards.push({ id: uid(), front: f, back: b, repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0, box: 1, nextDueEpochDay: todayEpochDay() }); persist(); closeModal(); render(); };
  });
  const conv = document.getElementById("ll-conv");
  if (conv) conv.oninput = () => {
    const k = kmkPointsToGrade(Number(document.getElementById("kmk-in").value));
    const ih = ihkPercentToGrade(Number(document.getElementById("ihk-in").value));
    document.getElementById("conv-out").innerHTML = `<div class="kpi-box"><div class="kpi-label">KMK Note</div><div class="kpi-val">${k.toFixed(2).replace(".", ",")}</div></div><div class="kpi-box"><div class="kpi-label">IHK Note</div><div class="kpi-val">${ih.grade.toFixed(1).replace(".", ",")} (${ih.label})</div></div>`;
  };
  const ej = document.getElementById("exp-json"); if (ej) ej.onclick = () => shareFile("LernLotse-Backup.json", exportPlainBackup(state), "LernLotse Backup");
  const ev = document.getElementById("exp-vault"); if (ev) ev.onclick = () => openModal(`<h3 style="margin:0 0 8px">AES-256-GCM Tresor</h3><div class="field"><input id="pw" type="password" placeholder="Mind. 6 Zeichen" /></div><div class="row"><button class="btn" id="mc">Abbrechen</button><button class="btn btn-primary" id="mg">Verschlüsseln</button></div>`, (r) => { r.querySelector("#mc").onclick = closeModal; r.querySelector("#mg").onclick = async () => { try { const e = await encryptBackup(state, r.querySelector("#pw").value); closeModal(); shareFile("LernLotse-Tresor.llenc", e, "LernLotse Tresor"); } catch (err) { toast(err.message); } }; });
  const iv = document.getElementById("imp-vault"); if (iv) iv.onclick = () => openModal(`<h3 style="margin:0 0 8px">Backup wiederherstellen</h3><div class="field"><input id="if" type="file" /></div><div class="field"><input id="ip" type="password" placeholder="Passwort (falls Tresor)" /></div><div class="row"><button class="btn" id="mc">Abbrechen</button><button class="btn btn-primary" id="mg">Import</button></div>`, (r) => { r.querySelector("#mc").onclick = closeModal; r.querySelector("#mg").onclick = async () => { const f = r.querySelector("#if").files?.[0]; if (!f) return; const t = await f.text(); try { const d = isEncryptedBackup(t) ? await decryptBackup(t, r.querySelector("#ip").value) : importPlainBackup(t); state.cards = d.cards || []; state.exams = d.exams || []; state.sessions = d.sessions || []; state.grades = d.grades || []; persist(); closeModal(); render(); toast("Importiert"); } catch { toast("Import fehlgeschlagen"); } }; });
  const sp = document.getElementById("set-pin"); if (sp) sp.onclick = () => openModal(`<h3 style="margin:0 0 8px">App-PIN</h3><div class="field"><input id="pn" type="password" inputmode="numeric" placeholder="Leer = Aus" /></div><div class="row"><button class="btn" id="mc">Abbrechen</button><button class="btn btn-primary" id="ms">Speichern</button></div>`, (r) => { r.querySelector("#mc").onclick = closeModal; r.querySelector("#ms").onclick = () => { const v = r.querySelector("#pn").value.trim(); state.settings.pinHash = v ? hashPin(v) : null; persist(); closeModal(); render(); }; });
  document.querySelectorAll("[data-acc]").forEach((b) => { b.onclick = () => { state.settings.accentTheme = b.dataset.acc; persist(); applyTheme(); render(); }; });
  const ld = document.getElementById("load-demo"); if (ld) ld.onclick = () => { state = createDemoData(); persist(); render(); toast("Demo geladen"); };
  const wa = document.getElementById("wipe-all"); if (wa) wa.onclick = () => { resetState(); state = loadState(); render(); toast("Gelöscht"); };
}

function render() {
  applyTheme();
  if (locked && state.settings.pinHash) return renderLock();
  if (!state.settings.onboardingDone && !state.cards.length) return renderOnboarding();
  const titles = { cockpit: "LernLotse Cockpit", cards: "Lernkarten (SM-2)", exams: "Prüfungen", grades: "Noten & Rechner", more: "Mehr & Tresor" };
  let body = "";
  if (tab === "cockpit") body = renderCockpit();
  else if (tab === "cards") body = renderCards();
  else if (tab === "exams") body = renderExams();
  else if (tab === "grades") body = renderGrades();
  else body = renderMore();
  document.getElementById("app").innerHTML = `
    <div class="topbar"><div><h1>${titles[tab]}</h1><div class="topbar-sub">100 % offline · SM-2 & Prüfungen</div></div><button class="btn btn-primary btn-sm" id="top-c">+ Karte</button></div>
    <div class="content">${body}</div>
    <nav class="tabbar">
      <button class="tab-btn ${tab === "cockpit" ? "active" : ""}" data-tab="cockpit"><span class="tab-icon">🧭</span>Cockpit</button>
      <button class="tab-btn ${tab === "cards" ? "active" : ""}" data-tab="cards"><span class="tab-icon">🃏</span>Karten</button>
      <button class="tab-btn ${tab === "exams" ? "active" : ""}" data-tab="exams"><span class="tab-icon">📅</span>Prüfungen</button>
      <button class="tab-btn ${tab === "grades" ? "active" : ""}" data-tab="grades"><span class="tab-icon">🎓</span>Noten</button>
      <button class="tab-btn ${tab === "more" ? "active" : ""}" data-tab="more"><span class="tab-icon">⚙️</span>Mehr</button>
    </nav>
  `;
  document.getElementById("top-c").onclick = () => { tab = "cards"; render(); document.getElementById("add-card")?.click(); };
  bindEvents();
}
(async () => { try { if (LernNative?.features) nativeFeatures = await LernNative.features(); } catch {} render(); })();
