// LernLotse: Wiederholung, Prüfungsplan, Noten und Auswertung (Datenfelder wie in der Android-App).

export const RATINGS = { NOCHMAL: { label: "Nochmal", quality: 1 }, SCHWER: { label: "Schwer", quality: 3 }, GUT: { label: "Gut", quality: 4 }, LEICHT: { label: "Leicht", quality: 5 } };
export const URGENCY = { KRITISCH: ["Kritisch", "bad"], HOCH: ["Dringend", "warn"], PLANMAESSIG: ["Im Plan", "info"], ENTSPANNT: ["Entspannt", "good"], ABGESCHLOSSEN: ["Abgeschlossen", "good"] };
export const EXAM_TYPES = { KLAUSUR: "Klausur", MUENDLICH: "Mündliche Prüfung", HAUSARBEIT: "Hausarbeit", REFERAT: "Referat", IHK: "IHK-Prüfung", ZERTIFIKAT: "Zertifikat" };
export const CARD_TYPES = { BASIS: "Frage und Antwort", LUECKENTEXT: "Lückentext", DEFINITION: "Definition", FORMEL: "Formel" };
export const NOTE_TYPES = { SKRIPT: "Skript", TAFELBILD: "Tafelbild", LERNZETTEL: "Lernzettel", BUCHSEITE: "Buchseite", PRUEFUNGSPLAN: "Prüfungsplan", ZUSAMMENFASSUNG: "Zusammenfassung" };

export function todayEpochDay() { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86400000); }
export function epochDayFromIso(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim()); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; }
export const isoFromEpochDay = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
export const formatDate = (d) => new Date(d * 86400000).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
export const formatShort = (d) => new Date(d * 86400000).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const r2 = (n) => Math.round(n * 100) / 100, r1 = (n) => Math.round(n * 10) / 10;
const alive = (x) => !x.isDeleted;

// ---------- Wiederholung (SM-2) ----------
export function review(card, rating, today) {
  const q = RATINGS[rating].quality, ease = clamp(Math.max(1.3, card.easeFactor || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), 1.3, 3.2);
  let reps = card.repetitions || 0, days = card.intervalDays || 0, box = card.boxLevel || 1, lapses = card.lapses || 0;
  if (rating === "NOCHMAL") { reps = 0; days = 1; box = 1; lapses++; }
  else if (rating === "SCHWER") { reps = reps || 1; days = days <= 1 ? 1 : Math.max(1, Math.round(days * 1.2)); }
  else if (rating === "GUT") { reps++; days = reps === 1 ? 1 : reps === 2 ? 6 : Math.max(days + 1, Math.round(days * ease)); box = Math.min(5, box + 1); }
  else { reps++; days = reps === 1 ? 4 : reps === 2 ? 10 : Math.max(days + 2, Math.round(days * ease * 1.3)); box = Math.min(5, box + 2); }
  return { ...card, repetitions: reps, intervalDays: days, easeFactor: r2(ease), boxLevel: box, lapses, nextReviewEpochDay: today + days, lastReviewEpochDay: today, totalReviews: (card.totalReviews || 0) + 1 };
}
export function nextLabel(card, rating) { const d = review(card, rating, 0).intervalDays; return d <= 1 ? "1 Tag" : d < 30 ? d + " Tage" : d < 365 ? Math.round(d / 30) + " Mon." : Math.round(d / 365) + " J."; }
export const isDue = (c, today) => alive(c) && (c.nextReviewEpochDay || 0) <= today;

const CLOZE = /\{\{(?:c\d+::)?([^}]+?)(?:::[^}]*)?\}\}/g;
export const hasCloze = (t) => new RegExp(CLOZE.source).test(String(t || ""));
/** Zerlegt einen Lückentext in Stücke: [Text, istLücke]. */
export function clozeParts(text) { const out = []; let at = 0; for (const m of String(text || "").matchAll(CLOZE)) { if (m.index > at) out.push([text.slice(at, m.index), false]); out.push([m[1].trim(), true]); at = m.index + m[0].length; } if (at < String(text || "").length) out.push([text.slice(at), false]); return out; }
export const clozePlain = (t) => clozeParts(t).map((p) => p[0]).join("");

