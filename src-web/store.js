import { todayEpochDay } from "./domain.js";
const KEY = "lernlotse.state.v1";
export function defaultSettings() { return { onboardingDone: false, accentTheme: "indigo", pinHash: null, biometricsEnabled: false, privacyScreen: false }; }
export function createDemoData() {
  const t = todayEpochDay();
  return {
    subjects: [{ id: "s1", name: "Mathematik / Analysis" }, { id: "s2", name: "Informatik" }, { id: "s3", name: "BWL & Recht" }],
    cards: [
      { id: "c1", subjectId: "s1", front: "Was besagt der Hauptsatz der Differential- und Integralrechnung?", back: "Ableitung und Integration sind Umkehroperationen: ∫[a,b] f(x)dx = F(b) − F(a).", repetitions: 2, intervalDays: 6, easeFactor: 2.5, lapses: 0, box: 3, lastReviewedEpochDay: t - 1, nextDueEpochDay: t },
      { id: "c2", subjectId: "s2", front: "Komplexität von Binärer Suche ist {{c1::O(log n)}}.", back: "O(log n) auf einem sortierten Array.", repetitions: 1, intervalDays: 1, easeFactor: 2.5, lapses: 0, box: 2, lastReviewedEpochDay: t - 1, nextDueEpochDay: t },
      { id: "c3", subjectId: "s3", front: "Wie lautet der gesetzliche Zinssatz bei Verzug gegenüber Verbrauchern (§ 288 BGB)?", back: "5 Prozentpunkte über dem Basiszinssatz.", repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0, box: 1, lastReviewedEpochDay: null, nextDueEpochDay: t },
    ],
    exams: [
      { id: "ex1", title: "Klausur Analysis I", examEpochDay: t + 18, progressPercent: 45, totalUnits: 12, completedUnits: 5, isCompleted: false },
      { id: "ex2", title: "Algorithmen & Datenstrukturen", examEpochDay: t + 32, progressPercent: 60, totalUnits: 10, completedUnits: 6, isCompleted: false },
    ],
    sessions: [
      { id: "fs1", subjectId: "s1", epochDay: t, minutes: 50 },
      { id: "fs2", subjectId: "s2", epochDay: t - 1, minutes: 45 },
      { id: "fs3", subjectId: "s1", epochDay: t - 2, minutes: 60 },
    ],
    grades: [
      { id: "g1", title: "Lineare Algebra", grade: 1.7, ects: 6 },
      { id: "g2", title: "Programmieren I", grade: 1.3, ects: 5 },
      { id: "g3", title: "Grundlagen BWL", grade: 2.3, ects: 5 },
    ],
    settings: { ...defaultSettings(), onboardingDone: true },
  };
}
export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { subjects: [], cards: [], exams: [], sessions: [], grades: [], settings: defaultSettings() };
    const p = JSON.parse(raw);
    return { subjects: p.subjects || [], cards: p.cards || [], exams: p.exams || [], sessions: p.sessions || [], grades: p.grades || [], settings: { ...defaultSettings(), ...(p.settings || {}) } };
  } catch { return { subjects: [], cards: [], exams: [], sessions: [], grades: [], settings: defaultSettings() }; }
}
export function saveState(st) { localStorage.setItem(KEY, JSON.stringify(st)); }
export function resetState() { localStorage.removeItem(KEY); }
