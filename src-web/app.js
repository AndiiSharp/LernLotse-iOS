// LernLotse iOS: Oberfläche und Ablauf (Vanilla JS).
import {
  CARD_TYPES, EXAM_TYPES, NOTE_TYPES, RATINGS, URGENCY, activeDays, clozeParts, clozePlain, ectsLoad, epochDayFromIso, examPlan, formatDate, formatShort, gradeSummary, gradeToPoints, hashPin, heatmap, isDue,
  isoFromEpochDay, minutesOn, neededGrade, nextLabel, pagePlan, percentToGrade, pointsToGrade, progress, review, reviewsOn, statistics, streak, todayEpochDay, verifyPin,
} from "./domain.js";
import {
  LISTS, TRASHABLE, cardsCsv, decrypt, encrypt, focusedMinutes, importCards, learnQueue, make, newTimer, nextPhase, pauseTimer, payload, phaseMs, readPayload, readStudyText, runTimer, search, shuffled, studyCsv, timeLeft, toBase64,
} from "./study.js";
import { domains, entries, examChecklists, focusPresets, methodGuides, profileTemplates, starterDecks, subjectTemplates } from "./data.js";
import { addDeck, clearState, emptyState, exampleState, loadState, savedRaw, saveState } from "./store.js";
import { icon, notify, num, revealActive, theme } from "./kit.js";

const VERSION = "2.0.0";
const WEB = "https://andiisharp.github.io/LernLotse-iOS/";
const Cap = window.Capacitor?.Plugins || {};
const Native = Cap.LernNative;

let state = loadState();
let tab = 0;
const sub = { exams: 0, more: 0 };
let locked = Boolean(state.settings.pinHash);
let query = "", cardQuery = "", cardSubject = 0, cardFilter = "ALL", cardLimit = 40, formulaDomain = domains[0], run = null, scanText = "", scanResult = null, biometry = "";
const calc = { points: 11, percent: 78, avg: 2.3, weight: 30, next: 10, target: 2.2, ects: 6, weeks: 15, pages: 240, read: 60, days: 20, buffer: 2, rate: 8 };
const calcDef = { ...calc };

// ---------- Helfer ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, d = 1) => Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: d });
const input = (n) => fmt(n, 2).replace(/\./g, "");
const count = (n, one, many) => n + " " + (n === 1 ? one : many);
const cards = (n) => count(n, "Karte", "Karten");
const time = (min) => (min < 60 ? min + " Min." : Math.floor(min / 60) + " Std." + (min % 60 ? " " + (min % 60) + " Min." : ""));
const val = (id) => (document.getElementById(id)?.value ?? "").trim();
const weekday = (d, style = "short") => new Date(d * 86400000).toLocaleDateString("de-DE", { weekday: style, timeZone: "UTC" });
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const isoWeekday = (d) => ((d + 3) % 7) + 1;
const inDays = (d) => (d < 0 ? "vorbei" : d === 0 ? "heute" : d === 1 ? "morgen" : "in " + d + " Tagen");

const toast = (msg, undo) => notify(msg, undo);
function haptic(style = "LIGHT") { try { Cap.Haptics?.impact({ style }); } catch {} }
/** Speichert, meldet und zeichnet neu. Mit undoable lässt sich der Schritt auf den zuletzt gespeicherten Stand zurücknehmen. */
function changed(msg, undoable = false) {
  const before = undoable ? savedRaw() : null;
  saveState(state);
  if (undoable) haptic();
  if (msg) toast(msg, before ? () => { state = JSON.parse(before); changed("Rückgängig gemacht."); } : undefined);
  render(); remind();
}

const THEMES = { indigo: ["Tinte", "#4f46e5", "#f2f1fa", "#12122a", "#1d1d3d"], forest: ["Tafel", "#1f7a5c", "#eff5f1", "#0c1d17", "#163027"], plum: ["Beere", "#a02c6d", "#f9f1f5", "#220f1a", "#361a2a"], sun: ["Bernstein", "#a65a08", "#faf5ec", "#211606", "#35250f"], slate: ["Graphit", "#475569", "#f2f4f6", "#11151a", "#1d242c"] };
function applyTheme() { const s = state.settings, w = THEMES[s.theme] || THEMES.indigo; theme({ accent: w[1], accent2: "#d97706", lightBg: w[2], darkBg: w[3], darkCard: w[4], dark: Boolean(s.darkMode), highContrast: s.highContrast, reducedMotion: s.reducedMotion }); }

const btn = (act, label, cls = "", extra = "") => '<button class="btn ' + cls + '" data-act="' + act + '" ' + extra + ">" + label + "</button>";
const iconBtn = (act, name, label, cls = "") => btn(act, icon(name), "btn-sm " + cls, 'aria-label="' + esc(label) + '"');
const chip = (act, label, on) => '<button class="chip' + (on ? " active" : "") + '" data-act="' + act + '" aria-pressed="' + Boolean(on) + '">' + label + "</button>";
const badge = (label, kind = "info") => '<span class="badge badge-' + kind + '">' + esc(label) + "</span>";
const card = (title, body, cls = "") => '<div class="card ' + cls + '">' + (title ? "<h3>" + esc(title) + "</h3>" : "") + body + "</div>";
const empty = (text, action = "") => '<div class="empty"><p>' + esc(text) + "</p>" + action + "</div>";
const kpi = (label, value) => '<div class="kpi-box"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-val">' + esc(value) + "</div></div>";
const lib = (title, note, body) => '<details class="lib"><summary><b>' + esc(title) + "</b>" + (note ? '<br><span class="small">' + esc(note) + "</span>" : "") + "</summary>" + body + "</details>";
const res = (label, v) => '<div class="row res"><span>' + esc(label) + "</span><b>" + esc(v) + "</b></div>";
const bar = (pct, color = "") => '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(0, Math.min(100, pct)) + "%" + (color ? ";background:" + color : "") + '"></div></div>';
const subTabs = (key, names) => '<div class="chip-row">' + names.map((l, i) => '<button class="chip' + (sub[key] === i ? " active" : "") + '" data-sub="' + key + ":" + i + '">' + l + "</button>").join("") + "</div>";
function field(id, label, value = "", type = "text", extra = "") {
  if (type === "textarea") return '<label class="fld">' + esc(label) + '<textarea id="' + id + '" rows="3" ' + extra + ">" + esc(value) + "</textarea></label>";
  if (type === "number") { type = "text"; extra = 'inputmode="decimal" ' + extra; }
  return '<label class="fld">' + esc(label) + '<input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + " /></label>";
}
const options = (list, current) => list.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(current) ? " selected" : "") + ">" + esc(l) + "</option>").join("");
const select = (id, label, map, current) => '<label class="fld">' + esc(label) + '<select id="' + id + '">' + options(Array.isArray(map) ? map : Object.entries(map), current) + "</select></label>";
const sw = (id, label, on, note = "") => '<label class="switch-row"><span>' + esc(label) + (note ? '<br><span class="small">' + esc(note) + "</span>" : "") + '</span><input type="checkbox" data-set="' + id + '"' + (on ? " checked" : "") + " /></label>";
const tick = (act, on, label) => '<button class="tick' + (on ? " on" : "") + '" data-act="' + act + '" role="checkbox" aria-checked="' + Boolean(on) + '" aria-label="' + esc(label) + '">' + (on ? icon("check") : "") + "</button>";
const grid = (x) => '<div class="field-grid">' + x + "</div>";

function openModal(html) { document.getElementById("toast-root").innerHTML = ""; const r = document.getElementById("modal-root"); r.innerHTML = '<div class="modal-backdrop"><div class="modal-sheet" role="dialog" aria-modal="true">' + html + "</div></div>"; r.firstChild.onclick = (e) => { if (e.target === r.firstChild) closeModal(); }; }
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
function form(title, html, save, extra = "") {
  openModal("<h3>" + esc(title) + "</h3>" + html + '<div class="row" style="margin-top:12px">' + btn("close", "Abbrechen") + extra + '<button class="btn btn-primary" id="fsave">Speichern</button></div>');
  document.getElementById("fsave").onclick = () => { if (save() !== false) closeModal(); };
}
const need = (msg) => { toast(msg); return false; };
const remove = (k, id, label) => btn("del:" + k + ":" + id, icon("trash"), "btn-danger", 'aria-label="' + label + ' löschen"');

async function shareFile(filename, content, title) {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  if (Cap.Filesystem && Cap.Share) {
    try { const r = await Cap.Filesystem.writeFile({ path: filename, data: toBase64(bytes), directory: "CACHE" }); await Cap.Share.share({ title, url: r.uri }); }
    catch (e) { if (!/cancel/i.test(String(e?.message))) toast("Teilen hat nicht geklappt. Bitte versuche es noch einmal."); }
    return;
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes])); a.download = filename; a.click(); toast(filename + " gespeichert");
}

// ---------- Daten ----------
const T = () => todayEpochDay();
const profile = () => state.profiles.find((p) => p.id === state.settings.profileId) || state.profiles[0];
const of = (k) => { const id = profile()?.id; return state[k].filter((x) => x.profileId === id && !x.isDeleted); };
const byId = (k, id) => state[k].find((x) => x.id === Number(id));
const add = (k, o) => make(state, k, { profileId: profile().id, ...o });
const subject = (id) => state.subjects.find((s) => s.id === id && !s.isDeleted);
const subjectName = (id) => subject(id)?.name || "";
const color = (id) => { const s = subject(id); return s ? "#" + (s.colorHex & 0xffffff).toString(16).padStart(6, "0") : "var(--muted)"; };
const dot = (id) => '<i class="dot" style="background:' + color(id) + '"></i>';
const subjectList = (none) => [...(none ? [[0, none]] : []), ...of("subjects").map((s) => [s.id, s.name])];
const system = () => profile().gradingSystem;
const showGrade = (g) => (system() === "POINTS_0_15" ? gradeToPoints(g) + " Punkte" : fmt(g, 2));
const days = () => activeDays(of("focusSessions"), of("flashcards"), state.reviewDays);
const openExams = () => of("exams").filter((e) => e.status === "GEPLANT").sort((a, b) => a.examEpochDay - b.examEpochDay);
const queue = () => { const p = profile(), t = T(), fresh = of("flashcards").filter((c) => c.totalReviews === 1 && c.lastReviewEpochDay === t).length; return learnQueue(of("flashcards"), t, p.dailyCardGoal - fresh); };

// ---------- Erinnerungen ----------
async function remind(ask = false) {
  const LN = Cap.LocalNotifications;
  if (!LN) return !ask;
  try {
    const old = ((await LN.getPending()).notifications || []).filter((n) => n.id !== 7000).map((n) => ({ id: n.id }));
    if (old.length) await LN.cancel({ notifications: old });
    if (!state.settings.remindersEnabled || !profile()) return true;
    const perm = ask ? await LN.requestPermissions() : await LN.checkPermissions();
    if (perm.display !== "granted") return false;
    const list = [], today = T(), hour = Number(state.settings.reminderHour) || 17, learned = days().has(today);
    for (let d = learned ? 1 : 0; d < 14; d++) {
      const at = new Date(); at.setDate(at.getDate() + d); at.setHours(hour, 0, 0, 0); if (at.getTime() < Date.now() + 60000) continue;
      const due = of("flashcards").filter((c) => isDue(c, today + d)).length, exam = openExams().find((e) => [1, 3, 7].includes(e.examEpochDay - today - d));
      if (exam) list.push([at, exam.title + " ist " + inDays(exam.examEpochDay - today - d), due ? cards(due) + " warten auf dich." : "Sieh dir deinen Plan noch einmal an."]);
      else if (due) list.push([at, "Zeit für deine Karten", cards(due) + (due === 1 ? " ist fällig." : " sind fällig.")]);
    }
    if (list.length) await LN.schedule({ notifications: list.map(([at, title, body], i) => ({ id: 6100 + i, title, body, schedule: { at, allowWhileIdle: true } })) });
    return true;
  } catch { return false; }
}