// ---------- Prüfungen ----------
export function examPlan(exam, today) {
  if (exam.status !== "GEPLANT") return { days: 0, remaining: 0, units: 0, unitsPerDay: 0, minutes: 0, urgency: "ABGESCHLOSSEN" };
  const days = exam.examEpochDay - today, units = Math.max(0, (exam.totalUnits || 0) - (exam.completedUnits || 0));
  const remaining = 100 - progress(exam), pct = remaining / Math.max(1, days);
  const minutes = remaining === 0 ? 15 : days <= 0 ? 90 : clamp(Math.round(pct * 6), 20, 180);
  const urgency = days < 0 || (days <= 3 && remaining > 15) || (days <= 7 && remaining > 35) ? "KRITISCH" : (days <= 10 && remaining > 20) || pct > 8 ? "HOCH" : pct > 3 ? "PLANMAESSIG" : "ENTSPANNT";
  return { days, remaining, units, unitsPerDay: Math.ceil(units / Math.max(1, days)), minutes, urgency };
}
export const progress = (e) => (e.totalUnits > 0 ? clamp(Math.round((e.completedUnits || 0) / e.totalUnits * 100), 0, 100) : clamp(e.progressPercent || 0, 0, 100));

// ---------- Lerntage ----------
/** Tage mit Lernzeit oder Wiederholungen. Das Protokoll zählt jeden Tag, auch wenn eine Karte später erneut dran war. */
export function activeDays(sessions, cards, log = {}) {
  const s = new Set(Object.entries(log).filter(([, n]) => n > 0).map(([d]) => Number(d)));
  for (const x of sessions) if (x.durationMinutes > 0) s.add(x.sessionEpochDay);
  for (const c of cards) if (c.lastReviewEpochDay != null) s.add(c.lastReviewEpochDay);
  return s;
}
export function streak(days, today) { let d = days.has(today) ? today : today - 1, n = 0; while (days.has(d)) { n++; d--; } return n; }
export function longestStreak(days) { let best = 0, run = 0, last = null; for (const d of [...days].sort((a, b) => a - b)) { run = last === d - 1 ? run + 1 : 1; best = Math.max(best, run); last = d; } return best; }
export const minutesOn = (sessions, day) => sessions.filter((s) => s.sessionEpochDay === day).reduce((a, s) => a + s.durationMinutes, 0);
export function reviewsOn(cards, log, day) { return Math.max(log[day] || 0, cards.filter((c) => c.lastReviewEpochDay === day).length); }
export function heatmap(sessions, cards, log, today, count = 28) {
  return Array.from({ length: count }, (_, i) => { const day = today - count + 1 + i, minutes = minutesOn(sessions, day), reviews = reviewsOn(cards, log, day), a = minutes + reviews * 2; return { day, minutes, reviews, level: a <= 0 ? 0 : a < 20 ? 1 : a < 50 ? 2 : a < 90 ? 3 : 4 }; });
}

