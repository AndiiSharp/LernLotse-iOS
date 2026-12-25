import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as D from "../src-web/domain.js";
import * as S from "../src-web/study.js";
import { starterDecks, entries, focusPresets } from "../src-web/data.js";

const T = D.epochDayFromIso("2026-12-24");
const card = (o = {}) => ({ id: 1, front: "a", back: "b", repetitions: 0, intervalDays: 0, easeFactor: 2.5, boxLevel: 1, nextReviewEpochDay: 0, lastReviewEpochDay: null, totalReviews: 0, lapses: 0, ...o });
const lists = () => Object.fromEntries(S.LISTS.map((k) => [k, []]));

describe("Wiederholung", () => {
  it("verlängert die Abstände bei Gut", () => { let c = card(); c = D.review(c, "GUT", T); assert.equal(c.intervalDays, 1); c = D.review(c, "GUT", T + 1); assert.equal(c.intervalDays, 6); c = D.review(c, "GUT", T + 7); assert.ok(c.intervalDays >= 14); assert.equal(c.totalReviews, 3); });
  it("setzt bei Nochmal zurück", () => { const c = D.review(card({ repetitions: 4, intervalDays: 20, boxLevel: 4, lapses: 1 }), "NOCHMAL", T); assert.deepEqual([c.repetitions, c.intervalDays, c.boxLevel, c.lapses, c.nextReviewEpochDay], [0, 1, 1, 2, T + 1]); });
  it("hält die Leichtigkeit in Grenzen", () => { let a = card(), b = card(); for (let i = 0; i < 12; i++) { a = D.review(a, "NOCHMAL", T); b = D.review(b, "LEICHT", T); } assert.equal(a.easeFactor, 1.3); assert.equal(b.easeFactor, 3.2); });
  it("bringt Leicht weiter als Gut", () => { const c = card({ repetitions: 1, intervalDays: 1 }); assert.ok(D.review(c, "LEICHT", T).intervalDays > D.review(c, "GUT", T).intervalDays); assert.equal(D.nextLabel(c, "GUT"), "6 Tage"); });
  it("nimmt wacklige Karten zuerst und begrenzt neue", () => { const l = [card({ id: 1 }), card({ id: 2 }), card({ id: 3, totalReviews: 2, boxLevel: 3, nextReviewEpochDay: T }), card({ id: 4, totalReviews: 2, boxLevel: 1, nextReviewEpochDay: T - 1 }), card({ id: 5, totalReviews: 1, nextReviewEpochDay: T + 1 })]; assert.deepEqual(S.learnQueue(l, T, 1), [4, 3, 1]); assert.deepEqual(S.learnQueue(l, T, -3), [4, 3]); });
  it("zerlegt Lückentexte", () => { assert.deepEqual(D.clozeParts("Paris ist {{c1::die Hauptstadt}} von X"), [["Paris ist ", false], ["die Hauptstadt", true], [" von X", false]]); assert.equal(D.clozePlain("a {{b::Tipp}} c"), "a b c"); assert.equal(D.hasCloze("{{x}}"), true); assert.equal(D.hasCloze("x"), false); });
  it("mischt, ohne etwas zu verlieren", () => { const l = [1, 2, 3, 4, 5, 6]; assert.deepEqual(S.shuffled(l).sort(), l); });
});

describe("Prüfungen", () => {
  const exam = (o) => ({ status: "GEPLANT", totalUnits: 10, completedUnits: 0, examEpochDay: T + 10, ...o });
  it("erkennt Dringlichkeit", () => { assert.equal(D.examPlan(exam({ examEpochDay: T + 2 }), T).urgency, "KRITISCH"); assert.equal(D.examPlan(exam({ examEpochDay: T + 60, completedUnits: 5 }), T).urgency, "ENTSPANNT"); assert.equal(D.examPlan(exam({ status: "BESTANDEN" }), T).urgency, "ABGESCHLOSSEN"); });
  it("teilt Themen auf Tage auf", () => { const p = D.examPlan(exam({ totalUnits: 25 }), T); assert.equal(p.unitsPerDay, 3); assert.ok(p.minutes >= 20 && p.minutes <= 180); });
});