// ---------- Heute ----------
function renderToday() {
  const p = profile(), t = T(), q = queue(), minutes = minutesOn(of("focusSessions"), t), done = reviewsOn(of("flashcards"), state.reviewDays, t), run = streak(days(), t), active = days();
  const exams = openExams().filter((e) => e.examEpochDay >= t).slice(0, 4), past = openExams().filter((e) => e.examEpochDay < t), tasks = of("tasks").filter((x) => !x.isCompleted || x.completedEpochDay === t).sort((a, b) => a.isCompleted - b.isCompleted || (a.dueEpochDay ?? 1e9) - (b.dueEpochDay ?? 1e9)), blocks = of("weeklyBlocks").filter((b) => b.isActive && b.dayOfWeek === isoWeekday(t)).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const hits = search(query, { flashcards: of("flashcards"), exams: of("exams"), tasks: of("tasks"), notes: of("notes") }), monday = t - isoWeekday(t) + 1;
  return '<div class="search wide">' + icon("search") + '<input id="tsearch" type="search" placeholder="Karten, Prüfungen, Notizen" value="' + esc(query) + '" aria-label="Alles durchsuchen" /></div>'
    + (query.trim().length > 1 ? card(hits.length ? count(hits.length, "Treffer", "Treffer") : "Keine Treffer", hits.map((h) => '<button class="list-item hit" data-act="' + h.kind + ":" + h.id + '"><div><b>' + esc(h.title) + '</b><div class="small">' + h.type + "</div></div></button>").join("") || '<p class="muted">Prüfe die Schreibweise.</p>', "wide") : "")
    + '<div class="pile wide" style="--n:' + Math.min(2, Math.max(0, q.length - 1)) + '"><div class="pile-card">' + (q.length ? '<div class="pile-n">' + q.length + '</div><div class="pile-t">' + (q.length === 1 ? "Karte wartet" : "Karten warten") + '</div><p class="muted">Etwa ' + time(Math.max(1, Math.ceil(q.length * 0.4))) + "</p>" + btn("learn", icon("play") + "Lernrunde starten", "btn-primary btn-block") : of("flashcards").length ? '<div class="pile-t">Für heute ist alles wiederholt</div><p class="muted">Die nächsten Karten kommen von allein, sobald sie dran sind.</p>' + btn("practice", "Trotzdem üben", "btn-block") : '<div class="pile-t">Noch keine Karten</div><p class="muted">Schreib deine erste Karte oder nimm einen fertigen Satz.</p><div class="row-wrap" style="justify-content:center">' + btn("card", "Karte schreiben", "btn-primary") + btn("decks", "Fertige Sätze") + "</div>") + "</div></div>"
    + card("", '<div class="row"><div><b class="big">' + (run ? count(run, "Tag", "Tage") + " am Stück" : "Starte eine neue Serie") + '</b><div class="small">' + (active.has(t) ? "Heute ist geschafft" : run ? "Lerne heute, damit sie hält" : "Eine Karte reicht") + "</div></div>" + icon("flame") + '</div><div class="week">' + DAYS.map((d, i) => '<div class="' + (active.has(monday + i) ? "on" : "") + (monday + i === t ? " today" : "") + '"><i>' + (active.has(monday + i) ? icon("check") : "") + "</i>" + d.slice(0, 2) + "</div>").join("") + '</div><div class="goal"><span>Fokuszeit</span><b>' + minutes + " von " + p.dailyFocusGoalMinutes + " Min.</b></div>" + bar(100 * minutes / Math.max(1, p.dailyFocusGoalMinutes)) + '<div class="goal"><span>Wiederholungen</span><b>' + done + " von " + p.dailyCardGoal + "</b></div>" + bar(100 * done / Math.max(1, p.dailyCardGoal)))
    + past.map((e) => card("Wie lief es?", "<p>" + esc(e.title) + " war am " + formatDate(e.examEpochDay) + ".</p>" + btn("result:" + e.id, "Ergebnis eintragen", "btn-primary"))).join("")
    + (exams.length ? card("Nächste Prüfungen", exams.map((e) => { const x = examPlan(e, t); return '<button class="list-item hit" data-act="exam:' + e.id + '"><span class="count" style="--c:' + color(e.subjectId) + '"><b>' + x.days + "</b><small>" + (x.days === 1 ? "Tag" : "Tage") + "</small></span><div><b>" + esc(e.title) + '</b><div class="small">' + (x.remaining ? "Heute rund " + x.minutes + " Min. dafür lernen" : "Gut vorbereitet") + "</div>" + bar(progress(e), color(e.subjectId)) + "</div></button>"; }).join("")) : card("Nächste Prüfung", empty("Trage einen Termin ein. Dann siehst du, wie viel am Tag zu tun ist.", btn("exam", icon("plus") + "Prüfung"))))
    + (blocks.length ? card("Heute im Wochenplan", blocks.map((b) => '<div class="list-item"><div><b>' + b.startTime + "  " + esc(b.title || subjectName(b.subjectId) || "Lernzeit") + '</b><div class="small">' + time(b.durationMinutes) + "</div></div>" + iconBtn("blockStart:" + b.id, "play", "Fokuszeit dafür starten") + "</div>").join("")) : "")
    + card("Aufgaben", tasks.map((x) => '<div class="list-item">' + tick("task:" + x.id, x.isCompleted, x.title + " erledigt") + '<button class="hit" data-act="editTask:' + x.id + '"><span class="' + (x.isCompleted ? "struck" : "") + '">' + esc(x.title) + '</span><div class="small">' + dot(x.subjectId) + esc([subjectName(x.subjectId), x.dueEpochDay != null ? (x.dueEpochDay < t && !x.isCompleted ? "seit " + formatShort(x.dueEpochDay) + " offen" : inDays(x.dueEpochDay - t)) : ""].filter(Boolean).join(" · ")) + "</div></button>" + (x.priority === "HOCH" && !x.isCompleted ? badge("Wichtig", "warn") : "") + "</div>").join("") + "<p>" + btn("editTask", icon("plus") + "Aufgabe") + "</p>");
}

// ---------- Karten ----------
function cardList() {
  const t = T(), q = cardQuery.toLowerCase().trim();
  return of("flashcards").filter((c) => (!cardSubject || c.subjectId === cardSubject) && (cardFilter === "ALL" || (cardFilter === "DUE" ? isDue(c, t) : cardFilter === "NEW" ? !c.totalReviews : cardFilter === "STAR" ? c.isStarred : c.lapses >= 2)) && (!q || (c.front + " " + c.back + " " + c.tags).toLowerCase().includes(q)));
}
function cardRows() {
  const l = cardList(), t = T();
  return (l.length ? l.slice(0, cardLimit).map((c) => '<button class="mini" data-act="card:' + c.id + '" style="--c:' + color(c.subjectId) + '"><b>' + esc(clozePlain(c.front)) + '</b><span class="small">' + (c.totalReviews ? "Box " + c.boxLevel + " · " + (isDue(c, t) ? "fällig" : inDays(c.nextReviewEpochDay - t)) : "Neu") + (c.isStarred ? " · Gemerkt" : "") + "</span></button>").join("") : '<div class="wide">' + empty(of("flashcards").length ? "Hier passt keine Karte zum Filter." : "Noch keine Karten.") + "</div>") + (l.length > cardLimit ? '<div class="wide">' + btn("moreCards", "Mehr anzeigen (" + (l.length - cardLimit) + ")", "btn-block") + "</div>" : "");
}
function renderCards() {
  const all = of("flashcards"), l = cardList(), t = T(), name = cardSubject ? subjectName(cardSubject) : "allen Fächern";
  return '<div class="chip-row">' + chip("cardSubject:0", "Alle Fächer", !cardSubject) + of("subjects").map((s) => chip("cardSubject:" + s.id, dot(s.id) + esc(s.name), cardSubject === s.id)).join("") + "</div>"
    + '<div class="row-wrap wide" style="margin-bottom:12px">' + btn("card", icon("plus") + "Karte", "btn-primary") + btn("decks", "Fertige Sätze") + btn("import", "Einlesen") + "</div>"
    + (all.length ? '<div class="modes wide">' + [["learn", "Lernen", cards(learnQueue(all.filter((c) => !cardSubject || c.subjectId === cardSubject), t, profile().dailyCardGoal).length) + " fällig"], ["practice", "Frei üben", cards(l.length)], ["mock", "Probeprüfung", "mit Zeit und Note"]].map(([a, b, c]) => '<button class="mode" data-act="' + a + (a === "learn" ? ":" + cardSubject : "") + '"><b>' + b + '</b><span class="small">' + c + "</span></button>").join("") + "</div>" : "")
    + '<div class="search wide">' + icon("search") + '<input id="csearch" type="search" placeholder="In ' + esc(name) + ' suchen" value="' + esc(cardQuery) + '" aria-label="Karten durchsuchen" /></div>'
    + '<div class="chip-row">' + [["ALL", "Alle " + all.filter((c) => !cardSubject || c.subjectId === cardSubject).length], ["DUE", "Fällig"], ["NEW", "Neu"], ["HARD", "Schwierig"], ["STAR", "Gemerkt"]].map(([k, n]) => chip("cardFilter:" + k, n, cardFilter === k)).join("") + '</div><div class="minis wide" id="minis">' + cardRows() + "</div>";
}
function cardForm(c, preset = {}) {
  if (!of("subjects").length) return A.subject(null, () => cardForm(c, preset));
  const x = c || { cardType: "BASIS", subjectId: cardSubject || of("subjects")[0].id, ...preset };
  form(c ? "Karte bearbeiten" : "Neue Karte", select("cs", "Fach", subjectList(), x.subjectId) + select("cy", "Art", CARD_TYPES, x.cardType) + field("cf", "Vorderseite", x.front, "textarea") + '<p class="small">Für einen Lückentext das gesuchte Wort in {{doppelte Klammern}} setzen.</p>' + field("cb", "Rückseite", x.back, "textarea") + field("ch", "Hinweis (freiwillig)", x.hint) + '<label class="switch-row"><span>Merken</span><input type="checkbox" id="cm"' + (x.isStarred ? " checked" : "") + " /></label>", () => {
    if (!val("cf")) return need("Schreib etwas auf die Vorderseite.");
    if (!val("cb") && !/\{\{.+?\}\}/.test(val("cf"))) return need("Schreib etwas auf die Rückseite.");
    const o = { subjectId: Number(val("cs")), cardType: /\{\{.+?\}\}/.test(val("cf")) ? "LUECKENTEXT" : val("cy") === "LUECKENTEXT" ? "BASIS" : val("cy"), front: val("cf"), back: val("cb"), hint: val("ch"), isStarred: document.getElementById("cm").checked };
    if (c) Object.assign(c, o); else add("flashcards", { ...o, nextReviewEpochDay: T() });
    changed("Karte gespeichert.", true);
  }, c ? remove("flashcards", c.id, "Karte") : "");
}

