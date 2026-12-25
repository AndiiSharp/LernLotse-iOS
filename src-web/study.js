// LernLotse: Lernrunde, Fokus-Uhr, Texterkennung, Import, Suche und Sicherung.
import { clozePlain, hasCloze, isDue } from "./domain.js";

export const LISTS = ["profiles", "subjects", "flashcards", "exams", "tasks", "focusSessions", "grades", "notes", "weeklyBlocks"];
export const TRASHABLE = { flashcards: "Karte", exams: "Prüfung", tasks: "Aufgabe", grades: "Note", notes: "Notiz", subjects: "Fach" };
const DEFAULTS = {
  profiles: { name: "Mein Lernplan", profileType: "STUDIUM", periodLabel: "", gradingSystem: "DE_1_5", targetGrade: 2, dailyFocusGoalMinutes: 60, dailyCardGoal: 20, weeklyFocusGoalMinutes: 300 },
  subjects: { profileId: 1, name: "", shortCode: "", colorHex: 0xff4f46e5, ectsOrWeight: 5, targetGrade: 2, instructor: "", roomOrPlatform: "", weeklyHours: 4, notes: "", isDeleted: false },
  flashcards: { profileId: 1, subjectId: 0, front: "", back: "", hint: "", cardType: "BASIS", tags: "", repetitions: 0, intervalDays: 0, easeFactor: 2.5, boxLevel: 1, nextReviewEpochDay: 0, lastReviewEpochDay: null, totalReviews: 0, lapses: 0, isStarred: false, isDeleted: false },
  exams: { profileId: 1, subjectId: 0, title: "", examType: "KLAUSUR", examEpochDay: 0, examTime: "", location: "", weightEcts: 5, targetGrade: 2, progressPercent: 0, totalUnits: 10, completedUnits: 0, status: "GEPLANT", achievedGrade: null, notes: "", isDeleted: false },
  tasks: { profileId: 1, subjectId: null, examId: null, title: "", priority: "MITTEL", dueEpochDay: null, estimatedMinutes: 30, isCompleted: false, completedEpochDay: null, notes: "", isDeleted: false },
  focusSessions: { profileId: 1, subjectId: null, examId: null, presetName: "", durationMinutes: 0, completedRounds: 1, sessionEpochDay: 0, focusRating: 4, goalNote: "" },
  grades: { profileId: 1, subjectId: 0, title: "", gradeValue: 1, points0To15: null, percentValue: null, weightEcts: 5, gradeEpochDay: 0, isPassed: true, notes: "", isDeleted: false },
  notes: { profileId: 1, subjectId: null, title: "", category: "LERNZETTEL", content: "", ocrRawText: "", photoPath: null, tags: "", extractedCardCount: 0, isPinned: false, isDeleted: false },
  weeklyBlocks: { profileId: 1, subjectId: null, dayOfWeek: 1, startTime: "16:00", durationMinutes: 45, title: "", isActive: true },
};
/** Legt einen vollständigen Eintrag an, damit die Android-App jede Sicherung lesen kann. */
export function make(state, list, values) { const id = state[list].reduce((a, x) => Math.max(a, x.id), 0) + 1, x = { ...DEFAULTS[list], id, createdAt: Date.now(), ...values }; state[list].push(x); return x; }