describe("Lerntage", () => {
  it("zählt die Serie aus Fokuszeit, Karten und Protokoll", () => { const d = D.activeDays([{ durationMinutes: 25, sessionEpochDay: T }], [card({ lastReviewEpochDay: T - 1 })], { [T - 2]: 4 }); assert.equal(D.streak(d, T), 3); });
  it("reißt nicht ab, wenn dieselbe Karte täglich dran ist", () => { const c = card({ lastReviewEpochDay: T }), log = { [T]: 1, [T - 1]: 1, [T - 2]: 1 }; assert.equal(D.streak(D.activeDays([], [c]), T), 1); assert.equal(D.streak(D.activeDays([], [c], log), T), 3); });
  it("hält die Serie bis zum Abend und findet die längste", () => { assert.equal(D.streak(new Set([T - 1, T - 2]), T), 2); assert.equal(D.streak(new Set([T - 2]), T), 0); assert.equal(D.longestStreak(new Set([1, 2, 3, 7, 8])), 3); });
  it("füllt 28 Tage", () => { const h = D.heatmap([{ durationMinutes: 95, sessionEpochDay: T }], [], {}, T); assert.equal(h.length, 28); assert.equal(h[27].level, 4); assert.equal(h[0].level, 0); });
});

describe("Noten", () => {
  it("gewichtet den Schnitt", () => { const s = D.gradeSummary([{ gradeValue: 1, weightEcts: 5 }, { gradeValue: 3, weightEcts: 5 }, { gradeValue: 5, weightEcts: 5, isDeleted: true }], 1.5); assert.deepEqual([s.avg, s.gap, s.count], [2, 0.5, 2]); assert.equal(D.gradeSummary([]).avg, null); });
  it("rechnet Punkte und Prozent um", () => { assert.equal(D.pointsToGrade(15), 1); assert.equal(D.pointsToGrade(5), 4); assert.equal(D.pointsToGrade(0), 6); assert.equal(D.gradeToPoints(1), 14); assert.equal(D.percentToGrade(92)[0], 1); assert.equal(D.percentToGrade(49.9)[0], 5); });
  it("nennt die nötige Note", () => { assert.equal(D.neededGrade(2.5, 10, 10, 2), 1.5); assert.equal(D.ectsLoad(5, 15).perWeek, 10); assert.equal(D.pagePlan(100, 20, 10, 2, 10).perDay, 10); });
});

describe("Fokus-Uhr", () => {
  const p = { name: "x", focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, roundsBeforeLongBreak: 2 };
  it("läuft, hält an und zählt Minuten", () => { let t = S.runTimer(S.newTimer(p, 1), 0); assert.equal(S.timeLeft(t, 600000), 900000); t = S.pauseTimer(t, 600000); assert.equal(S.timeLeft(t, 9e9), 900000); assert.equal(S.focusedMinutes(t, 9e9), 10); });
  it("wechselt Fokus, Pause und lange Pause", () => { let t = S.newTimer(p, 1); const seen = []; for (let i = 0; i < 5; i++) { seen.push(t.phase + t.round); t = S.nextPhase(t); } assert.deepEqual(seen, ["focus1", "short1", "focus2", "long2", "focus1"]); assert.equal(t.endAt, null); });
});