// ---------- Lernrunde ----------
function startRun(mode, ids, minutes = 0) { if (!ids.length) return toast("Hier gibt es gerade keine Karten."); run = { mode, ids, at: 0, flipped: false, hint: false, right: 0, wrong: 0, again: {}, start: Date.now(), endAt: minutes ? Date.now() + minutes * 60000 : 0, minutes, done: false, back: null }; document.getElementById("toast-root").innerHTML = ""; haptic(); render(); }
function face(c, open) {
  const parts = clozeParts(c.front), gap = parts.some((p) => p[1]);
  return '<div class="q">' + parts.map(([s, g]) => (g ? '<mark class="' + (open ? "open" : "") + '">' + (open ? esc(s) : "&nbsp;&nbsp;?&nbsp;&nbsp;") + "</mark>" : esc(s))).join("") + "</div>" + (open && (c.back || !gap) ? '<div class="a">' + esc(c.back) + "</div>" : "");
}
function renderRun(app) {
  const r = run, n = r.ids.length, c = byId("flashcards", r.ids[r.at]);
  if (r.done || !c) {
    const total = r.right + r.wrong, pct = total ? Math.round(100 * r.right / total) : 0, g = percentToGrade(pct), next = Math.min(...of("flashcards").filter((x) => !isDue(x, T())).map((x) => x.nextReviewEpochDay));
    app.innerHTML = '<div class="run"><div class="run-end">' + (r.mode === "exam" ? '<div class="pile-n">' + g[0] + '</div><div class="pile-t">' + g[1] + "</div><p>" + r.right + " von " + n + " gewusst, das sind " + Math.round(100 * r.right / n) + " %.</p>" : '<div class="pile-t">Runde geschafft</div><p>' + cards(total) + " in " + time(Math.max(1, Math.round((r.stop - r.start) / 60000))) + " " + (r.wrong ? count(r.wrong, "Karte kommt", "Karten kommen") + " bald wieder." : "Alles gewusst.") + "</p>" + (r.mode === "learn" && Number.isFinite(next) ? '<p class="muted">Die nächste Karte ist ' + inDays(next - T()) + " dran.</p>" : "")) + btn("endRun", "Fertig", "btn-primary btn-block") + (r.mode === "exam" && r.miss?.length ? btn("repeatMiss", "Nicht gewusste Karten üben", "btn-block") : "") + "</div></div>";
    return;
  }
  app.innerHTML = '<div class="run"><header class="run-top">' + btn("endRun", "Beenden", "btn-sm") + '<div class="run-bar" role="progressbar" aria-valuenow="' + r.at + '" aria-valuemax="' + n + '"><i style="width:' + 100 * r.at / n + '%"></i></div><b id="runtime">' + (r.endAt ? clock(r.endAt - Date.now()) : r.at + 1 + "/" + n) + "</b></header>"
    + '<div class="stage' + (n - r.at > 1 ? " more" : "") + '"><button class="flash' + (r.flipped ? " open" : "") + '" data-act="flip" style="--c:' + color(c.subjectId) + '"><span class="flash-sub">' + esc(subjectName(c.subjectId)) + "</span>" + face(c, r.flipped) + (r.hint && !r.flipped && c.hint ? '<p class="muted">Hinweis: ' + esc(c.hint) + "</p>" : "") + '<span class="small flash-foot">' + (r.flipped ? "" : "Tippen zum Umdrehen") + "</span></button></div>"
    + '<footer class="run-foot">' + (!r.flipped ? '<div class="row-wrap">' + (c.hint && !r.hint ? btn("hint", "Hinweis") : "") + (r.back ? btn("backRun", "Zurück") : "") + btn("flip", "Antwort zeigen", "btn-primary grow") + "</div>" : r.mode === "learn" ? '<div class="rates">' + Object.entries(RATINGS).map(([k, x]) => '<button class="rate ' + k.toLowerCase() + '" data-act="rate:' + k + '"><b>' + x.label + "</b><small>" + (r.again[c.id] ? (k === "NOCHMAL" ? "gleich" : "weiter") : k === "NOCHMAL" ? "gleich" : nextLabel(c, k)) + "</small></button>").join("") + "</div>" : '<div class="rates two"><button class="rate nochmal" data-act="know:0"><b>Nicht gewusst</b></button><button class="rate gut" data-act="know:1"><b>Gewusst</b></button></div>') + "</footer></div>";
}
function finishRun() { run.done = true; run.stop = Date.now(); render(); remind(); }
function step(ok) {
  const r = run, id = r.ids[r.at], first = !r.again[id];
  r.back = { state: savedRaw(), run: JSON.stringify({ ...r, back: null }) };
  if (first) { r[ok ? "right" : "wrong"]++; if (!ok) (r.miss ||= []).push(id); }
  return first;
}
function advance() { run.at++; run.flipped = run.hint = false; if (run.at >= run.ids.length) finishRun(); else render(); }
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

// ---------- Prüfungen ----------
function renderExams() { return subTabs("exams", ["Termine", "Noten", "Wochenplan", "Rechner"]) + [examList, grades, weekPlan, calculators][sub.exams](); }
function examList() {
  const t = T(), open = openExams(), old = of("exams").filter((e) => e.status !== "GEPLANT").sort((a, b) => b.examEpochDay - a.examEpochDay);
  return '<div class="wide" style="margin-bottom:12px">' + btn("exam", icon("plus") + "Prüfung", "btn-primary") + "</div>"
    + (open.length ? open.map((e) => { const p = examPlan(e, t), u = URGENCY[p.urgency]; return '<div class="card exam" style="--c:' + color(e.subjectId) + '"><div class="row"><button class="hit" data-act="exam:' + e.id + '"><b class="big">' + esc(e.title) + '</b><div class="small">' + esc([subjectName(e.subjectId), weekday(e.examEpochDay) + ", " + formatDate(e.examEpochDay), e.examTime, e.location].filter(Boolean).join(" · ")) + '</div></button><span class="count"><b>' + Math.max(0, p.days) + "</b><small>" + (p.days === 1 ? "Tag" : "Tage") + "</small></span></div>" + (p.days < 0 ? btn("result:" + e.id, "Ergebnis eintragen", "btn-primary btn-block") : '<div class="steps" aria-hidden="true">' + Array.from({ length: Math.min(40, e.totalUnits) }, (_, i) => '<i class="' + (i < e.completedUnits ? "on" : "") + '"></i>').join("") + '</div><div class="row"><span><b>' + e.completedUnits + "</b> von " + count(e.totalUnits, "Thema", "Themen") + '</span><div class="row-wrap">' + btn("unit:" + e.id + ":-1", "−", "btn-sm", 'aria-label="Ein Thema weniger"') + iconBtn("unit:" + e.id + ":1", "plus", "Ein Thema geschafft") + '</div></div><p class="small">' + badge(...u) + " " + (p.units ? (p.unitsPerDay > 1 ? p.unitsPerDay + " Themen am Tag" : "Alle " + count(Math.max(1, Math.floor(p.days / p.units)), "Tag", "Tage") + " ein Thema") + ", etwa " + p.minutes + " Min. täglich" : "Alle Themen geschafft. Wiederhole mit Karten.") + "</p>" + '<div class="row-wrap">' + btn("focusFor:" + e.subjectId, "Fokuszeit", "btn-sm") + btn("checklist:" + e.id, "Checkliste", "btn-sm") + btn("result:" + e.id, "Ergebnis", "btn-sm") + "</div>") + "</div>"; }).join("") : card("", empty("Noch keine Prüfung geplant. Trage Termin und Themen ein, die App teilt den Stoff auf die Tage auf."), "wide"))
    + (old.length ? card("Geschrieben", old.map((e) => '<button class="list-item hit" data-act="exam:' + e.id + '"><div><b>' + esc(e.title) + '</b><div class="small">' + formatDate(e.examEpochDay) + "</div></div>" + badge(e.achievedGrade != null ? showGrade(e.achievedGrade) : e.status === "BESTANDEN" ? "Bestanden" : "Nicht bestanden", e.status === "BESTANDEN" ? "good" : "bad") + "</button>").join("")) : "");
}
function examForm(e, preset = {}) {
  if (!of("subjects").length) return A.subject(null, () => examForm(e, preset));
  const x = e || { examType: "KLAUSUR", subjectId: of("subjects")[0].id, examEpochDay: T() + 21, totalUnits: 10, completedUnits: 0, weightEcts: 5, ...preset };
  form(e ? "Prüfung bearbeiten" : "Neue Prüfung", field("et", "Name", x.title, "text", 'placeholder="z. B. Klausur Statistik"') + select("es", "Fach", subjectList(), x.subjectId) + select("ey", "Art", EXAM_TYPES, x.examType) + grid(field("ed", "Datum", isoFromEpochDay(x.examEpochDay), "date") + field("ez", "Uhrzeit", x.examTime, "time") + field("eu", "Themen oder Kapitel", x.totalUnits, "number") + field("ec", "Davon geschafft", x.completedUnits, "number") + field("ew", "Gewicht oder ECTS", input(x.weightEcts), "number") + field("el", "Raum", x.location)) + field("en", "Notiz", x.notes, "textarea"), () => {
    const d = epochDayFromIso(val("ed")); if (!val("et")) return need("Wie heißt die Prüfung?"); if (d == null) return need("Wähle ein Datum.");
    const units = Math.min(400, Math.max(1, Math.round(num(val("eu"), 10)))), done = Math.min(units, Math.max(0, Math.round(num(val("ec")))));
    const o = { title: val("et"), subjectId: Number(val("es")), examType: val("ey"), examEpochDay: d, examTime: val("ez"), totalUnits: units, completedUnits: done, progressPercent: Math.round(100 * done / units), weightEcts: Math.max(0.5, num(val("ew"), 5)), location: val("el"), notes: val("en") };
    if (e) Object.assign(e, o); else add("exams", o); changed("Prüfung gespeichert.", true);
  }, e ? remove("exams", e.id, "Prüfung") : "");
}
/** Liest eine Note im gewählten System und liefert die Felder der Notenliste. */
function readGrade(text) {
  const n = num(text, NaN), s = system(); if (!Number.isFinite(n)) return null;
  if (s === "POINTS_0_15") return n < 0 || n > 15 ? null : { gradeValue: pointsToGrade(n), points0To15: Math.round(n), percentValue: null };
  if (s === "PERCENT_0_100") return n < 0 || n > 100 ? null : { gradeValue: percentToGrade(n)[0], points0To15: null, percentValue: n };
  return n < 1 || n > 6 ? null : { gradeValue: n, points0To15: null, percentValue: null };
}
const GRADE_LABEL = { DE_1_5: "Note (1 bis 6)", POINTS_0_15: "Punkte (0 bis 15)", PERCENT_0_100: "Prozent (0 bis 100)" };
const rawGrade = (g) => (g ? input(system() === "POINTS_0_15" ? g.points0To15 ?? gradeToPoints(g.gradeValue) : system() === "PERCENT_0_100" ? g.percentValue ?? "" : g.gradeValue) : "");
function grades() {
  const l = of("grades").sort((a, b) => b.gradeEpochDay - a.gradeEpochDay), s = gradeSummary(l, profile().targetGrade);
  return (l.length ? '<div class="card hero-card"><div class="muted">Durchschnitt</div><div class="hero-val">' + fmt(s.avg, 2) + "</div><div>" + (s.gap > 0 ? fmt(s.gap, 2) + " über deinem Ziel von " + fmt(profile().targetGrade, 1) : "Ziel von " + fmt(profile().targetGrade, 1) + " erreicht") + '</div><div class="kpi-grid">' + kpi("Bestes Ergebnis", fmt(s.best, 1)) + kpi("Bestandenes Gewicht", fmt(s.passed) + " von " + fmt(s.total)) + "</div></div>" : "")
    + card("Noten", (l.length ? l.map((g) => '<button class="list-item hit" data-act="grade:' + g.id + '"><div><b>' + esc(g.title) + '</b><div class="small">' + dot(g.subjectId) + esc([subjectName(g.subjectId), formatDate(g.gradeEpochDay), "Gewicht " + fmt(g.weightEcts)].filter(Boolean).join(" · ")) + '</div></div><b class="big">' + (g.points0To15 != null ? g.points0To15 + " P." : g.percentValue != null ? fmt(g.percentValue) + " %" : fmt(g.gradeValue, 1)) + "</b></button>").join("") : empty("Trage deine Noten ein, dann rechnet die App den Schnitt aus.")) + "<p>" + btn("grade", icon("plus") + "Note", "btn-primary") + "</p>");
}
function weekPlan() {
  const l = of("weeklyBlocks"), today = isoWeekday(T());
  return '<div class="wide" style="margin-bottom:12px">' + btn("block", icon("plus") + "Lernzeit", "btn-primary") + "</div>" + '<div class="card wide">' + DAYS.map((d, i) => { const b = l.filter((x) => x.dayOfWeek === i + 1).sort((a, c) => a.startTime.localeCompare(c.startTime)); return '<div class="plan-day' + (today === i + 1 ? " now" : "") + '"><b>' + d.slice(0, 2) + "</b><div>" + (b.length ? b.map((x) => '<button class="slot" data-act="block:' + x.id + '" style="--c:' + color(x.subjectId) + '"><b>' + x.startTime + "</b> " + esc(x.title || subjectName(x.subjectId) || "Lernzeit") + ' <span class="small">' + time(x.durationMinutes) + "</span></button>").join("") : '<button class="slot free" data-act="blockOn:' + (i + 1) + '">frei</button>') + "</div></div>"; }).join("") + '<p class="small">Zusammen ' + time(l.reduce((a, b) => a + b.durationMinutes, 0)) + " pro Woche</p></div>";
}
const cf = (k, label) => '<label class="fld">' + esc(label) + '<input data-calc="' + k + '" inputmode="decimal" value="' + input(calc[k]) + '" /></label>';
function calculators() {
  const need1 = neededGrade(calc.avg, calc.weight, calc.next, calc.target), load = ectsLoad(calc.ects, calc.weeks), p = pagePlan(calc.pages, calc.read, calc.days, calc.buffer, calc.rate), g = percentToGrade(calc.percent);
  return card("Welche Note brauche ich?", grid(cf("avg", "Schnitt bisher") + cf("weight", "Gewicht bisher") + cf("next", "Gewicht der Prüfung") + cf("target", "Wunschschnitt")) + '<div class="result">' + (need1 < 1 ? "Nicht mehr möglich" : need1 >= 5 ? "Schon sicher" : fmt(need1, 2)) + '</div><p class="small">' + (need1 < 1 ? "Selbst mit einer 1,0 bleibt der Schnitt darüber." : need1 >= 5 ? "Der Wunschschnitt hält auch mit einer 5,0." : "oder besser in der nächsten Prüfung") + "</p>")
    + card("Seiten aufteilen", grid(cf("pages", "Seiten") + cf("read", "Schon gelesen") + cf("days", "Tage bis dahin") + cf("buffer", "Tage Puffer") + cf("rate", "Seiten pro Stunde")) + '<div class="result">' + fmt(p.perDay) + " Seiten am Tag</div>" + res("Zeit am Tag", time(p.minutes)) + res("Noch insgesamt", fmt(p.hours) + " Std."))
    + card("Punkte und Prozent", grid(cf("points", "Punkte (0 bis 15)") + cf("percent", "Prozent")) + res(fmt(Math.min(15, Math.max(0, calc.points)), 0) + " Punkte", "Note " + fmt(pointsToGrade(calc.points), 1)) + res(fmt(Math.min(100, Math.max(0, calc.percent))) + " %", "Note " + g[0] + ", " + g[1]) + '<p class="small">Prozent nach dem Schlüssel der IHK. Andere Prüfungen können anders bewerten.</p>')
    + card("Aufwand für ECTS", grid(cf("ects", "ECTS") + cf("weeks", "Wochen")) + res("Insgesamt", fmt(load.total) + " Std.") + res("Pro Woche", fmt(load.perWeek) + " Std.") + '<p class="small">Gerechnet mit 30 Stunden je ECTS-Punkt.</p>');
}