// ---------- Lernrunde ----------
/** Fällige Karten, wacklige zuerst; neue Karten kommen am Schluss und nur bis zum Tagesziel. */
export function learnQueue(cards, today, newLimit = 20) {
  const due = cards.filter((c) => isDue(c, today)), old = due.filter((c) => c.totalReviews > 0).sort((a, b) => a.boxLevel - b.boxLevel || a.nextReviewEpochDay - b.nextReviewEpochDay);
  return [...old, ...due.filter((c) => !c.totalReviews).slice(0, Math.max(0, newLimit))].map((c) => c.id);
}
export function shuffled(list, rnd = Math.random) { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

// ---------- Fokus-Uhr ----------
export const newTimer = (p, subjectId, note = "") => ({ name: p.name, focus: p.focusMinutes, short: p.shortBreakMinutes, long: p.longBreakMinutes, rounds: p.roundsBeforeLongBreak, subjectId, note, phase: "focus", round: 1, endAt: null, left: p.focusMinutes * 60000 });
export const phaseMs = (t) => (t.phase === "focus" ? t.focus : t.phase === "short" ? t.short : t.long) * 60000;
export const timeLeft = (t, now) => Math.max(0, t.endAt == null ? t.left : t.endAt - now);
export const runTimer = (t, now) => ({ ...t, endAt: now + t.left });
export const pauseTimer = (t, now) => ({ ...t, left: timeLeft(t, now), endAt: null });
/** Nächster Abschnitt. Er wartet auf einen Tipp, damit nach einer langen Unterbrechung nichts von allein weiterläuft. */
export function nextPhase(t) {
  const n = { ...t, endAt: null };
  if (t.phase === "focus") n.phase = t.round >= t.rounds ? "long" : "short"; else { n.phase = "focus"; n.round = t.phase === "long" ? 1 : t.round + 1; }
  return { ...n, left: phaseMs(n) };
}
export const focusedMinutes = (t, now) => (t.phase === "focus" ? Math.floor((phaseMs(t) - timeLeft(t, now)) / 60000) : 0);

// ---------- Text ----------
const SUBJECT_WORDS = { Mathematik: "mathe|analysis|stochastik|lineare algebra|integral", Informatik: "informatik|algorithm|datenbank|sql|programmierung", BWL: "bwl|betriebswirtschaft|rechnungswesen|bilanz|marketing", VWL: "vwl|volkswirtschaft|konjunktur|inflation", Recht: "bgb|stgb|hgb|strafrecht|zivilrecht", Englisch: "englisch|english|vocabulary|grammar", Biologie: "biologie|genetik|anatomie|mitose|fotosynthese", Physik: "physik|mechanik|thermodynamik|optik", Chemie: "chemie|periodensystem|reaktionsgleichung", Geschichte: "geschichte|weimar|industrialisierung", Deutsch: "gedichtanalyse|erörterung|literatur", WISO: "wiso|sozialversicherung|bbig|tarifvertrag" };
const MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
function dayOf(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 2020 && y <= 2040 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? Math.floor(t / 86400000) : null; }
export function findDate(text) {
  let m = /(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/.exec(text); if (m) { const y = +m[3]; return dayOf(y < 100 ? 2000 + y : y, +m[2], +m[1]); }
  m = /(\d{1,2})\.\s*(jan|feb|mär|maerz|mrz|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-zä]*\.?\s*(\d{4})/i.exec(text); if (!m) return null;
  const k = m[2].toLowerCase().replace(/^(maerz|mrz)$/, "mär"); return dayOf(+m[3], MONTHS.indexOf(k) + 1, +m[1]);
}
const SKIP = /^(datum|uhrzeit|raum|hörsaal|dozent|dozentin|name|termin|seite|klausur|prüfung|ects)\b/i;
/** Liest Frage/Antwort-Paare, „Begriff: Erklärung“ und „Begriff -> Erklärung“. */
export function findCards(text, max = 40) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim().replace(/^[-•*]\s*/, "")).filter(Boolean), out = [], seen = new Set();
  const add = (front, back, cardType) => { const k = front.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push({ front, back, cardType }); } };
  for (let i = 0; i < lines.length && out.length < max; i++) {
    const l = lines[i], next = lines[i + 1];
    if (l.endsWith("?") && l.length >= 8 && next && next.length >= 2 && !next.endsWith("?")) { add(l, next, "BASIS"); i++; continue; }
    const m = /^(.{3,80}?\?)\s+(.{2,})$/.exec(l); if (m) { add(m[1], m[2], "BASIS"); continue; }
    const p = /^(.{2,64}?)\s*(?:->|→|:(?=\s))\s*(.{4,})$/.exec(l); if (!p || SKIP.test(p[1]) || /^\d+$/.test(p[1])) continue;
    add(/^(merke|definition)$/i.test(p[1]) ? "Merksatz " + (out.length + 1) + ": Wie lautet er?" : "Was bedeutet „" + p[1] + "“?", p[2], /[=·]/.test(p[2]) ? "FORMEL" : "DEFINITION");
  }
  return out;
}
export function readStudyText(text) {
  const low = text.toLowerCase(), time = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)/.exec(text), ects = /(\d+(?:[.,]\d)?)\s*(?:ects|cp|lp|credit)/i.exec(text), room = /(?:raum|hörsaal|hs)\s*[:.]?\s*([A-Za-z0-9ÄÖÜäöü.-]{1,16})/i.exec(text);
  return { title: text.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length >= 4 && l.length <= 80) || "Gescannte Seite", subject: Object.keys(SUBJECT_WORDS).find((k) => new RegExp("(?<![a-zäöü])(" + SUBJECT_WORDS[k] + ")").test(low)) || null, isExam: /klausur|prüfungstermin|prüfungsplan|prüfung am/.test(low), day: findDate(text), time: time ? time[1].padStart(2, "0") + ":" + time[2] : "", room: room ? room[1] : "", ects: ects ? Number(ects[1].replace(",", ".")) : null, cards: findCards(text) };
}
/** Kartenliste aus Tabellen oder anderen Karteikarten-Apps: Vorderseite, Trenner (Tab, Semikolon oder Komma), Rückseite. */
export function importCards(text) {
  const src = String(text || "").replace(/^\uFEFF/, ""), first = src.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#")) || "", sep = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i <= src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else if (c === undefined) q = false, i--; else cell += c; continue; }
    if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ""; } else if (c === "\n" || c === undefined) { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c;
  }
  const plain = (s) => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
  return rows.filter((r) => r.length > 1 && !r[0].startsWith("#")).map((r) => ({ front: plain(r[0]), back: plain(r[1]) })).filter((r) => r.front && r.back && !/^(vorderseite|front|frage)$/i.test(r.front)).map((r) => ({ ...r, cardType: hasCloze(r.front) ? "LUECKENTEXT" : "BASIS" }));
}
const cell = (v) => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const cardsCsv = (cards, nameOf) => ["Vorderseite;Rückseite;Fach;Box", ...cards.map((c) => [c.front, c.back, nameOf(c.subjectId), c.boxLevel].map(cell).join(";"))].join("\r\n");
export const studyCsv = (s, nameOf, date) => ["Datum;Minuten;Fach;Notiz", ...s.focusSessions.map((x) => [date(x.sessionEpochDay), x.durationMinutes, nameOf(x.subjectId), x.goalNote].map(cell).join(";")), "", "Datum;Note;Gewicht;Titel;Fach", ...s.grades.filter((g) => !g.isDeleted).map((g) => [date(g.gradeEpochDay), String(g.gradeValue).replace(".", ","), String(g.weightEcts).replace(".", ","), g.title, nameOf(g.subjectId)].map(cell).join(";"))].join("\r\n");

