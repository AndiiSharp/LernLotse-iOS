import { LISTS, make } from "./study.js";
import { starterDecks } from "./data.js";
import { todayEpochDay } from "./domain.js";

const KEY = "lernlotse.state.v2";
export const defaultSettings = () => ({ onboardingDone: false, theme: "indigo", darkMode: false, highContrast: false, reducedMotion: false, pinHash: null, biometricsEnabled: false, remindersEnabled: false, reminderHour: 17, profileId: 1 });
export function emptyState() { const s = { reviewDays: {}, timer: null, settings: defaultSettings() }; for (const k of LISTS) s[k] = []; return s; }
export function loadState() {
  try { const p = JSON.parse(localStorage.getItem(KEY)); if (p) return { ...emptyState(), ...p, settings: { ...defaultSettings(), ...p.settings } }; } catch {}
  return emptyState();
}
export const saveState = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const savedRaw = () => localStorage.getItem(KEY);
export const clearState = () => localStorage.removeItem(KEY);

/** Fügt einen mitgelieferten Kartensatz hinzu; das Fach entsteht, falls es noch fehlt. */
export function addDeck(s, deck, profileId) {
  const sub = s.subjects.find((x) => x.profileId === profileId && !x.isDeleted && x.name === deck.subjectName) || make(s, "subjects", { profileId, name: deck.subjectName, shortCode: deck.shortCode, colorHex: deck.colorHex });
  const have = new Set(s.flashcards.filter((c) => c.profileId === profileId && !c.isDeleted).map((c) => c.front)), fresh = deck.cards.filter((c) => !have.has(c.front));
  for (const c of fresh) make(s, "flashcards", { ...c, profileId, subjectId: sub.id, nextReviewEpochDay: todayEpochDay() });
  return fresh.length;
}
export function exampleState(settings) {
  const s = emptyState(), T = todayEpochDay(); s.settings = { ...settings, onboardingDone: true, profileId: 1 };
  make(s, "profiles", { name: "Mein Studium", profileType: "STUDIUM", periodLabel: "Drittes Semester" });
  for (const id of ["mathe_analysis", "inf_algos", "bwl_basics"]) addDeck(s, starterDecks.find((d) => d.id === id), 1);
  s.flashcards.forEach((c, i) => { if (i % 3 === 0) return; const d = [1, 2, 4, 6][i % 4]; Object.assign(c, { totalReviews: 1 + (i % 4), repetitions: 1 + (i % 3), boxLevel: 1 + (i % 5), intervalDays: d + (i % 3), lastReviewEpochDay: T - d, nextReviewEpochDay: T + (i % 3) }); });
  const [m, i, b] = s.subjects;
  make(s, "exams", { subjectId: m.id, title: "Klausur Analysis", examEpochDay: T + 16, examTime: "09:00", location: "Hörsaal 3", totalUnits: 12, completedUnits: 7, weightEcts: 6 });
  make(s, "exams", { subjectId: i.id, title: "Algorithmen und Datenstrukturen", examEpochDay: T + 31, examTime: "14:00", totalUnits: 10, completedUnits: 3, weightEcts: 6 });
  make(s, "tasks", { subjectId: m.id, title: "Übungsblatt 8 rechnen", dueEpochDay: T, priority: "HOCH", estimatedMinutes: 60 }); make(s, "tasks", { subjectId: b.id, title: "Kapitel Kostenrechnung lesen", dueEpochDay: T + 2 });
  [35, 50, 25, 0, 60, 45, 25, 50, 0, 25, 75].forEach((n, d) => { if (n) make(s, "focusSessions", { subjectId: [m.id, i.id, b.id][d % 3], durationMinutes: n, sessionEpochDay: T - d - 1, presetName: "Klassik 25/5" }); });
  [12, 9, 14, 0, 18, 7].forEach((n, d) => { if (n) s.reviewDays[T - d - 1] = n; });
  make(s, "grades", { subjectId: i.id, title: "Programmieren 1", gradeValue: 1.7, weightEcts: 6, gradeEpochDay: T - 120 }); make(s, "grades", { subjectId: m.id, title: "Lineare Algebra", gradeValue: 2.3, weightEcts: 9, gradeEpochDay: T - 118 });
  make(s, "weeklyBlocks", { subjectId: m.id, dayOfWeek: 1, startTime: "16:00", durationMinutes: 60, title: "Übungsaufgaben" }); make(s, "weeklyBlocks", { subjectId: i.id, dayOfWeek: 3, startTime: "17:30", durationMinutes: 45, title: "Sortierverfahren" });
  make(s, "notes", { subjectId: m.id, title: "Ableitungsregeln", content: "Produktregel: u'v + uv'\nKettenregel: äußere mal innere Ableitung", category: "LERNZETTEL" });
  return s;
}