// ---------- Fokus ----------
const PRESET = { klassik: "Klassisch", deepwork: "Lange Blöcke", klausur: "Prüfungslänge", sprint: "Kurz" };
const presets = () => [...focusPresets.filter((p) => PRESET[p.id]).map((p) => ({ ...p, name: PRESET[p.id] })), ...(state.settings.custom ? [{ ...state.settings.custom, id: "custom", name: "Eigene Zeiten" }] : [])];
let pick = "klassik", pickSubject = 0;
const PHASE = { focus: "Fokus", short: "Kurze Pause", long: "Lange Pause" };
function ring(t) { const left = timeLeft(t, Date.now()), part = left / phaseMs(t); return '<div class="ring ' + (t.phase === "focus" ? "" : "rest") + '"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90"/><circle id="arc" class="arc" cx="100" cy="100" r="90" pathLength="100" stroke-dasharray="' + (100 * part).toFixed(2) + ' 100"/></svg><div><b id="clock">' + clock(left) + "</b><span>" + PHASE[t.phase] + "</span></div></div>"; }
function renderFocus() {
  const t = state.timer, today = T(), s = of("focusSessions"), sum = minutesOn(s, today);
  if (t) return '<div class="focus wide"><p class="focus-goal">' + esc(t.note || subjectName(t.subjectId) || "Eine Sache nach der anderen") + "</p>" + ring(t) + '<div class="rounds" aria-label="Runde ' + t.round + " von " + t.rounds + '">' + Array.from({ length: t.rounds }, (_, i) => '<i class="' + (i < t.round - (t.phase === "focus" ? 1 : 0) ? "on" : "") + '"></i>').join("") + '</div><div class="row-wrap" style="justify-content:center">' + (t.endAt ? btn("pause", "Anhalten", "btn-primary") : btn("resume", icon("play") + (t.left < phaseMs(t) ? "Weiter" : PHASE[t.phase] + " starten"), "btn-primary")) + btn("skip", t.phase === "focus" ? "Pause machen" : "Pause überspringen") + btn("stopTimer", "Beenden") + '</div><p class="muted">Heute schon ' + time(sum + focusedMinutes(t, Date.now())) + "</p></div>";
  const p = presets().find((x) => x.id === pick) || presets()[0], last = [...s].sort((a, b) => b.sessionEpochDay - a.sessionEpochDay || b.id - a.id).slice(0, 8);
  return '<div class="focus wide">' + ring(newTimer(p, 0)) + '<div class="chip-row" style="margin-top:14px">' + presets().map((x) => chip("preset:" + x.id, x.name + " " + x.focusMinutes + "/" + x.shortBreakMinutes, x.id === p.id)).join("") + chip("custom", "Anpassen", false) + "</div>" + '<div style="text-align:left">' + select("fs", "Fach", subjectList("Ohne Fach"), pickSubject) + field("fn", "Was nimmst du dir vor? (freiwillig)") + "</div>" + btn("startTimer", icon("play") + "Starten", "btn-primary btn-block") + "</div>"
    + card("Zuletzt", (last.length ? last.map((x) => '<div class="list-item"><div><b>' + time(x.durationMinutes) + '</b><div class="small">' + dot(x.subjectId) + esc([subjectName(x.subjectId), x.goalNote, formatDate(x.sessionEpochDay)].filter(Boolean).join(" · ")) + "</div></div>" + iconBtn("drop:focusSessions:" + x.id, "trash", "Eintrag löschen", "btn-danger") + "</div>").join("") : empty("Deine Fokuszeiten erscheinen hier.")) + "<p>" + btn("manual", icon("plus") + "Lernzeit nachtragen") + "</p>", "wide");
}
async function alarm(t) {
  const LN = Cap.LocalNotifications; if (!LN) return;
  try { await LN.cancel({ notifications: [{ id: 7000 }] }); if (t?.endAt && (await LN.checkPermissions()).display === "granted") await LN.schedule({ notifications: [{ id: 7000, title: t.phase === "focus" ? "Zeit für eine Pause" : "Weiter geht's", body: t.phase === "focus" ? t.focus + " Minuten sind geschafft." : "Die Pause ist vorbei.", schedule: { at: new Date(t.endAt), allowWhileIdle: true } }] }); } catch {}
}
function log(t, minutes) { if (minutes > 0) add("focusSessions", { subjectId: t.subjectId || null, presetName: t.name, durationMinutes: minutes, completedRounds: t.round, sessionEpochDay: T(), goalNote: t.note }); }
function setTimer(t, msg) { state.timer = t; alarm(t); changed(msg); }
setInterval(() => {
  const now = Date.now();
  if (run?.endAt && !run.done) { if (now >= run.endAt) { toast("Die Zeit ist um."); finishRun(); } else { const e = document.getElementById("runtime"); if (e) e.textContent = clock(run.endAt - now); } }
  const t = state.timer; if (!t?.endAt || locked) return;
  if (now >= t.endAt) { if (t.phase === "focus") log(t, t.focus); haptic("HEAVY"); return setTimer(nextPhase(t), t.phase === "focus" ? "Geschafft. Mach eine Pause." : "Die Pause ist vorbei."); }
  const e = document.getElementById("clock"); if (e && tab === 3) { const left = t.endAt - now; e.textContent = clock(left); document.getElementById("arc")?.setAttribute("stroke-dasharray", (100 * left / phaseMs(t)).toFixed(2) + " 100"); }
}, 500);

