import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  epochDayFromIso, applySm2Review, previewNextIntervalLabel, parseCloze, estimateRetrievability,
  buildExamDailyPlan, computeStudyStreak, buildHeatmap14Days, computeGradeSummary,
  kmkPointsToGrade, gradeToKmkPoints, ihkPercentToGrade, requiredNextGrade,
  computeEctsWorkload, computeCountdownPlan, computeReadinessScore, parseStudyOcr,
  encryptBackup, decryptBackup, hashPin, verifyPin, computeDeepAnalytics,
} from "../src-web/domain.js";

const TODAY = epochDayFromIso("2026-12-24");

describe("LernLotseUnitTests (25 Android unit tests ported 1:1)", () => {
  it("01. sm2_goodProgressionFollowsStandardIntervals", () => {
    let c = { repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0, box: 1 };
    c = applySm2Review(c, "GUT", TODAY); assert.equal(c.intervalDays, 1);
    c = applySm2Review(c, "GUT", TODAY + 1); assert.equal(c.intervalDays, 6);
    c = applySm2Review(c, "GUT", TODAY + 7); assert.ok(c.intervalDays >= 14);
  });
  it("02. sm2_againResetsRepetitionsAndIncrementsLapses", () => {
    const c = applySm2Review({ repetitions: 4, intervalDays: 20, easeFactor: 2.5, lapses: 1, box: 4 }, "NOCHMAL", TODAY);
    assert.equal(c.repetitions, 0); assert.equal(c.lapses, 2); assert.equal(c.intervalDays, 1);
  });
  it("03. sm2_easeFactorNeverDropsBelowMinimum", () => {
    let c = { repetitions: 0, intervalDays: 1, easeFactor: 1.4, lapses: 0, box: 1 };
    for (let i = 0; i < 10; i++) c = applySm2Review(c, "NOCHMAL", TODAY);
    assert.ok(c.easeFactor >= 1.3);
  });
  it("04. sm2_easyBoostsIntervalAndBoxFasterThanGood", () => {
    const base = { repetitions: 1, intervalDays: 1, easeFactor: 2.5, lapses: 0, box: 1 };
    const good = applySm2Review(base, "GUT", TODAY);
    const easy = applySm2Review(base, "LEICHT", TODAY);
    assert.ok(easy.intervalDays > good.intervalDays);
    assert.ok(easy.box > good.box);
  });
  it("05. sm2_previewNextIntervalLabelFormatsCorrectly", () => {
    assert.equal(previewNextIntervalLabel({ repetitions: 0, intervalDays: 0, easeFactor: 2.5 }, "GUT", TODAY), "1 Tag");
    assert.equal(previewNextIntervalLabel({ repetitions: 1, intervalDays: 1, easeFactor: 2.5 }, "GUT", TODAY), "6 Tage");
  });
  it("06. cloze_syntaxRenderingAndTermExtractionWork", () => {
    const cl = parseCloze("Die Hauptstadt von Frankreich ist {{c1::Paris}}.");
    assert.equal(cl.prompt, "Die Hauptstadt von Frankreich ist […].");
    assert.deepEqual(cl.terms, ["Paris"]);
  });
  it("07. retrievability_decaysOverTimeWithinBounds", () => {
    const r0 = estimateRetrievability({ intervalDays: 10, lastReviewedEpochDay: TODAY }, TODAY);
    const r10 = estimateRetrievability({ intervalDays: 10, lastReviewedEpochDay: TODAY - 10 }, TODAY);
    assert.ok(r0 === 1 && r10 < r0 && r10 > 0);
  });
  it("08. examDailyPlan_detectsCriticalAndRelaxedUrgency", () => {
    assert.equal(buildExamDailyPlan({ examEpochDay: TODAY + 2, progressPercent: 20 }, TODAY).urgency, "KRITISCH");
    assert.equal(buildExamDailyPlan({ examEpochDay: TODAY + 60, progressPercent: 50 }, TODAY).urgency, "ENTSPANNT");
  });
  it("09. examDailyPlan_finishedExamReturnsAbgeschlossen", () => {
    assert.equal(buildExamDailyPlan({ examEpochDay: TODAY + 5, progressPercent: 100 }, TODAY).urgency, "ABGESCHLOSSEN");
  });
  it("10. studyStreak_countsConsecutiveDaysFromFocusAndReviews", () => {
    const st = computeStudyStreak([{ epochDay: TODAY, minutes: 25 }, { epochDay: TODAY - 2, minutes: 30 }], [{ lastReviewedEpochDay: TODAY - 1 }], TODAY);
    assert.equal(st, 3);
  });
  it("11. heatmap_buildsExactly14DaysWithIntensityLevels", () => {
    const hm = buildHeatmap14Days([{ epochDay: TODAY, minutes: 60 }], [], TODAY);
    assert.equal(hm.length, 14);
    assert.ok(hm[13].intensityLevel >= 3);
  });
  it("12. gradeSummary_computesWeightedAverageAndPassedEcts", () => {
    const s = computeGradeSummary([{ grade: 1.0, ects: 5 }, { grade: 3.0, ects: 5 }, { grade: 5.0, ects: 5 }]);
    assert.equal(s.passedEcts, 10);
    assert.ok(Math.abs(s.weightedAverage - 3.0) < 0.01);
  });
  it("13. kmkPointsConversion_roundTripsCleanly", () => {
    assert.equal(gradeToKmkPoints(kmkPointsToGrade(14)), 14);
    assert.equal(gradeToKmkPoints(1.0), 14);
  });
  it("14. ihkPercentKey_mapsExpectedGrades", () => {
    assert.equal(ihkPercentToGrade(95).grade, 1.0);
    assert.equal(ihkPercentToGrade(85).grade, 2.0);
    assert.equal(ihkPercentToGrade(55).grade, 4.0);
    assert.equal(ihkPercentToGrade(20).grade, 6.0);
  });
  it("15. requiredNextGrade_calculatesCorrectTarget", () => {
    const req = requiredNextGrade({ currentAverage: 2.5, currentWeight: 10, nextWeight: 10, targetAverage: 2.0 });
    assert.ok(Math.abs(req - 1.5) < 0.01);
  });
  it("16. ectsWorkloadAndCountdownCalculators_returnConsistentValues", () => {
    const w = computeEctsWorkload(6, 15);
    assert.equal(w.totalHours, 180);
    const cd = computeCountdownPlan({ totalPages: 120, completedPages: 20, daysUntilExam: 12, bufferDays: 2, minutesPerPage: 3 });
    assert.equal(cd.pagesPerDay, 10);
    assert.equal(cd.minutesPerDay, 30);
  });
  it("17. readinessScore_distinguishesStrongVsWeakPreparation", () => {
    const strong = computeReadinessScore({ cards: [{ repetitions: 3 }], exams: [{ progressPercent: 90 }], sessions: [{ epochDay: TODAY, minutes: 240 }], grades: [{ grade: 1.3, ects: 5 }], todayDay: TODAY });
    const weak = computeReadinessScore({ cards: [{ repetitions: 0 }], exams: [{ progressPercent: 10 }], sessions: [], grades: [{ grade: 4.0, ects: 5 }], todayDay: TODAY });
    assert.ok(strong.totalScore > weak.totalScore + 50);
  });
  it("18. ocrParser_extractsGermanExamScheduleMetadata", () => {
    const p = parseStudyOcr("Klausur Analysis I\nTermin: 18.02.2027\nRaum: HS-04\n6 ECTS");
    assert.equal(p.examDateIso, "2027-02-18");
    assert.equal(p.room, "HS-04");
    assert.equal(p.ects, 6);
  });
  it("19. ocrParser_parsesGermanWrittenMonthDate", () => {
    assert.equal(parseStudyOcr("Prüfung am 14. März 2027").examDateIso, "2027-03-14");
  });
  it("20. ocrParser_extractsDefinitionArrowAndQuestionCardsAndSkipsMeta", () => {
    const p = parseStudyOcr("Seite 12\nMitose -> Zellteilung mit identischem Erbgut\nWas ist Osmose? Diffusion durch semipermeable Membran");
    assert.equal(p.extractedCards.length, 2);
  });
  it("21. ocrParser_handlesEmptyTextGracefully", () => {
    const p = parseStudyOcr("   ");
    assert.equal(p.examDateIso, null);
    assert.equal(p.extractedCards.length, 0);
  });
  it("22. encryptedBackup_roundTripsPayloadAndRejectsWrongPassword", async () => {
    const enc = await encryptBackup({ subjects: [], cards: [{ id: "c1", front: "A", back: "B" }], exams: [], sessions: [], grades: [] }, "LernSicher2026!");
    const dec = await decryptBackup(enc, "LernSicher2026!");
    assert.equal(dec.cards[0].front, "A");
    await assert.rejects(() => decryptBackup(enc, "Falsch123!"));
  });
  it("23. encryptedBackup_rejectsShortPasswordAndInvalidHeader", async () => {
    await assert.rejects(() => encryptBackup({ cards: [] }, "123"));
    await assert.rejects(() => decryptBackup('{"format":"WRONG"}', "LernSicher2026!"));
  });
  it("24. pinHashing_verifiesMatchingAndRejectsWrongPin", () => {
    const h = hashPin("4829");
    assert.equal(verifyPin("4829", h), true);
    assert.equal(verifyPin("0000", h), false);
  });
  it("25. deepAnalytics_computesForecastTrendProblemCardsAndMilestones", () => {
    const a = computeDeepAnalytics({
      cards: [{ repetitions: 3, intervalDays: 10, lapses: 0, easeFactor: 2.5, nextDueEpochDay: TODAY }, { repetitions: 0, intervalDays: 1, lapses: 3, easeFactor: 1.5, nextDueEpochDay: TODAY }],
      sessions: [{ epochDay: TODAY, minutes: 120 }, { epochDay: TODAY - 8, minutes: 60 }],
      todayDay: TODAY,
    });
    assert.equal(a.next7DaysDueForecast.length, 7);
    assert.equal(a.problemCards.length, 1);
    assert.equal(a.trendDeltaPercent, 100);
    assert.ok(a.milestones.some((m) => m.isUnlocked));
  });
});