// ---------- Noten ----------
export function gradeSummary(grades, target = null) {
  const l = grades.filter((g) => alive(g) && g.gradeValue >= 1 && g.gradeValue <= 6); if (!l.length) return { avg: null, passed: 0, total: 0, count: 0, gap: null };
  const w = (g) => Math.max(0.5, g.weightEcts || 0), sum = l.reduce((a, g) => a + w(g), 0), avg = r2(l.reduce((a, g) => a + g.gradeValue * w(g), 0) / sum);
  return { avg, weight: sum, passed: l.filter((g) => g.gradeValue <= 4).reduce((a, g) => a + (g.weightEcts || 0), 0), total: l.reduce((a, g) => a + (g.weightEcts || 0), 0), count: l.length, best: Math.min(...l.map((g) => g.gradeValue)), worst: Math.max(...l.map((g) => g.gradeValue)), gap: target == null ? null : r2(avg - target) };
}
export const pointsToGrade = (p) => { p = clamp(Math.round(p), 0, 15); return p === 0 ? 6 : r1(clamp((17 - p) / 3, 1, 5.7)); };
export const gradeToPoints = (g) => (g >= 5.5 ? 0 : clamp(Math.round(17 - clamp(g, 1, 5.4) * 3), 0, 15));
export function percentToGrade(p) { p = clamp(p, 0, 100); return p >= 92 ? [1, "Sehr gut"] : p >= 81 ? [2, "Gut"] : p >= 67 ? [3, "Befriedigend"] : p >= 50 ? [4, "Ausreichend"] : p >= 30 ? [5, "Mangelhaft"] : [6, "Ungenügend"]; }
export const neededGrade = (avg, weight, next, target) => (next <= 0 ? target : r2((target * (weight + next) - avg * weight) / next));
export const ectsLoad = (ects, weeks = 15) => { const total = Math.max(0, ects) * 30; return { total, perWeek: r1(total / Math.max(1, weeks)) }; };
export function pagePlan(total, done, days, buffer = 2, perHour = 8) { const rest = Math.max(0, total - done), d = Math.max(1, days - Math.max(0, buffer)), rate = Math.max(1, perHour); return { rest, days: d, perDay: r1(rest / d), minutes: Math.round(rest / d / rate * 60), hours: r1(rest / rate) }; }

// ---------- Auswertung ----------
export function statistics(subjects, cards, exams, sessions, grades, log, today) {
  const c = cards.filter(alive), sum = (from, to) => sessions.filter((s) => s.sessionEpochDay >= from && s.sessionEpochDay <= to).reduce((a, s) => a + s.durationMinutes, 0);
  const week = sum(today - 6, today), before = sum(today - 13, today - 7), total = sessions.reduce((a, s) => a + s.durationMinutes, 0), days = activeDays(sessions, cards, log);
  const ids = [...subjects.map((s) => s.id), null];
  const slices = ids.map((id) => ({ id, name: subjects.find((s) => s.id === id)?.name || "Ohne Fach", color: subjects.find((s) => s.id === id)?.colorHex, minutes: sessions.filter((s) => (subjects.some((x) => x.id === s.subjectId) ? s.subjectId : null) === id).reduce((a, s) => a + s.durationMinutes, 0) })).filter((s) => s.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const reviews = Math.max(c.reduce((a, x) => a + (x.totalReviews || 0), 0), Object.values(log).reduce((a, n) => a + n, 0)), mastered = c.filter((x) => x.boxLevel >= 4).length;
  const passed = grades.filter((g) => alive(g) && g.gradeValue <= 4).length, best = longestStreak(days);
  const goal = (title, now, target) => ({ title, now: Math.min(now, target), target, done: now >= target });
  return {
    week, before, trend: before ? Math.round((week - before) / before * 100) : null, total, reviews, mastered, best, slices,
    boxes: [1, 2, 3, 4, 5].map((b) => c.filter((x) => (x.boxLevel || 1) === b).length),
    hard: c.filter((x) => x.lapses >= 2 || (x.totalReviews >= 3 && x.easeFactor < 1.8)).sort((a, b) => b.lapses - a.lapses).slice(0, 10),
    forecast: Array.from({ length: 7 }, (_, i) => ({ day: today + i, n: c.filter((x) => (i ? x.nextReviewEpochDay === today + i : isDue(x, today))).length })),
    goals: [goal("Erste Fokuszeit", sessions.length, 1), goal("7 Tage am Stück gelernt", best, 7), goal("50 Wiederholungen", reviews, 50), goal("10 Stunden Fokuszeit", Math.floor(total / 60), 10), goal("20 Karten sitzen", mastered, 20), goal("3 Prüfungen bestanden", passed, 3)],
  };
}

export function hashPin(pin) { let h = 2166136261; const s = "LL-PIN-v1:" + String(pin || ""); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); }
export const verifyPin = (pin, hash) => Boolean(pin && hash && hashPin(pin) === hash);