// ---------- Mehr ----------
function renderMore() { return subTabs("more", ["Auswertung", "Notizen", "Scannen", "Formeln", "Lerntipps", "Fächer", "Daten", "Einstellungen", "Papierkorb"]) + [review_, notes, scan, formulas, tips, subjects, data, settings, trash][sub.more](); }
const bars = (list) => { const top = Math.max(1, ...list.map((x) => x[1])); return '<div class="bars">' + list.map(([l, n]) => "<div><span>" + n + '</span><i class="' + (n ? "on" : "") + '" style="height:' + (6 + 84 * n / top) + 'px"></i><small>' + l + "</small></div>").join("") + "</div>"; };
function review_() {
  const t = T(), x = statistics(of("subjects"), of("flashcards"), of("exams"), of("focusSessions"), of("grades"), state.reviewDays, t), h = heatmap(of("focusSessions"), of("flashcards"), state.reviewDays, t), lead = isoWeekday(h[0].day) - 1;
  return card("Letzte 7 Tage", '<div class="hero-val">' + time(x.week) + '</div><p class="muted">' + (x.trend == null ? "Fokuszeit" : x.trend === 0 ? "Genau wie in der Woche davor" : Math.abs(x.trend) + " % " + (x.trend > 0 ? "mehr" : "weniger") + " als in der Woche davor") + '</p><div class="kpi-grid">' + kpi("Serie", count(streak(days(), t), "Tag", "Tage")) + kpi("Längste Serie", count(x.best, "Tag", "Tage")) + kpi("Wiederholungen", x.reviews) + kpi("Fokus gesamt", time(x.total)) + "</div>")
    + card("Letzte 4 Wochen", '<div class="heat">' + DAYS.map((d) => "<small>" + d.slice(0, 2) + "</small>").join("") + "<span></span>".repeat(lead) + h.map((d) => '<i class="l' + d.level + (d.day === t ? " today" : "") + '" aria-label="' + formatDate(d.day) + ": " + d.minutes + " Minuten, " + d.reviews + ' Wiederholungen">' + new Date(d.day * 86400000).getUTCDate() + "</i>").join("") + '</div><p class="small">Je dunkler, desto mehr gelernt.</p>')
    + card("Wie gut sitzen die Karten?", bars(x.boxes.map((n, i) => ["Box " + (i + 1), n])) + '<p class="small">Box 1 ist neu oder wacklig, Box 5 sitzt.</p>')
    + card("Das kommt in den nächsten Tagen", bars(x.forecast.map((f, i) => [i ? weekday(f.day) : "Heute", f.n])) + '<p class="small">Fällige Karten</p>')
    + (x.slices.length ? card("Zeit je Fach", x.slices.map((s) => '<div class="row"><span>' + dot(s.id) + esc(s.name) + "</span><b>" + time(s.minutes) + "</b></div>" + bar(100 * s.minutes / x.slices[0].minutes, color(s.id))).join("")) : "")
    + (x.hard.length ? card("Hier hakt es", x.hard.slice(0, 5).map((c) => '<button class="list-item hit" data-act="card:' + c.id + '"><div>' + esc(clozePlain(c.front)) + '</div><span class="small">' + count(c.lapses, "Fehler", "Fehler") + "</span></button>").join("") + "<p>" + btn("hard", "Diese Karten üben", "btn-primary") + "</p>") : "")
    + card("Meilensteine (" + x.goals.filter((g) => g.done).length + " von " + x.goals.length + ")", x.goals.map((g) => '<div class="list-item"><div>' + esc(g.title) + "</div>" + badge(g.done ? "Geschafft" : g.now + " von " + g.target, g.done ? "good" : "info") + "</div>").join(""));
}
function notes() {
  const l = of("notes").sort((a, b) => b.isPinned - a.isPinned || b.id - a.id);
  return '<div class="wide" style="margin-bottom:12px">' + btn("note", icon("plus") + "Notiz", "btn-primary") + "</div>" + (l.length ? l.map((n) => '<div class="card sheet" style="--c:' + color(n.subjectId) + '"><button class="hit" data-act="note:' + n.id + '"><b class="big">' + esc(n.title) + '</b><div class="small">' + esc([NOTE_TYPES[n.category], subjectName(n.subjectId), n.isPinned ? "Angeheftet" : ""].filter(Boolean).join(" · ")) + '</div><p class="clip">' + esc(n.content) + "</p></button>" + btn("noteCards:" + n.id, "Karten daraus machen", "btn-sm") + "</div>").join("") : card("", empty("Schreib Zusammenfassungen auf oder scanne eine Seite aus dem Skript."), "wide"));
}
function scan() {
  const o = scanResult;
  return card("Seite einlesen", '<p class="muted">Aus „Begriff: Erklärung“ und aus Fragen mit Antwort werden Karten. Der Text wird nur auf deinem Gerät gelesen.</p>' + btn("scan", icon("camera") + "Mit der Kamera scannen", "btn-primary btn-block") + field("stext", "Oder Text einfügen", scanText, "textarea", 'style="min-height:130px"') + btn("parse", "Auswerten"))
    + (o ? card(o.title, [o.isExam && o.day != null ? '<p>Prüfung am ' + formatDate(o.day) + (o.time ? ", " + o.time + " Uhr" : "") + "</p>" + btn("scanExam", "Als Prüfung übernehmen", "btn-block") : "", o.cards.length ? "<p><b>" + cards(o.cards.length) + "</b> gefunden. Wähle aus, was du behalten möchtest.</p>" + o.cards.map((c, i) => '<label class="switch-row"><span><b>' + esc(c.front) + '</b><br><span class="small">' + esc(c.back) + '</span></span><input type="checkbox" class="pick" data-i="' + i + '" checked /></label>').join("") + select("scs", "Fach", subjectList("Neues Fach: " + (o.subject || "Allgemein")), of("subjects").find((s) => s.name === o.subject)?.id || (o.subject ? 0 : of("subjects")[0]?.id || 0)) + btn("scanCards", "Karten übernehmen", "btn-primary btn-block") : '<p class="muted">Keine Frage-Antwort-Paare gefunden. Du kannst den Text als Notiz speichern.</p>', '<div class="row-wrap" style="margin-top:10px">' + btn("scanNote", "Als Notiz speichern") + btn("scanDrop", "Verwerfen") + "</div>"].join("")) : "");
}
function formulas() {
  const l = entries.filter((e) => formulaDomain === domains[0] || e.domain === formulaDomain);
  return '<div class="chip-row">' + domains.map((d) => chip("domain:" + d, esc(d.replace("-Schemata", "")), d === formulaDomain)).join("") + "</div>" + l.map((e) => '<div class="card"><b>' + esc(e.title) + '</b><div class="formula">' + esc(e.expression) + '</div><p class="small">' + esc(e.explanation) + "</p>" + btn("formula:" + e.id, icon("plus") + "Als Karte", "btn-sm") + "</div>").join("");
}
const tips = () => card("So lernst du leichter", methodGuides.map((m) => lib(m.title, m.subtitle, "<ol>" + m.steps.map((s) => "<li>" + esc(s) + "</li>").join("") + '</ol><p class="muted">' + esc(m.proTip) + "</p>")).join(""), "wide");
function subjects() {
  return card("Deine Fächer", (of("subjects").length ? of("subjects").map((s) => '<div class="list-item"><button class="hit" data-act="subject:' + s.id + '">' + dot(s.id) + "<b>" + esc(s.name) + '</b><div class="small">' + esc([cards(of("flashcards").filter((c) => c.subjectId === s.id).length), s.instructor, s.roomOrPlatform].filter(Boolean).join(" · ")) + "</div></button></div>").join("") : empty("Noch kein Fach.")) + "<p>" + btn("subject", icon("plus") + "Fach", "btn-primary") + "</p>")
    + card("Schnell hinzufügen", '<div class="row-wrap">' + subjectTemplates.filter((s) => !of("subjects").some((x) => x.name === s.name)).map((s) => chip("quickSubject:" + s.shortCode, icon("plus") + esc(s.name), false)).join("") + "</div>");
}
const COLORS = [0xff4f46e5, 0xff0f766e, 0xff047857, 0xff0369a1, 0xffb45309, 0xffbe123c, 0xff7c3aed, 0xffa21caf, 0xff4d7c0f, 0xff475569];
const fileBtn = (id, label, accept) => '<label class="btn">' + label + '<input id="' + id + '" type="file" accept="' + accept + '" hidden /></label>';
const data = () => card("Tabellen", '<p class="muted">Zum Öffnen in Numbers oder Excel.</p><div class="row-wrap">' + btn("csvCards", "Karten") + btn("csvStudy", "Lernzeiten und Noten") + "</div>")
  + card("Offene Sicherung (JSON)", '<p class="muted">Enthält alles in lesbarer Form.</p><div class="row-wrap">' + btn("json", "Exportieren") + fileBtn("jsonimp", "Einlesen", ".json,application/json") + "</div>")
  + card("Verschlüsselte Sicherung", '<p class="muted">Ohne Passwort lässt sich die Datei nicht öffnen. Bewahre es gut auf.</p>' + field("bkpw", "Passwort (mindestens 6 Zeichen)", "", "password", 'autocomplete="off"') + '<div class="row-wrap">' + btn("backup", "Sichern", "btn-primary") + fileBtn("bkimp", "Wiederherstellen", ".llbak,application/octet-stream") + "</div>");
function settings() {
  const s = state.settings, p = profile();
  return card("Lernplan", state.profiles.map((x) => '<div class="list-item"><button class="hit" data-act="useProfile:' + x.id + '"><b>' + esc(x.name) + "</b> " + (x.id === p.id ? badge("Aktiv", "good") : "") + '<div class="small">' + esc(x.periodLabel) + "</div></button>" + iconBtn("profile:" + x.id, "edit", x.name + " bearbeiten") + "</div>").join("") + "<p>" + btn("profile", icon("plus") + "Lernplan") + "</p>")
    + card("Aussehen", '<div class="row-wrap">' + Object.entries(THEMES).map(([k, w]) => chip("theme:" + k, '<i class="dot" style="background:' + w[1] + '"></i>' + w[0], s.theme === k)).join("") + "</div>" + sw("darkMode", "Dunkles Design", s.darkMode) + sw("highContrast", "Hoher Kontrast", s.highContrast) + sw("reducedMotion", "Weniger Bewegung", s.reducedMotion))
    + card("Erinnerungen", sw("remindersEnabled", "An fällige Karten und Prüfungen erinnern", s.remindersEnabled) + (s.remindersEnabled ? select("remhour", "Uhrzeit", Array.from({ length: 17 }, (_, i) => [i + 6, i + 6 + ":00 Uhr"]), s.reminderHour) : ""))
    + card("App-Sperre", s.pinHash ? (biometry ? sw("biometricsEnabled", "Mit " + biometry + " entsperren", s.biometricsEnabled) : "") + btn("lockOff", "Sperre ausschalten") : field("newpin", "Neue PIN (4 bis 8 Ziffern)", "", "password", 'inputmode="numeric" maxlength="8" autocomplete="off"') + btn("lockOn", "Sperre einschalten", "btn-primary"))
    + card("Info und Datenschutz", '<p>Karten, Noten und Notizen liegen nur auf diesem Gerät. Es gibt kein Konto, keine Werbung und kein Tracking.</p><div class="row-wrap"><a class="btn" href="' + WEB + 'privacy.html" target="_blank" rel="noopener">Datenschutzerklärung</a><a class="btn" href="' + WEB + 'support.html" target="_blank" rel="noopener">Hilfe und Kontakt</a></div><p class="small">LernLotse ' + VERSION + "</p>" + btn("reset", "Alle Daten zurücksetzen", "btn-danger btn-block"));
}
function trash() {
  const l = Object.entries(TRASHABLE).flatMap(([k, t]) => state[k].filter((x) => x.isDeleted).map((x) => ({ k, t, x })));
  return card("Papierkorb", l.length ? l.map((d) => '<div class="list-item"><div><b>' + esc(d.x.title || d.x.name || clozePlain(d.x.front)) + '</b><div class="small">' + d.t + '</div></div><div class="row-wrap">' + btn("restore:" + d.k + ":" + d.x.id, "Zurückholen", "btn-sm") + iconBtn("purge:" + d.k + ":" + d.x.id, "trash", "Endgültig löschen", "btn-danger") + "</div></div>").join("") : empty("Der Papierkorb ist leer."), "wide");
}