describe("Text", () => {
  it("findet Karten im Skript", () => { const l = S.findCards("Was ist ein Integral?\nDie Fläche unter einer Kurve.\nOsmose: Diffusion durch eine halbdurchlässige Wand\nBilanz -> Gegenüberstellung von Vermögen und Kapital\nRaum: 204\nUhrzeit 10:30"); assert.equal(l.length, 3); assert.equal(l[0].back, "Die Fläche unter einer Kurve."); assert.match(l[1].front, /Osmose/); });
  it("liest einen Prüfungsaushang", () => { const o = S.readStudyText("Klausur Statistik\nam 14.02.2027 um 9:15 Uhr\nRaum: A204\n6 ECTS"); assert.equal(o.isExam, true); assert.equal(o.day, D.epochDayFromIso("2027-02-14")); assert.deepEqual([o.time, o.room, o.ects], ["09:15", "A204", 6]); });
  it("lehnt unmögliche Daten ab", () => { assert.equal(S.findDate("31.02.2027"), null); assert.equal(S.findDate("3. März 2027"), D.epochDayFromIso("2027-03-03")); });
  it("liest Kartenlisten mit Tab, Semikolon und Anführungszeichen", () => { assert.deepEqual(S.importCards("apple\tApfel\npear\tBirne").map((c) => c.back), ["Apfel", "Birne"]); const l = S.importCards('Vorderseite;Rückseite\n"a;b";"sagt ""ja"""\n{{x}} y;z'); assert.deepEqual(l.map((c) => [c.front, c.back, c.cardType]), [["a;b", 'sagt "ja"', "BASIS"], ["{{x}} y", "z", "LUECKENTEXT"]]); assert.deepEqual(S.importCards("nur eine Spalte"), []); });
  it("übersteht einen nicht geschlossenen Anführungsstrich", () => { assert.equal(S.importCards('"offen;x').length, 0); });
  it("liest die eigene Tabelle wieder ein", () => { const csv = S.cardsCsv([{ front: "a\nb", back: "c;d", subjectId: 1, boxLevel: 2 }], () => "Bio"); assert.deepEqual(S.importCards(csv).map((c) => [c.front, c.back]), [["a\nb", "c;d"]]); });
  it("sucht über alle Bereiche", () => { const r = S.search("mito zell", { flashcards: [card({ front: "Mitochondrium", back: "Kraftwerk der Zelle", hint: "", tags: "" })], exams: [], tasks: [], notes: [] }); assert.equal(r.length, 1); assert.deepEqual(S.search("m", {}), []); });
});

describe("Sicherung", () => {
  const state = () => { const s = { ...lists(), reviewDays: { [T]: 3 } }; S.make(s, "profiles", { name: "Studium" }); S.make(s, "subjects", { name: "Bio" }); S.make(s, "flashcards", { subjectId: 1, front: "a", back: "b" }); return s; };
  it("kommt verschlüsselt unverändert zurück", async () => { const s = state(), b = await S.encrypt(S.payload(s), "geheim1"); assert.deepEqual([...b.slice(0, 4)], [76, 76, 66, 49]); const p = S.readPayload(await S.decrypt(b, "geheim1")); for (const k of S.LISTS) assert.deepEqual(p[k], s[k]); assert.deepEqual(p.reviewDays, { [T]: 3 }); });
  it("weist falsche Passwörter und fremde Dateien ab", async () => { const b = await S.encrypt(S.payload(state()), "geheim1"); await assert.rejects(S.decrypt(b, "falsch")); await assert.rejects(S.decrypt(new Uint8Array(60), "x"), /LernLotse/); assert.throws(() => S.readPayload({ appName: "Andere" }), /LernLotse/); });
  it("ergänzt fehlende Felder und heilt fremde Lernpläne", () => { const p = S.readPayload({ appName: "LernLotse", subjects: [{ id: 1, name: "Bio", profileId: 9 }], flashcards: [{ id: 1, front: "a", back: null }, { front: "ohne Nummer" }] }); assert.equal(p.profiles.length, 1); assert.equal(p.subjects[0].profileId, 1); assert.equal(p.flashcards.length, 1); assert.equal(p.flashcards[0].back, ""); assert.equal(p.flashcards[0].easeFactor, 2.5); });
  it("vergibt fortlaufende Nummern", () => { const s = state(); assert.equal(S.make(s, "flashcards", {}).id, 2); });
});

it("PIN und mitgelieferte Daten", () => { assert.ok(D.verifyPin("1234", D.hashPin("1234"))); assert.equal(D.verifyPin("1235", D.hashPin("1234")), false); assert.ok(starterDecks.every((d) => d.cards.length >= 5) && entries.length >= 30 && focusPresets.length === 5); });
