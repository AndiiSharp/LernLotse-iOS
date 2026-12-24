/**
 * LernLotse iOS - Offline Study, SM-2 Flashcards, Exams & German Grades Engine
 * 1:1 port of StudyAnalyticsEngine, StudyStatisticsEngine, OCR Parser & AES-256-GCM Backup.
 * Copyright (c) 2026 Andrej Uvalic. Alle Rechte vorbehalten.
 */

export const REVIEW_RATINGS = {
  NOCHMAL: { id: "NOCHMAL", label: "Nochmal", quality: 1 },
  SCHWER: { id: "SCHWER", label: "Schwer", quality: 3 },
  GUT: { id: "GUT", label: "Gut", quality: 4 },
  LEICHT: { id: "LEICHT", label: "Leicht", quality: 5 },
};

export const ACCENT_THEMES = [
  { id: "indigo", name: "Fokus-Indigo", primary: "#818CF8", secondary: "#4F46E5" },
  { id: "sky", name: "Lotsen-Blau", primary: "#38BDF8", secondary: "#0284C7" },
  { id: "amber", name: "Prüfungs-Gold", primary: "#F59E0B", secondary: "#D97706" },
  { id: "emerald", name: "Erfolgs-Grün", primary: "#34D399", secondary: "#059669" },
];