// ---------- Aktionen ----------
async function importText(read) {
  try {
    const p = readPayload(await read());
    openModal("<h3>Sicherung einlesen?</h3><p>Sie enthält " + cards(p.flashcards.filter((c) => !c.isDeleted).length) + " und " + count(p.exams.filter((e) => !e.isDeleted).length, "Prüfung", "Prüfungen") + '. Alles auf diesem Gerät wird ersetzt.</p><div class="row">' + btn("close", "Abbrechen") + '<button class="btn btn-primary" id="impok">Ersetzen</button></div>');
    document.getElementById("impok").onclick = () => { for (const k of LISTS) state[k] = p[k]; state.reviewDays = p.reviewDays; state.timer = null; cardSubject = 0; Object.assign(state.settings, { profileId: p.profiles[0].id, onboardingDone: true }); closeModal(); changed("Sicherung eingelesen.", true); };
  } catch (e) { toast(/LernLotse/.test(e?.message || "") ? e.message : "Die Datei lässt sich nicht lesen. Stimmt das Passwort?"); }
}
function importForm(text = "") {
  if (!of("subjects").length) return A.subject(null, () => importForm(text));
  form("Karten einlesen", '<p class="muted">Eine Karte je Zeile: Vorderseite, dann Tabulator, Semikolon oder Komma, dann Rückseite. So speichern auch Tabellen und andere Karteikarten-Apps.</p>' + select("is", "Fach", subjectList(), cardSubject || of("subjects")[0].id) + field("it", "Karten", text, "textarea", 'style="min-height:150px" placeholder="apple;Apfel"') + fileBtn("cardfile", "Datei wählen", ".csv,.txt,.tsv,text/plain,text/csv"), () => {
    const l = importCards(document.getElementById("it").value); if (!l.length) return need("Keine Karten erkannt. Prüfe das Trennzeichen.");
    const have = new Set(of("flashcards").map((c) => c.front)), fresh = l.filter((c) => !have.has(c.front) && have.add(c.front)); if (!fresh.length) return need("Diese Karten hast du schon.");
    for (const c of fresh) add("flashcards", { ...c, subjectId: Number(val("is")), nextReviewEpochDay: T() });
    changed(cards(fresh.length) + " eingelesen.", true);
  });
}
async function resetAll() {
  try { const p = await Cap.LocalNotifications?.getPending(); if (p?.notifications?.length) await Cap.LocalNotifications.cancel({ notifications: p.notifications.map((n) => ({ id: n.id })) }); } catch {}
  try { await Native?.setPrivacy?.({ on: false }); } catch {}
  clearState(); location.reload();
}
const go = (t, key, i) => { tab = t; query = ""; if (key) sub[key] = i; render(); };
const takeSubject = (name) => of("subjects").find((s) => s.name === name) || add("subjects", { name, shortCode: name.slice(0, 3).toUpperCase(), colorHex: COLORS[of("subjects").length % COLORS.length] });
const A = {
  close: closeModal, go: (t, k, i) => go(Number(t), k, Number(i)),
  learn: (s) => startRun("learn", s && Number(s) ? learnQueue(of("flashcards").filter((c) => c.subjectId === Number(s)), T(), profile().dailyCardGoal) : queue()),
  practice: () => startRun("practice", shuffled((tab === 1 ? cardList() : of("flashcards")).map((c) => c.id)).slice(0, 30)), hard: () => startRun("practice", statistics(of("subjects"), of("flashcards"), [], [], [], {}, T()).hard.map((c) => c.id)),
  mock: () => { const l = cardList(); if (!l.length) return toast("Hier gibt es gerade keine Karten."); form("Probeprüfung", '<p class="muted">Zufällige Fragen aus der aktuellen Auswahl. Der Lernstand deiner Karten ändert sich dabei nicht.</p>' + grid(field("mn", "Fragen", Math.min(20, l.length), "number") + field("mm", "Minuten", Math.max(5, Math.min(20, l.length)), "number")), () => { const n = Math.min(l.length, Math.max(1, Math.round(num(val("mn"), 10)))), m = Math.min(300, Math.max(1, Math.round(num(val("mm"), 15)))); setTimeout(() => startRun("exam", shuffled(l.map((c) => c.id)).slice(0, n), m)); }); const b = document.getElementById("fsave"); if (b) b.textContent = "Starten"; },
  flip: () => { if (run && !run.flipped) { run.flipped = true; haptic(); render(); } }, hint: () => { run.hint = true; render(); },
  rate: (k) => { const id = run.ids[run.at], first = step(k !== "NOCHMAL"), c = byId("flashcards", id), t = T(); if (first) { state.flashcards[state.flashcards.indexOf(c)] = review(c, k, t); state.reviewDays[t] = (state.reviewDays[t] || 0) + 1; saveState(state); } if (k === "NOCHMAL") { run.again[id] = 1; run.ids.push(id); } haptic(); advance(); },
  know: (ok) => { step(ok === "1"); if (run.mode === "practice") { const t = T(); state.reviewDays[t] = (state.reviewDays[t] || 0) + 1; saveState(state); } haptic(); advance(); },
  backRun: () => { const b = run.back; state = JSON.parse(b.state); run = JSON.parse(b.run); saveState(state); render(); },
  endRun: () => { if (!run.done && run.at) return finishRun(); run = null; render(); remind(); }, repeatMiss: () => startRun("practice", run.miss),
  card: (id) => cardForm(id ? byId("flashcards", id) : null), cardSubject: (id) => { cardSubject = Number(id); cardLimit = 40; render(); }, cardFilter: (f) => { cardFilter = f; cardLimit = 40; render(); }, moreCards: () => { cardLimit += 80; document.getElementById("minis").innerHTML = cardRows(); },
  import: () => importForm(), decks: () => openModal("<h3>Fertige Sätze</h3>" + starterDecks.map((d) => '<div class="list-item"><div><b>' + esc(d.title) + '</b><div class="small">' + cards(d.cards.length) + "</div></div>" + btn("deck:" + d.id, "Hinzufügen", "btn-sm") + "</div>").join("") + "<p>" + btn("close", "Schließen", "btn-block") + "</p>"),
  deck: (id) => { const n = addDeck(state, starterDecks.find((d) => d.id === id), profile().id); closeModal(); if (n) changed(cards(n) + " hinzugefügt.", true); else toast("Diesen Satz hast du schon."); },
  exam: (id) => examForm(id ? byId("exams", id) : null), unit: (id, d) => { const e = byId("exams", id), n = Math.min(e.totalUnits, Math.max(0, e.completedUnits + Number(d))); if (n === e.completedUnits) return; e.completedUnits = n; e.progressPercent = Math.round(100 * n / e.totalUnits); changed(Number(d) > 0 ? "Thema geschafft." : null, true); },
  result: (id) => { const e = byId("exams", id); form("Ergebnis: " + e.title, field("rg", GRADE_LABEL[system()], "", "number") + '<p class="small">Leer lassen, wenn es nur bestanden oder nicht bestanden gibt.</p>' + select("rp", "Bestanden?", { 1: "Ja", 0: "Nein" }, 1), () => { const g = val("rg") ? readGrade(val("rg")) : null; if (val("rg") && !g) return need("Diese Note gibt es nicht."); const ok = g ? g.gradeValue <= 4 : val("rp") === "1"; Object.assign(e, { status: ok ? "BESTANDEN" : "NICHT_BESTANDEN", achievedGrade: g?.gradeValue ?? null }); if (g) add("grades", { ...g, subjectId: e.subjectId, title: e.title, weightEcts: e.weightEcts, gradeEpochDay: e.examEpochDay, isPassed: ok }); changed(ok ? "Glückwunsch! Ergebnis gespeichert." : "Ergebnis gespeichert.", true); }); },
  checklist: (id) => { const e = byId("exams", id); openModal("<h3>Checkliste</h3>" + '<p class="muted">Die Punkte landen als Aufgaben bei „Heute“.</p>' + examChecklists.map((c) => lib(c.title, "", "<ul>" + c.items.map((i) => "<li>" + esc(i) + "</li>").join("") + "</ul>" + btn("addList:" + e.id + ":" + c.id, "Als Aufgaben übernehmen", "btn-sm"))).join("") + "<p>" + btn("close", "Schließen", "btn-block") + "</p>"); },
  addList: (id, c) => { const e = byId("exams", id), have = new Set(of("tasks").filter((t) => t.examId === e.id).map((t) => t.title)), l = examChecklists.find((x) => x.id === c).items.filter((i) => !have.has(i)); for (const i of l) add("tasks", { title: i, examId: e.id, subjectId: e.subjectId, dueEpochDay: Math.max(T(), e.examEpochDay - 2) }); closeModal(); if (l.length) changed(count(l.length, "Aufgabe", "Aufgaben") + " angelegt.", true); else toast("Diese Aufgaben hast du schon."); },
  grade: (id) => { if (!of("subjects").length) return A.subject(null, () => A.grade()); const g = id ? byId("grades", id) : null, x = g || { weightEcts: 5, gradeEpochDay: T(), subjectId: of("subjects")[0].id }; form(g ? "Note bearbeiten" : "Neue Note", field("gt", "Wofür?", x.title, "text", 'placeholder="z. B. Klausur Statistik"') + select("gs", "Fach", subjectList(), x.subjectId) + grid(field("gv", GRADE_LABEL[system()], rawGrade(g), "number") + field("gw", "Gewicht oder ECTS", input(x.weightEcts), "number")) + field("gd", "Datum", isoFromEpochDay(x.gradeEpochDay), "date"), () => { const r = readGrade(val("gv")); if (!r) return need("Trage eine gültige Note ein."); const o = { ...r, title: val("gt") || subjectName(Number(val("gs"))), subjectId: Number(val("gs")), weightEcts: Math.max(0.5, num(val("gw"), 5)), gradeEpochDay: epochDayFromIso(val("gd")) ?? T(), isPassed: r.gradeValue <= 4 }; if (g) Object.assign(g, o); else add("grades", o); changed("Note gespeichert.", true); }, g ? remove("grades", g.id, "Note") : ""); },
  task: (id) => { const t = byId("tasks", id); t.isCompleted = !t.isCompleted; t.completedEpochDay = t.isCompleted ? T() : null; changed(t.isCompleted ? "Erledigt." : null, true); },
  editTask: (id) => { const t = id ? byId("tasks", id) : null, x = t || { priority: "MITTEL", dueEpochDay: T() }; form(t ? "Aufgabe bearbeiten" : "Neue Aufgabe", field("at", "Was ist zu tun?", x.title) + select("as", "Fach", subjectList("Ohne Fach"), x.subjectId || 0) + grid(field("ad", "Bis", x.dueEpochDay != null ? isoFromEpochDay(x.dueEpochDay) : "", "date") + select("ap", "Wichtigkeit", { HOCH: "Hoch", MITTEL: "Normal", NIEDRIG: "Niedrig" }, x.priority)), () => { if (!val("at")) return need("Was ist zu tun?"); const o = { title: val("at"), subjectId: Number(val("as")) || null, dueEpochDay: epochDayFromIso(val("ad")), priority: val("ap") }; if (t) Object.assign(t, o); else add("tasks", o); changed("Aufgabe gespeichert.", true); }, t ? remove("tasks", t.id, "Aufgabe") : ""); },
  block: (id, day) => { const b = id ? byId("weeklyBlocks", id) : null, x = b || { dayOfWeek: day || isoWeekday(T()), startTime: "16:00", durationMinutes: 45 }; form(b ? "Lernzeit bearbeiten" : "Neue Lernzeit", field("bt", "Was?", x.title, "text", 'placeholder="z. B. Übungsaufgaben"') + select("bs", "Fach", subjectList("Ohne Fach"), x.subjectId || 0) + select("bd", "Tag", DAYS.map((d, i) => [i + 1, d]), x.dayOfWeek) + grid(field("bz", "Beginn", x.startTime, "time") + field("bm", "Minuten", x.durationMinutes, "number")), () => { const o = { title: val("bt"), subjectId: Number(val("bs")) || null, dayOfWeek: Number(val("bd")), startTime: val("bz") || "16:00", durationMinutes: Math.min(600, Math.max(5, Math.round(num(val("bm"), 45)))) }; if (b) Object.assign(b, o); else add("weeklyBlocks", o); changed("Lernzeit gespeichert.", true); }, b ? btn("drop:weeklyBlocks:" + b.id, icon("trash"), "btn-danger", 'aria-label="Lernzeit löschen"') : ""); }, blockOn: (d) => A.block(null, Number(d)),
  blockStart: (id) => { const b = byId("weeklyBlocks", id); if (state.timer) return go(3); tab = 3; setTimer(runTimer(newTimer({ name: "Wochenplan", focusMinutes: b.durationMinutes, shortBreakMinutes: 5, longBreakMinutes: 15, roundsBeforeLongBreak: 1 }, b.subjectId, b.title), Date.now())); },
  focusFor: (id) => { pickSubject = Number(id); go(3); }, preset: (id) => { pickSubject = Number(val("fs")); pick = id; render(); },
  custom: () => { const c = state.settings.custom || { focusMinutes: 40, shortBreakMinutes: 8, longBreakMinutes: 20, roundsBeforeLongBreak: 3 }; form("Eigene Zeiten", grid(field("tf", "Fokus (Min.)", c.focusMinutes, "number") + field("tp", "Pause (Min.)", c.shortBreakMinutes, "number") + field("tl", "Lange Pause (Min.)", c.longBreakMinutes, "number") + field("tr", "Runden", c.roundsBeforeLongBreak, "number")), () => { const n = (i, a, b, d) => Math.min(b, Math.max(a, Math.round(num(val(i), d)))); state.settings.custom = { focusMinutes: n("tf", 1, 240, 40), shortBreakMinutes: n("tp", 1, 60, 8), longBreakMinutes: n("tl", 1, 120, 20), roundsBeforeLongBreak: n("tr", 1, 12, 3) }; pick = "custom"; changed(); }); },
  startTimer: async () => { pickSubject = Number(val("fs")); const t = newTimer(presets().find((x) => x.id === pick) || presets()[0], pickSubject || null, val("fn")); haptic(); try { const LN = Cap.LocalNotifications; if (LN && (await LN.checkPermissions()).display === "prompt") await LN.requestPermissions(); } catch {} setTimer(runTimer(t, Date.now())); },
  pause: () => setTimer(pauseTimer(state.timer, Date.now())), resume: () => setTimer(runTimer(state.timer, Date.now())),
  skip: () => { const t = state.timer, m = focusedMinutes(t, Date.now()); log(t, m); setTimer(runTimer(nextPhase(t), Date.now()), m ? time(m) + " gespeichert." : null); },
  stopTimer: () => { const t = state.timer, m = focusedMinutes(t, Date.now()); log(t, m); setTimer(null, m ? time(m) + " gespeichert." : "Beendet."); },
  manual: () => form("Lernzeit nachtragen", select("ms", "Fach", subjectList("Ohne Fach"), 0) + grid(field("mi", "Minuten", 30, "number") + field("md", "Datum", isoFromEpochDay(T()), "date")) + field("mt", "Notiz"), () => { const m = Math.round(num(val("mi"))), d = epochDayFromIso(val("md")); if (!(m > 0 && m <= 1440)) return need("Trage die Minuten ein."); if (d == null || d > T()) return need("Wähle einen Tag bis heute."); add("focusSessions", { subjectId: Number(val("ms")) || null, durationMinutes: m, sessionEpochDay: d, goalNote: val("mt"), presetName: "Nachgetragen" }); changed("Lernzeit gespeichert.", true); }),
  note: (id) => { const n = id ? byId("notes", id) : null, x = n || { category: "LERNZETTEL" }; form(n ? "Notiz bearbeiten" : "Neue Notiz", field("nt", "Überschrift", x.title) + grid(select("ns", "Fach", subjectList("Ohne Fach"), x.subjectId || 0) + select("ny", "Art", NOTE_TYPES, x.category)) + field("nc", "Text", x.content, "textarea", 'style="min-height:200px"') + '<label class="switch-row"><span>Oben anheften</span><input type="checkbox" id="np"' + (x.isPinned ? " checked" : "") + " /></label>", () => { if (!val("nt") && !val("nc")) return need("Schreib ein paar Worte."); const o = { title: val("nt") || val("nc").split("\n")[0].slice(0, 50), subjectId: Number(val("ns")) || null, category: val("ny"), content: val("nc"), isPinned: document.getElementById("np").checked }; if (n) Object.assign(n, o); else add("notes", o); changed("Notiz gespeichert.", true); }, n ? remove("notes", n.id, "Notiz") : ""); },
  noteCards: (id) => { const n = byId("notes", id); scanText = n.content; scanResult = { ...readStudyText(n.content), title: n.title, subject: subjectName(n.subjectId) || null }; if (!scanResult.cards.length) { scanResult = null; scanText = ""; return toast("Schreib „Begriff: Erklärung“ in eine Zeile, dann wird daraus eine Karte."); } go(4, "more", 2); },
  scan: async () => { try { const shot = await Native?.scanDocument?.(); if (!shot) return toast("Der Scanner ist hier nicht verfügbar. Füge den Text ein."); if (!shot.pages?.length) return; const texts = []; for (const p of shot.pages) texts.push((await Native.recognize({ data: p }))?.text || ""); scanText = texts.join("\n").trim(); scanResult = scanText ? readStudyText(scanText) : null; render(); if (!scanText) toast("Kein Text erkannt. Versuche es mit mehr Licht."); } catch (e) { if (/cancel/i.test(String(e?.message))) return; toast("Der Scan hat nicht geklappt. Erlaube die Kamera in den iOS-Einstellungen oder füge den Text ein."); } },
  parse: () => { scanText = val("stext"); if (!scanText) return toast("Füge zuerst Text ein."); scanResult = readStudyText(scanText); render(); }, scanDrop: () => { scanText = ""; scanResult = null; render(); },
  scanCards: () => { const l = [...document.querySelectorAll(".pick:checked")].map((c) => scanResult.cards[c.dataset.i]); if (!l.length) return toast("Wähle mindestens eine Karte."); const s = Number(val("scs")) || takeSubject(scanResult.subject || "Allgemein").id; for (const c of l) add("flashcards", { ...c, subjectId: s, nextReviewEpochDay: T() }); scanText = ""; scanResult = null; tab = 1; cardSubject = s; changed(cards(l.length) + " angelegt.", true); },
  scanNote: () => { add("notes", { title: scanResult.title, content: scanText, ocrRawText: scanText, category: "SKRIPT", subjectId: of("subjects").find((s) => s.name === scanResult.subject)?.id || null }); scanText = ""; scanResult = null; sub.more = 1; changed("Notiz gespeichert.", true); },
  scanExam: () => { const o = scanResult, s = takeSubject(o.subject || of("subjects")[0]?.name || "Allgemein"); examForm(null, { title: o.title, subjectId: s.id, examEpochDay: o.day, examTime: o.time, location: o.room, weightEcts: o.ects || 5 }); },
  domain: (d) => { formulaDomain = d; render(); }, formula: (id) => { const e = entries.find((x) => x.id === id); if (of("flashcards").some((c) => c.front === e.title)) return toast("Diese Karte hast du schon."); add("flashcards", { subjectId: takeSubject(e.domain.replace("-Schemata", "")).id, front: e.title, back: e.expression + "\n" + e.explanation, cardType: "FORMEL", nextReviewEpochDay: T() }); changed("Karte angelegt.", true); },
  subject: (id, then) => { const s = id ? byId("subjects", id) : null, x = s || { colorHex: COLORS[of("subjects").length % COLORS.length], ectsOrWeight: 5 }; let c = x.colorHex; form(s ? "Fach bearbeiten" : then ? "Zuerst ein Fach" : "Neues Fach", field("sn", "Name", x.name, "text", 'placeholder="z. B. Biologie"') + '<div class="fld">Farbe<div class="swatches">' + COLORS.map((h) => '<button class="swatch' + (h === c ? " on" : "") + '" data-color="' + h + '" style="background:#' + (h & 0xffffff).toString(16).padStart(6, "0") + '" aria-label="Farbe"></button>').join("") + "</div></div>" + grid(field("si", "Lehrkraft", x.instructor) + field("sr", "Raum", x.roomOrPlatform)) + field("se", "Gewicht oder ECTS", input(x.ectsOrWeight), "number"), () => { const n = val("sn"); if (!n) return need("Wie heißt das Fach?"); if (of("subjects").some((y) => y !== s && y.name.toLowerCase() === n.toLowerCase())) return need("Dieses Fach gibt es schon."); const o = { name: n, shortCode: n.slice(0, 3).toUpperCase(), colorHex: c, instructor: val("si"), roomOrPlatform: val("sr"), ectsOrWeight: Math.max(0.5, num(val("se"), 5)) }; if (s) Object.assign(s, o); else add("subjects", o); changed("Fach gespeichert.", !then); if (then) setTimeout(then); }, s ? remove("subjects", s.id, "Fach") : ""); for (const b of document.querySelectorAll(".swatch")) b.onclick = () => { c = Number(b.dataset.color); document.querySelectorAll(".swatch").forEach((y) => y.classList.toggle("on", y === b)); }; },
  quickSubject: (code) => { const s = subjectTemplates.find((x) => x.shortCode === code); add("subjects", s); changed(s.name + " hinzugefügt.", true); },
  useProfile: (id) => { state.settings.profileId = Number(id); cardSubject = 0; tab = 0; changed(); },
  profile: (id) => { const p = id ? byId("profiles", id) : null, x = p || { gradingSystem: "DE_1_5", targetGrade: 2, dailyFocusGoalMinutes: 60, dailyCardGoal: 20 }; form(p ? "Lernplan bearbeiten" : "Neuer Lernplan", field("pn", "Name", x.name, "text", 'placeholder="z. B. Studium"') + field("pp", "Zeitraum (freiwillig)", x.periodLabel) + select("pg", "Notensystem", { DE_1_5: "Noten 1 bis 6", POINTS_0_15: "Punkte 0 bis 15", PERCENT_0_100: "Prozent" }, x.gradingSystem) + grid(field("pt", "Wunschschnitt", input(x.targetGrade), "number") + field("pf", "Fokus am Tag (Min.)", x.dailyFocusGoalMinutes, "number") + field("pc", "Karten am Tag", x.dailyCardGoal, "number")), () => { if (!val("pn")) return need("Gib dem Lernplan einen Namen."); const o = { name: val("pn"), periodLabel: val("pp"), gradingSystem: val("pg"), targetGrade: Math.min(6, Math.max(1, num(val("pt"), 2))), dailyFocusGoalMinutes: Math.min(960, Math.max(5, Math.round(num(val("pf"), 60)))), dailyCardGoal: Math.min(500, Math.max(1, Math.round(num(val("pc"), 20)))) }; if (p) Object.assign(p, o); else state.settings.profileId = make(state, "profiles", o).id; changed("Lernplan gespeichert.", true); }, p && state.profiles.length > 1 ? btn("dropProfile:" + p.id, icon("trash"), "btn-danger", 'aria-label="Lernplan löschen"') : ""); },
  dropProfile: (id) => { const p = byId("profiles", id); openModal("<h3>„" + esc(p.name) + "“ löschen?</h3><p>Fächer, Karten, Prüfungen und Noten dieses Lernplans werden mitgelöscht.</p>" + '<div class="row">' + btn("close", "Abbrechen") + btn("dropProfileNow:" + p.id, "Löschen", "btn-danger") + "</div>"); }, dropProfileNow: (id) => { id = Number(id); for (const k of LISTS) state[k] = state[k].filter((x) => (k === "profiles" ? x.id : x.profileId) !== id); state.settings.profileId = state.profiles[0].id; closeModal(); changed("Lernplan gelöscht.", true); },
  del: (k, id) => { byId(k, id).isDeleted = true; if (k === "subjects" && cardSubject === Number(id)) cardSubject = 0; closeModal(); changed("Gelöscht. Liegt im Papierkorb.", true); }, drop: (k, id) => { state[k] = state[k].filter((x) => x.id !== Number(id)); closeModal(); changed("Gelöscht.", true); },
  restore: (k, id) => { byId(k, id).isDeleted = false; changed("Zurückgeholt.", true); }, purge: (k, id) => { state[k] = state[k].filter((x) => x.id !== Number(id)); changed("Endgültig gelöscht.", true); },
  csvCards: () => shareFile("LernLotse-Karten.csv", "\uFEFF" + cardsCsv(of("flashcards"), subjectName), "LernLotse-Karten"), csvStudy: () => shareFile("LernLotse-Lernzeiten.csv", "\uFEFF" + studyCsv({ focusSessions: of("focusSessions"), grades: of("grades") }, subjectName, formatDate), "LernLotse-Lernzeiten"), json: () => shareFile("LernLotse-Daten.json", JSON.stringify(payload(state), null, 2), "LernLotse-Daten"),
  backup: async () => { const pw = val("bkpw"); if (pw.length < 6) return toast("Das Passwort braucht mindestens 6 Zeichen."); let b; try { b = await encrypt(payload(state), pw); } catch { return toast("Die Sicherung hat nicht geklappt."); } await shareFile("LernLotse.llbak", b, "LernLotse-Sicherung"); },
  start: (type) => { const p = profileTemplates.find((x) => x.profileType === type), s = emptyState(); s.settings = { ...state.settings, onboardingDone: true }; const x = make(s, "profiles", { name: { STUDIUM: "Mein Studium", SCHULE: "Schule", AUSBILDUNG: "Ausbildung", ZERTIFIKAT: "Zertifikat", SPRACHE: "Sprachkurs" }[type] || "Mein Lernplan", profileType: type, gradingSystem: p.gradingSystem, dailyFocusGoalMinutes: p.dailyFocusGoal, dailyCardGoal: p.dailyCardGoal }); s.settings.profileId = x.id; state = s; tab = 0; haptic(); changed(); },
  example: () => { state = exampleState(state.settings); tab = 0; changed("Beispiel angelegt. Unter „Einstellungen“ kannst du alles zurücksetzen."); },
  theme: (k) => { state.settings.theme = k; changed(); },
  lockOn: () => { const pin = val("newpin"); if (!/^\d{4,8}$/.test(pin)) return toast("Die PIN braucht 4 bis 8 Ziffern."); state.settings.pinHash = hashPin(pin); try { Native?.setPrivacy?.({ on: true }); } catch {} changed("App-Sperre ist an."); },
  lockOff: () => { Object.assign(state.settings, { pinHash: null, biometricsEnabled: false }); try { Native?.setPrivacy?.({ on: false }); } catch {} changed("App-Sperre ist aus."); },
  reset: () => openModal('<h3>Alle Daten zurücksetzen?</h3><p>Alle Karten, Prüfungen, Noten, Notizen und Einstellungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen. Sichere deine Daten vorher unter „Daten“.</p><div class="row">' + btn("close", "Abbrechen") + btn("resetNow", "Alles löschen", "btn-danger") + "</div>"), resetNow: resetAll,
};
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab],[data-sub],[data-act]");
  if (!t) return;
  if (t.dataset.tab) { tab = Number(t.dataset.tab); query = ""; haptic(); return render(); }
  if (t.dataset.sub) { const [k, i] = t.dataset.sub.split(":"); sub[k] = Number(i); return render(); }
  const [n, ...a] = t.dataset.act.split(":"); A[n]?.(...a);
});
document.addEventListener("change", async (e) => {
  const t = e.target, d = t.dataset;
  if (d.calc) { calc[d.calc] = num(t.value, calcDef[d.calc]); render(); }
  else if (d.set) { state.settings[d.set] = t.checked; if (d.set === "remindersEnabled" && t.checked) { saveState(state); if (!(await remind(true))) { state.settings.remindersEnabled = false; toast("Erlaube Mitteilungen in den iOS-Einstellungen."); } } changed(); }
  else if (t.id === "remhour") { state.settings.reminderHour = Number(t.value); changed(); }
  else if (t.id === "cardfile" && t.files[0]) { const f = t.files[0]; t.value = ""; document.getElementById("it").value = await f.text(); }
  else if (t.id === "jsonimp" && t.files[0]) { const f = t.files[0]; t.value = ""; importText(async () => JSON.parse(await f.text())); }
  else if (t.id === "bkimp" && t.files[0]) { const f = t.files[0], pw = val("bkpw"); t.value = ""; if (!pw) return toast("Gib zuerst das Passwort der Sicherung ein."); importText(async () => decrypt(new Uint8Array(await f.arrayBuffer()), pw)); }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "csearch") { cardQuery = t.value; cardLimit = 40; document.getElementById("minis").innerHTML = cardRows(); }
  if (t.id !== "tsearch") return;
  query = t.value;
  if (e.isComposing) return;
  const at = t.selectionStart; render(); const n = document.getElementById("tsearch"); n.focus(); n.setSelectionRange(at, at);
});