export function search(query, s) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean); if (words.join("").length < 2) return [];
  const hit = (...p) => { const t = p.join(" ").toLowerCase(); return words.every((w) => t.includes(w)); }, out = [];
  for (const x of s.flashcards) if (hit(clozePlain(x.front), x.back, x.hint, x.tags)) out.push({ kind: "card", type: "Karte", id: x.id, title: clozePlain(x.front) });
  for (const x of s.exams) if (hit(x.title, x.location, x.notes)) out.push({ kind: "exam", type: "Prüfung", id: x.id, title: x.title });
  for (const x of s.tasks) if (hit(x.title, x.notes)) out.push({ kind: "editTask", type: "Aufgabe", id: x.id, title: x.title });
  for (const x of s.notes) if (hit(x.title, x.content, x.tags)) out.push({ kind: "note", type: "Notiz", id: x.id, title: x.title });
  return out.slice(0, 30);
}

// ---------- Sicherung (gleiches Format wie die Android-App) ----------
export function payload(state) { const p = { schemaVersion: 1, appName: "LernLotse", exportedAtMillis: Date.now() }; for (const k of LISTS) p[k] = state[k]; p.reviewDays = state.reviewDays; return p; }
export function readPayload(p) {
  if (!p || p.appName !== "LernLotse" || !Array.isArray(p.flashcards) || !Array.isArray(p.subjects)) throw new Error("In dieser Datei sind keine LernLotse-Daten.");
  const out = {}; for (const k of LISTS) out[k] = (Array.isArray(p[k]) ? p[k] : []).filter((x) => x && Number.isInteger(x.id)).map((x) => { const y = { ...DEFAULTS[k] }; for (const [a, v] of Object.entries(x)) if (v !== null || y[a] === null || !(a in y)) y[a] = v; return y; });
  if (!out.profiles.length) out.profiles = [{ ...DEFAULTS.profiles, id: 1, createdAt: Date.now() }];
  const ok = new Set(out.profiles.map((x) => x.id)); for (const k of LISTS) if (k !== "profiles") for (const x of out[k]) if (!ok.has(x.profileId)) x.profileId = out.profiles[0].id;
  out.reviewDays = Object.fromEntries(Object.entries(p.reviewDays || {}).filter(([d, n]) => /^\d+$/.test(d) && Number(n) > 0).map(([d, n]) => [d, Number(n)]));
  return out;
}
const MAGIC = [76, 76, 66, 49];
async function key(pw, salt, iterations) { const c = globalThis.crypto.subtle, k = await c.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]); return c.deriveKey({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
export async function encrypt(p, pw) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12)), n = 100000;
  const data = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pw, salt, n), new TextEncoder().encode(JSON.stringify(p))));
  const out = new Uint8Array(4 + 4 + 4 + 16 + 4 + 12 + 4 + data.length), v = new DataView(out.buffer); out.set(MAGIC); v.setInt32(4, n); v.setInt32(8, 16); out.set(salt, 12); v.setInt32(28, 12); out.set(iv, 32); v.setInt32(44, data.length); out.set(data, 48); return out;
}
export async function decrypt(b, pw) {
  if (b.length < 49 || MAGIC.some((x, i) => b[i] !== x)) throw new Error("Das ist keine LernLotse-Sicherung.");
  const v = new DataView(b.buffer, b.byteOffset, b.length), n = v.getInt32(4); let at = 8; const take = () => { const l = v.getInt32(at); at += 4; if (l < 1 || at + l > b.length) throw new Error("Das ist keine LernLotse-Sicherung."); const s = b.slice(at, at + l); at += l; return s; };
  if (n < 10000 || n > 500000) throw new Error("Das ist keine LernLotse-Sicherung.");
  const salt = take(), iv = take(), data = take(); return JSON.parse(new TextDecoder().decode(await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv }, await key(pw, salt, n), data)));
}
export const toBase64 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
