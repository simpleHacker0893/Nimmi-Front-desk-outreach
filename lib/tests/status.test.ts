import { describe, expect, it } from "vitest";
import { computeStatus, type TestFacts } from "./index";

const NOW = new Date("2026-11-29T11:40:00+03:00");
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

function facts(over: Partial<TestFacts> = {}): TestFacts {
  return {
    step: "ordered",
    stepEnteredAt: minsAgo(10),
    createdAt: minsAgo(10),
    sampleCollectedAt: null,
    tatMinutes: 60,
    sensitive: false,
    visit: { type: "outpatient", endedAt: null },
    sentBackReason: null,
    ...over,
  };
}

describe("computeStatus", () => {
  it("an ordered test inside its 30-minute clock is ok and chases the cash office", () => {
    const s = computeStatus(facts(), "Full blood count", NOW);
    expect(s.step).toBe("ordered");
    expect(s.minutesInStep).toBe(10);
    expect(s.flag).toBe("ok");
    expect(s.minutesLate).toBeNull();
    expect(s.chase).toBe("cash_office");
    expect(s.line).toBe(
      "Your Full blood count has been ordered. Please pay at the cash office so the lab can start.",
    );
  });

  it("an ordered test past 30 minutes is old, with minutes late and the 'taking longer' line (D41)", () => {
    const s = computeStatus(facts({ stepEnteredAt: minsAgo(45), createdAt: minsAgo(45) }), "Full blood count", NOW);
    expect(s.flag).toBe("old");
    expect(s.minutesLate).toBe(15);
    expect(s.chase).toBe("cash_office");
    expect(s.line).toBe(
      "Your Full blood count has been ordered. Please pay at the cash office so the lab can start. It is taking longer than usual. We are checking with the lab.",
    );
  });

  it("exactly at the clock limit is still ok (old means longer than the turnaround time)", () => {
    expect(computeStatus(facts({ stepEnteredAt: minsAgo(30) }), "FBC", NOW).flag).toBe("ok");
  });

  it("a paid test chases the lab and is old after 30 minutes without a sample", () => {
    const ok = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(20) }), "Urinalysis", NOW);
    expect(ok.flag).toBe("ok");
    expect(ok.chase).toBe("lab");
    expect(ok.line).toBe("Your Urinalysis is paid. Please go to the lab to give your sample.");

    const old = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(50) }), "Urinalysis", NOW);
    expect(old.flag).toBe("old");
    expect(old.minutesLate).toBe(20);
  });

  it("a sent-back test rests at Sent back, chases the lab, and is old after 30 minutes (D38)", () => {
    const s = computeStatus(
      facts({ step: "sent_back", stepEnteredAt: minsAgo(40), sentBackReason: "haemolysed" }),
      "Full blood count",
      NOW,
    );
    expect(s.flag).toBe("old");
    expect(s.minutesLate).toBe(10);
    expect(s.chase).toBe("lab");
    expect(s.line).toBe(
      "Your sample needs to be taken again. Please go back to the lab. It is taking longer than usual. We are checking with the lab.",
    );
  });

  it("a collected sample runs on the test's turnaround time from collection, with time left in the line", () => {
    const s = computeStatus(
      facts({ step: "sample_collected", stepEnteredAt: minsAgo(20), sampleCollectedAt: minsAgo(20), tatMinutes: 60 }),
      "Full blood count",
      NOW,
    );
    expect(s.flag).toBe("ok");
    expect(s.chase).toBe("lab");
    expect(s.expectedReadyAt).toEqual(new Date(NOW.getTime() + 40 * 60_000));
    expect(s.line).toBe("Your sample has been taken. The result should be ready in about 40 min.");
  });

  it("in analysis shares the clock from sample collection, not from entering the step", () => {
    const s = computeStatus(
      facts({ step: "in_analysis", stepEnteredAt: minsAgo(10), sampleCollectedAt: minsAgo(25), tatMinutes: 150 }),
      "Liver function tests",
      NOW,
    );
    expect(s.minutesInStep).toBe(10);
    expect(s.flag).toBe("ok");
    expect(s.line).toBe("Your sample is being tested in the lab. Ready in about 2 h 5 min.");
  });

  it("Baraka's FBC: in analysis 1 h 25 min against a 1 h turnaround is old by 25 min", () => {
    const s = computeStatus(
      facts({ step: "in_analysis", stepEnteredAt: minsAgo(85), sampleCollectedAt: minsAgo(85), tatMinutes: 60 }),
      "Full blood count",
      NOW,
    );
    expect(s.minutesInStep).toBe(85);
    expect(s.flag).toBe("old");
    expect(s.minutesLate).toBe(25);
    expect(s.chase).toBe("lab");
    expect(s.expectedReadyAt).toEqual(minsAgo(25));
    expect(s.line).toBe(
      "Your sample is being tested in the lab. Ready in about a few minutes. It is taking longer than usual. We are checking with the lab.",
    );
  });

  it("before collection, expected ready = now + the rest of the pre-collection clocks + turnaround", () => {
    // ordered 10 min ago: 20 min left to pay, 30 min to collect, 60 min to analyse
    const ordered = computeStatus(facts({ stepEnteredAt: minsAgo(10) }), "FBC", NOW);
    expect(ordered.expectedReadyAt).toEqual(new Date(NOW.getTime() + 110 * 60_000));
    // paid 10 min ago: 20 min left to collect, 60 min to analyse
    const paid = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(10) }), "FBC", NOW);
    expect(paid.expectedReadyAt).toEqual(new Date(NOW.getTime() + 80 * 60_000));
    // paid and already over its clock: no remaining pre-collection time
    const late = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(50) }), "FBC", NOW);
    expect(late.expectedReadyAt).toEqual(new Date(NOW.getTime() + 60 * 60_000));
  });

  it("verified is transient: no clock, no expected time, chases the lab", () => {
    const s = computeStatus(facts({ step: "verified", stepEnteredAt: minsAgo(500) }), "FBC", NOW);
    expect(s.flag).toBe("ok");
    expect(s.expectedReadyAt).toBeNull();
    expect(s.chase).toBe("lab");
    expect(s.line).toBe("Your result has been checked and is going to your doctor.");
  });

  it("a routine result with the doctor is old after 24 h and chases the doctor", () => {
    const ok = computeStatus(facts({ step: "released_to_doctor", stepEnteredAt: minsAgo(23 * 60) }), "FBC", NOW);
    expect(ok.flag).toBe("ok");
    expect(ok.line).toBe("Your result is with your doctor, who will share it with you.");
    const old = computeStatus(facts({ step: "released_to_doctor", stepEnteredAt: minsAgo(25 * 60) }), "FBC", NOW);
    expect(old.flag).toBe("old");
    expect(old.minutesLate).toBe(60);
    expect(old.chase).toBe("doctor");
    expect(old.expectedReadyAt).toBeNull();
    expect(old.line).toBe(
      "Your result is with your doctor, who will share it with you. It is taking longer than usual. We are checking with the doctor.",
    );
  });

  it("a sensitive result waiting for release after 24 h is old for the doctor only (D39)", () => {
    const f = facts({ step: "released_to_doctor", stepEnteredAt: minsAgo(25 * 60), sensitive: true });
    expect(computeStatus(f, "HIV test", NOW).flag).toBe("ok");
    expect(computeStatus(f, "HIV test", NOW, "receptionist").flag).toBe("ok");
    expect(computeStatus(f, "HIV test", NOW, "patient").line).toBe(
      "Your result is with your doctor, who will share it with you.",
    );
    const forDoctor = computeStatus(f, "HIV test", NOW, "doctor");
    expect(forDoctor.flag).toBe("old");
    expect(forDoctor.minutesLate).toBe(60);
  });

  it("released to patient and cancelled have no clock and nobody to chase", () => {
    const released = computeStatus(facts({ step: "released_to_patient", stepEnteredAt: minsAgo(9999) }), "FBC", NOW);
    expect(released).toMatchObject({ flag: "ok", chase: null, expectedReadyAt: null });
    expect(released.line).toBe("Your result is ready. You can see it on your phone in Nimmi.");
    const cancelled = computeStatus(facts({ step: "cancelled", stepEnteredAt: minsAgo(9999) }), "FBC", NOW);
    expect(cancelled).toMatchObject({ flag: "ok", chase: null, expectedReadyAt: null });
    expect(cancelled.line).toBe("This test was cancelled. Please ask your doctor if you have questions.");
  });

  describe("missing", () => {
    const ended = { type: "outpatient" as const, endedAt: minsAgo(5) };

    it("an outpatient test still at Paid when the visit ended is missing, beats old, and chases reception", () => {
      const s = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(210), visit: ended }), "Urinalysis", NOW);
      expect(s.flag).toBe("missing");
      expect(s.minutesLate).toBeNull();
      expect(s.expectedReadyAt).toBeNull();
      expect(s.chase).toBe("reception");
      expect(s.line).toBe(
        "Your Urinalysis is paid. Please go to the lab to give your sample. Please see reception about this test.",
      );
    });

    it("an outpatient test never paid when the visit ended is missing", () => {
      expect(computeStatus(facts({ visit: ended }), "FBC", NOW).flag).toBe("missing");
    });

    it("an open outpatient visit is never missing, only old", () => {
      const s = computeStatus(facts({ step: "paid", stepEnteredAt: minsAgo(30 * 60), createdAt: minsAgo(30 * 60) }), "FBC", NOW);
      expect(s.flag).toBe("old");
    });

    it("a sent-back test that is never retaken counts as missing (D38)", () => {
      expect(computeStatus(facts({ step: "sent_back", visit: ended }), "FBC", NOW).flag).toBe("missing");
    });

    it("inpatient and emergency tests go missing 24 h after ordering, even with the visit open", () => {
      for (const type of ["inpatient", "emergency"] as const) {
        const visit = { type, endedAt: null };
        expect(computeStatus(facts({ step: "paid", createdAt: minsAgo(23 * 60), visit }), "FBC", NOW).flag).toBe("ok");
        expect(computeStatus(facts({ step: "paid", createdAt: minsAgo(25 * 60), visit }), "FBC", NOW).flag).toBe("missing");
      }
    });

    it("cancelled tests and tests past Paid are never missing", () => {
      expect(computeStatus(facts({ step: "cancelled", visit: ended }), "FBC", NOW).flag).toBe("ok");
      const collected = facts({ step: "in_analysis", sampleCollectedAt: minsAgo(10), visit: ended });
      expect(computeStatus(collected, "FBC", NOW).flag).toBe("ok");
    });
  });
});