// ---------- Rahmen ----------
function renderOnboarding(app) {
  app.innerHTML = '<div class="onboarding"><div class="intro"><div class="intro-cards" aria-hidden="true"><i></i><i></i><i>?</i></div><h1>Was lernst du gerade?</h1><p class="muted">Karten wiederholen, Prüfungen planen, in Ruhe lernen. Ohne Konto, ohne Werbung, auch ohne Internet.</p></div>' + profileTemplates.map((p) => '<button class="card pick-plan" data-act="start:' + p.profileType + '"><b class="big">' + esc({ STUDIUM: "Studium", SCHULE: "Schule", AUSBILDUNG: "Ausbildung", ZERTIFIKAT: "Zertifikat", SPRACHE: "Sprachkurs", EIGENES: "Etwas anderes" }[p.profileType] || p.title) + '</b><span class="small">' + esc({ STUDIUM: "Noten 1 bis 5, ECTS", SCHULE: "Punkte 0 bis 15", AUSBILDUNG: "Prozent wie bei der IHK", ZERTIFIKAT: "Prozent, ein Prüfungstermin", SPRACHE: "Vokabeln und Grammatik", EIGENES: "Du stellst alles selbst ein" }[p.profileType] || "Noten und Karten") + "</span></button>").filter((_, i) => profileTemplates.findIndex((q) => q.profileType === profileTemplates[i].profileType) === i).join("") + '<p class="muted" style="text-align:center">Erst einmal umsehen?</p>' + btn("example", "Mit Beispieldaten öffnen", "btn-block") + "</div>";
}
function renderLock(app) {
  app.innerHTML = '<div class="lock-screen">' + icon("lock") + '<h2>LernLotse ist gesperrt</h2><input id="pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" aria-label="PIN" style="max-width:220px;text-align:center;font-size:22px;letter-spacing:6px" /><p class="danger" id="pinerr"></p><div class="row-wrap" style="justify-content:center"><button class="btn btn-primary" id="unlock">Entsperren</button>' + (biometry && state.settings.biometricsEnabled ? '<button class="btn" id="bio">' + esc(biometry) + "</button>" : "") + "</div></div>";
  const open = () => { if (verifyPin(val("pin"), state.settings.pinHash)) { locked = false; render(); } else document.getElementById("pinerr").textContent = "Die PIN stimmt nicht."; };
  document.getElementById("unlock").onclick = open; document.getElementById("pin").onkeydown = (e) => { if (e.key === "Enter") open(); };
  const b = document.getElementById("bio"); if (b) b.onclick = biometric;
}
async function biometric() { try { if ((await Native?.authenticate?.({ reason: "LernLotse entsperren" }))?.ok) { locked = false; render(); } } catch {} }