export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
export function todayEpochDay() { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86400000); }
export function epochDayFromIso(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim()); return m ? Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) : null; }
export function isoFromEpochDay(day) { const d = new Date(day * 86400000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`; }

// =========================================================================
// SM-2 Spaced Repetition, Cloze & Retrievability
// =========================================================================

export function applySm2Review(card, ratingId, todayDay = todayEpochDay()) {
  const q = REVIEW_RATINGS[ratingId]?.quality ?? 4;
  let reps = card.repetitions || 0;
  let interval = card.intervalDays || 0;
  let ease = card.easeFactor || 2.5;
  let lapses = card.lapses || 0;
  let box = card.box || 1;

  if (q < 3) {
    reps = 0;
    interval = 1;
    lapses += 1;
    box = 1;
  } else {
    if (reps === 0) interval = ratingId === "LEICHT" ? 4 : 1;
    else if (reps === 1) interval = ratingId === "LEICHT" ? 8 : 6;
    else interval = Math.max(1, Math.round(interval * ease * (ratingId === "LEICHT" ? 1.3 : ratingId === "SCHWER" ? 0.8 : 1.0)));
    reps += 1;
    box = Math.min(5, box + (ratingId === "LEICHT" ? 2 : 1));
  }

  ease = Math.max(1.3, Number((ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));
  return {
    ...card,
    repetitions: reps,
    intervalDays: interval,
    easeFactor: ease,
    lapses,
    box,
    lastReviewedEpochDay: todayDay,
    nextDueEpochDay: todayDay + interval,
    totalReviews: (card.totalReviews || 0) + 1,
  };
}

export function previewNextIntervalLabel(card, ratingId, todayDay = todayEpochDay()) {
  const next = applySm2Review(card, ratingId, todayDay);
  if (next.intervalDays <= 1) return "1 Tag";
  if (next.intervalDays < 30) return `${next.intervalDays} Tage`;
  return `${Math.round(next.intervalDays / 30)} Mon.`;
}

export function parseCloze(text) {
  const raw = String(text || "");
  const terms = [];
  const prompt = raw.replace(/\{\{(?:c\d+::)?([^}]+)\}\}/g, (_, inner) => {
    const clean = inner.split("::")[0];
    terms.push(clean);
    return "[…]";
  });
  const answer = raw.replace(/\{\{(?:c\d+::)?([^}]+)\}\}/g, (_, inner) => inner.split("::")[0]);
  return { prompt, answer, terms };
}

export function estimateRetrievability(card, todayDay = todayEpochDay()) {
  const stability = Math.max(1, card.intervalDays || 1);
  const elapsed = Math.max(0, todayDay - (card.lastReviewedEpochDay ?? todayDay));
  return Math.max(0, Math.min(1, Math.exp(-elapsed / (stability * 1.4))));
}

// =========================================================================
// Exams, Streak, 14-Day Heatmap, Grades (GPA / KMK / IHK / ECTS)
// =========================================================================

export function buildExamDailyPlan(exam, todayDay = todayEpochDay()) {
  if (exam.isCompleted || (exam.progressPercent || 0) >= 100) {
    return { daysRemaining: 0, remainingPercent: 0, dailyPercentTarget: 0, remainingUnits: 0, dailyUnitsTarget: 0, recommendedFocusMinutesPerDay: 0, urgency: "ABGESCHLOSSEN" };
  }
  const days = Math.max(0, (exam.examEpochDay ?? todayDay) - todayDay);
  const remPct = Math.max(0, 100 - (exam.progressPercent || 0));
  const effDays = Math.max(1, days);
  const dailyPct = remPct / effDays;
  const remUnits = Math.max(0, (exam.totalUnits || 0) - (exam.completedUnits || 0));
  const dailyUnits = remUnits / effDays;
  let urgency = "ENTSPANNT";
  if (days <= 3 || dailyPct >= 15) urgency = "KRITISCH";
  else if (days <= 10 || dailyPct >= 8) urgency = "HOCH";
  else if (days <= 21 || dailyPct >= 4) urgency = "PLANMAESSIG";
  return {
    daysRemaining: days,
    remainingPercent: remPct,
    dailyPercentTarget: dailyPct,
    remainingUnits: remUnits,
    dailyUnitsTarget: dailyUnits,
    recommendedFocusMinutesPerDay: Math.min(240, Math.max(15, Math.round(dailyPct * 6))),
    urgency,
  };
}

export function computeStudyStreak(sessions = [], cards = [], todayDay = todayEpochDay()) {
  const activeDays = new Set();
  for (const s of sessions) if ((s.minutes || 0) > 0) activeDays.add(s.epochDay);
  for (const c of cards) if (c.lastReviewedEpochDay != null) activeDays.add(c.lastReviewedEpochDay);
  let streak = 0;
  let d = todayDay;
  if (!activeDays.has(d) && activeDays.has(d - 1)) d = d - 1;
  while (activeDays.has(d)) { streak++; d--; }
  return streak;
}

export function buildHeatmap14Days(sessions = [], cards = [], todayDay = todayEpochDay()) {
  const out = [];
  for (let i = 13; i >= 0; i--) {
    const day = todayDay - i;
    const focusMinutes = sessions.filter((s) => s.epochDay === day).reduce((a, s) => a + (s.minutes || 0), 0);
    const reviewedCards = cards.filter((c) => c.lastReviewedEpochDay === day).length;
    const load = focusMinutes + reviewedCards * 3;
    const intensityLevel = load === 0 ? 0 : load < 20 ? 1 : load < 50 ? 2 : load < 90 ? 3 : 4;
    out.push({ epochDay: day, focusMinutes, reviewedCards, intensityLevel });
  }
  return out;
}

export function computeGradeSummary(grades = [], targetGrade = null) {
  if (!grades.length) return { weightedAverage: null, passedEcts: 0, totalEcts: 0, count: 0, bestGrade: null, worstGrade: null, targetGap: null };
  let wSum = 0, wTotal = 0, passedEcts = 0, totalEcts = 0;
  for (const g of grades) {
    const w = g.ects > 0 ? g.ects : (g.weight || 1);
    wSum += g.grade * w;
    wTotal += w;
    totalEcts += g.ects || 0;
    if (g.grade <= 4.0) passedEcts += g.ects || 0;
  }
  const avg = wTotal > 0 ? wSum / wTotal : null;
  const vals = grades.map((g) => g.grade);
  return {
    weightedAverage: avg,
    passedEcts,
    totalEcts,
    count: grades.length,
    bestGrade: Math.min(...vals),
    worstGrade: Math.max(...vals),
    targetGap: avg != null && targetGrade != null ? avg - targetGrade : null,
  };
}

export function kmkPointsToGrade(points) {
  const p = Math.max(0, Math.min(15, Math.round(points)));
  return Math.min(6.0, Number(((17 - p) / 3).toFixed(2)));
}

export function gradeToKmkPoints(grade) {
  const p = Math.round(17 - grade * 3);
  return Math.max(0, Math.min(15, p));
}

export function ihkPercentToGrade(percent) {
  const p = Number(percent);
  if (p >= 92) return { grade: 1.0, label: "Sehr gut" };
  if (p >= 81) return { grade: 2.0, label: "Gut" };
  if (p >= 67) return { grade: 3.0, label: "Befriedigend" };
  if (p >= 50) return { grade: 4.0, label: "Ausreichend" };
  if (p >= 30) return { grade: 5.0, label: "Mangelhaft" };
  return { grade: 6.0, label: "Ungenügend" };
}

export function requiredNextGrade({ currentAverage, currentWeight, nextWeight, targetAverage }) {
  if (nextWeight <= 0) return null;
  return ((targetAverage * (currentWeight + nextWeight)) - (currentAverage * currentWeight)) / nextWeight;
}

export function computeEctsWorkload(ects, weeks = 15) {
  const totalHours = Math.max(0, ects) * 30;
  return {
    totalHours,
    hoursPerWeek: weeks > 0 ? totalHours / weeks : 0,
    lectureHours: totalHours * 0.30,
    selfStudyHours: totalHours * 0.50,
    examPrepHours: totalHours * 0.20,
  };
}

export function computeCountdownPlan({ totalPages, completedPages = 0, daysUntilExam = 14, bufferDays = 2, minutesPerPage = 4 }) {
  const effectiveStudyDays = Math.max(1, daysUntilExam - bufferDays);
  const remainingPages = Math.max(0, totalPages - completedPages);
  const pagesPerDay = remainingPages / effectiveStudyDays;
  const minutesPerDay = Math.round(pagesPerDay * minutesPerPage);
  return { effectiveStudyDays, remainingPages, pagesPerDay, minutesPerDay, totalHoursNeeded: (remainingPages * minutesPerPage) / 60 };
}

export function computeReadinessScore({ cards = [], exams = [], sessions = [], grades = [], todayDay = todayEpochDay() }) {
  const mastered = cards.filter((c) => (c.repetitions || 0) >= 2).length;
  const flashcardScore = cards.length ? Math.round((mastered / cards.length) * 100) : 70;
  const examAvg = exams.length ? Math.round(exams.reduce((a, e) => a + (e.progressPercent || 0), 0) / exams.length) : 75;
  const recentMin = sessions.filter((s) => todayDay - s.epochDay < 7).reduce((a, s) => a + (s.minutes || 0), 0);
  const focusScore = Math.min(100, Math.round((recentMin / 210) * 100));
  const gs = computeGradeSummary(grades);
  const gradeScore = gs.weightedAverage != null ? Math.max(0, Math.min(100, Math.round(((5.0 - gs.weightedAverage) / 4.0) * 100))) : 75;
  const totalScore = Math.round(flashcardScore * 0.35 + examAvg * 0.30 + focusScore * 0.20 + gradeScore * 0.15);
  const statusLabel = totalScore >= 80 ? "Prüfungsfit" : totalScore >= 55 ? "Auf Kurs" : "Aufholbedarf";
  return { totalScore, flashcardScore, examScore: examAvg, focusScore, gradeScore, statusLabel };
}

export function computeDeepAnalytics({ subjects = [], cards = [], exams = [], sessions = [], grades = [], todayDay = todayEpochDay() }) {
  const totalFocusMinutesAllTime = sessions.reduce((a, s) => a + (s.minutes || 0), 0);
  const last7DaysMinutes = sessions.filter((s) => todayDay - s.epochDay >= 0 && todayDay - s.epochDay < 7).reduce((a, s) => a + (s.minutes || 0), 0);
  const prev7DaysMinutes = sessions.filter((s) => todayDay - s.epochDay >= 7 && todayDay - s.epochDay < 14).reduce((a, s) => a + (s.minutes || 0), 0);
  const trendDeltaPercent = prev7DaysMinutes > 0 ? Math.round(((last7DaysMinutes - prev7DaysMinutes) / prev7DaysMinutes) * 100) : (last7DaysMinutes > 0 ? 100 : 0);
  const masteredCardsCount = cards.filter((c) => (c.repetitions || 0) >= 2 && (c.intervalDays || 0) >= 6).length;
  const problemCards = cards.filter((c) => (c.lapses || 0) >= 2 || (c.easeFactor || 2.5) < 1.8);
  const next7DaysDueForecast = [];
  for (let i = 0; i < 7; i++) {
    const day = todayDay + i;
    next7DaysDueForecast.push({ epochDay: day, label: isoFromEpochDay(day).slice(5), dueCount: cards.filter((c) => (c.nextDueEpochDay ?? day) <= day).length });
  }
  const milestones = [
    { id: "m_focus", title: "100 Fokus-Minuten", currentValue: totalFocusMinutesAllTime, targetValue: 100, isUnlocked: totalFocusMinutesAllTime >= 100 },
    { id: "m_cards", title: "10 Karten gemeistert", currentValue: masteredCardsCount, targetValue: 10, isUnlocked: masteredCardsCount >= 10 },
  ];
  return { totalFocusMinutesAllTime, last7DaysMinutes, prev7DaysMinutes, trendDeltaPercent, masteredCardsCount, problemCards, next7DaysDueForecast, milestones };
}

// =========================================================================
// German Study OCR Parser (Exam Schedule + Flashcards)
// =========================================================================

const MONTHS_DE = { januar: "01", februar: "02", märz: "03", maerz: "03", april: "04", mai: "05", juni: "06", juli: "07", august: "08", september: "09", oktober: "10", november: "11", dezember: "12" };

export function parseStudyOcr(rawText) {
  const cleaned = String(rawText || "").trim();
  if (!cleaned) return { examDateIso: null, room: null, ects: null, extractedCards: [] };

  let examDateIso = null;
  const numDate = /\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/.exec(cleaned);
  if (numDate) {
    examDateIso = `${numDate[3]}-${numDate[2].padStart(2, "0")}-${numDate[1].padStart(2, "0")}`;
  } else {
    const wordDate = /\b(\d{1,2})\.\s*(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s*(20\d{2})\b/i.exec(cleaned);
    if (wordDate) {
      const m = MONTHS_DE[wordDate[2].toLowerCase()];
      if (m) examDateIso = `${wordDate[3]}-${m}-${wordDate[1].padStart(2, "0")}`;
    }
  }

  const roomM = /(?:Raum|Hörsaal|HS)[:\s]+([A-Z0-9.-]+)/i.exec(cleaned);
  const ectsM = /(\d+(?:[.,]\d+)?)\s*(?:ECTS|CP|LP)\b/i.exec(cleaned);

  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const extractedCards = [];
  for (const line of lines) {
    if (/^(seite|kapitel|datum|raum|prof\.|dozent|stand)/i.test(line)) continue;
    const arrow = /^(.{3,80}?)\s*(?:->|→|:=|::)\s*(.{3,})$/.exec(line);
    if (arrow) { extractedCards.push({ front: arrow[1].trim(), back: arrow[2].trim() }); continue; }
    const qa = /^(.{3,100}\?)\s+(.{3,})$/.exec(line);
    if (qa) extractedCards.push({ front: qa[1].trim(), back: qa[2].trim() });
  }

  return {
    examDateIso,
    room: roomM ? roomM[1] : null,
    ects: ectsM ? Number(ectsM[1].replace(",", ".")) : null,
    extractedCards,
  };
}

// AES-256-GCM Encrypted Backup & PIN
const LL_FMT = "LERNLOTSE_ENC_V1";
const LL_ITER = 120000;
function b2b64(b) { let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
function b642b(s) { const bin = atob(s); const o = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i); return o; }
async function dKey(pw, salt, it = LL_ITER) {
  const base = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return globalThis.crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: it, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export function exportPlainBackup(st) { return JSON.stringify({ version: 1, app: "LernLotse", subjects: st.subjects || [], cards: st.cards || [], exams: st.exams || [], sessions: st.sessions || [], grades: st.grades || [] }, null, 2); }
export function importPlainBackup(str) { const p = JSON.parse(str); if (!p || !Array.isArray(p.cards)) throw new Error("Ungültiges LernLotse-Backup."); return p; }
export async function encryptBackup(st, pw) {
  if (!pw || pw.length < 6) throw new Error("Passwort muss mindestens 6 Zeichen lang sein.");
  const salt = new Uint8Array(16), iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt); globalThis.crypto.getRandomValues(iv);
  const key = await dKey(pw, salt);
  const ct = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(exportPlainBackup(st))));
  return JSON.stringify({ format: LL_FMT, iterations: LL_ITER, saltBase64: b2b64(salt), ivBase64: b2b64(iv), cipherBase64: b2b64(ct) }, null, 2);
}
export async function decryptBackup(str, pw) {
  const e = JSON.parse(str);
  if (e?.format !== LL_FMT) throw new Error("Ungültiger Backup-Header.");
  const key = await dKey(pw, b642b(e.saltBase64), e.iterations || LL_ITER);
  const plain = await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv: b642b(e.ivBase64) }, key, b642b(e.cipherBase64));
  return importPlainBackup(new TextDecoder().decode(plain));
}
export function isEncryptedBackup(s) { return String(s || "").includes(LL_FMT); }
export function hashPin(pin) { let h = 2166136261; const s = "LL-PIN-v1:" + String(pin || ""); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); }
export function verifyPin(pin, hash) { return Boolean(pin && hash && hashPin(pin) === hash); }