const TABS = [["home", "Heute"], ["cards", "Karten"], ["calendar", "Prüfungen"], ["clock", "Fokus"], ["more", "Mehr"]];
const view = { at: "", top: 0 };
function render() {
  const app = document.getElementById("app"); view.top = document.getElementById("content")?.scrollTop ?? 0; applyTheme();
  if (locked) { closeModal(); return renderLock(app); }
  if (!state.settings.onboardingDone || !profile()) return renderOnboarding(app);
  if (run) return renderRun(app);
  const p = profile();
  app.innerHTML = '<header class="topbar"><div><h1>' + (tab ? TABS[tab][1] : "Heute") + '</h1><div class="topbar-sub">' + esc(tab ? p.name : weekday(T(), "long") + ", " + formatDate(T())) + '</div></div></header><main class="content scroll" id="content">' + [renderToday, renderCards, renderExams, renderFocus, renderMore][tab]() + '</main><nav class="tabbar" aria-label="Bereiche">' + TABS.map((x, i) => '<button class="tab' + (i === tab ? " active" : "") + '" data-tab="' + i + '"' + (i === tab ? ' aria-current="page"' : "") + ">" + icon(x[0]) + x[1] + (i === 3 && state.timer?.endAt ? '<i class="live"></i>' : "") + "</button>").join("") + "</nav>";
  const c = document.getElementById("content"), at = tab + ":" + Object.values(sub).join() + p.id; if (at === view.at) c.scrollTop = view.top; view.at = at; revealActive(c);
}
render(); remind();
(async () => { try { biometry = (await Native?.features?.())?.biometry || ""; } catch {} try { await Native?.setPrivacy?.({ on: Boolean(state.settings.pinHash) }); } catch {} if (biometry && !run && !document.querySelector(".modal-sheet")) render(); if (locked && biometry && state.settings.biometricsEnabled) biometric(); })();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { if (state.settings.pinHash) { locked = true; render(); } } else if (!document.querySelector(".modal-sheet") && !locked && !run && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) render(); });
// Zugriff für die automatischen Aufnahmen (ci/demo.js); im Store-Build ist __demo nie gesetzt.
if (window.__demo) window.__gp = { add, addDeck: (id) => addDeck(state, starterDecks.find((d) => d.id === id), profile().id), exampleState, payload, readPayload, encrypt, decrypt, A, get state() { return state; }, set state(v) { state = v; run = null; saveState(state); render(); }, get run() { return run; }, go(t, k, i) { tab = t; run = null; if (k) sub[k] = i; render(); }, set(o) { if ("cardFilter" in o) cardFilter = o.cardFilter; if ("cardSubject" in o) cardSubject = o.cardSubject; if ("query" in o) query = o.query; if ("scanText" in o) { scanText = o.scanText; scanResult = o.scanText ? readStudyText(o.scanText) : null; } render(); } };
