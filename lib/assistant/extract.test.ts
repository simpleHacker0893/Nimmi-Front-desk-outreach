import { describe, expect, it, vi } from "vitest";
import { extractFields } from "./extract";
import { modelConfig, type Message } from "./models";

const cfg = modelConfig({ NVIDIA_API_KEY: "test-key" });
const replying = (reply: unknown) => vi.fn(async (_: Message[]) => (typeof reply === "string" ? reply : JSON.stringify(reply)));

describe("extractFields: triage", () => {
  const said = "Fever and cough for 3 days. Temperature 38.5, BP 130 over 85, pulse 96, oxygen 97, weight 70 kg.";

  it("fills the complaint and vitals the nurse said", async () => {
    const ask = replying({ complaint: "Fever and cough for 3 days", temperatureC: 38.5, systolic: 130, diastolic: 85, pulse: 96, spo2: 97, weightKg: 70 });
    const fill = await extractFields("triage", said, cfg, ask);
    expect(fill).toEqual({
      fields: { complaint: "Fever and cough for 3 days", temperatureC: "38.5", systolic: "130", diastolic: "85", pulse: "96", spo2: "97", weightKg: "70" },
      lines: [],
      missed: [],
      fallback: false,
    });
  });

  it("tells the model to extract only what was said, as strict JSON, in the language spoken", async () => {
    const ask = replying({});
    await extractFields("triage", said, cfg, ask);
    const [system, user] = ask.mock.calls[0][0];
    expect(system.content).toMatch(/only what was said/i);
    expect(system.content).toMatch(/never invent/i);
    expect(system.content).toMatch(/JSON/);
    expect(system.content).toMatch(/same language/i);
    expect(user.content).toContain(said);
  });

  it("understands Kiswahili and keeps the complaint in Kiswahili", async () => {
    const kiswahili = "Ana homa na kikohozi kwa siku tatu. Joto 38.5, presha 130 juu ya 85, mapigo 96, oksijeni 97.";
    const ask = replying({ complaint: "Ana homa na kikohozi kwa siku tatu", temperatureC: 38.5, systolic: 130, diastolic: 85, pulse: 96, spo2: 97 });
    const fill = await extractFields("triage", kiswahili, cfg, ask);
    expect(fill.fields).toEqual({ complaint: "Ana homa na kikohozi kwa siku tatu", temperatureC: "38.5", systolic: "130", diastolic: "85", pulse: "96", spo2: "97" });
    expect(fill.missed).toEqual([]);
  });

  it("accepts a decimal comma as spoken in Kiswahili", async () => {
    const fill = await extractFields("triage", "Joto 38,5", cfg, replying({ temperatureC: 38.5 }));
    expect(fill.fields.temperatureC).toBe("38.5");
  });

  it("reads a vital the model wrote with a decimal comma", async () => {
    const fill = await extractFields("triage", "Joto 38,5", cfg, replying({ temperatureC: "38,5" }));
    expect(fill.fields.temperatureC).toBe("38.5");
  });

  it("drops a number that was never said, and lists it", async () => {
    const fill = await extractFields("triage", "Headache. Pulse 96.", cfg, replying({ complaint: "Headache", pulse: 110 }));
    expect(fill.fields).toEqual({ complaint: "Headache" });
    expect(fill.missed).toEqual(["Pulse"]);
  });

  it("drops a value outside the form's range, and lists it", async () => {
    const fill = await extractFields("triage", "Oxygen 150", cfg, replying({ spo2: 150 }));
    expect(fill.fields).toEqual({});
    expect(fill.missed).toEqual(["Oxygen saturation"]);
  });

  it("ignores fields the form doesn't have", async () => {
    const fill = await extractFields("triage", "Cough", cfg, replying({ complaint: "Cough", diagnosis: "Pneumonia", category: "emergency" }));
    expect(fill.fields).toEqual({ complaint: "Cough" });
  });

  it("reads JSON wrapped in a code fence", async () => {
    const fill = await extractFields("triage", "Cough", cfg, replying('```json\n{"complaint": "Cough"}\n```'));
    expect(fill.fields).toEqual({ complaint: "Cough" });
  });

  it("puts the words in the complaint when the reply can't be read", async () => {
    const fill = await extractFields("triage", "Cough since Monday", cfg, replying("Sorry, I can't help."));
    expect(fill).toMatchObject({ fields: { complaint: "Cough since Monday" }, fallback: true });
  });

  it("puts the words in the complaint, without calling a model, when no NVIDIA key is set", async () => {
    const ask = replying({});
    const fill = await extractFields("triage", "Cough since Monday", modelConfig({}), ask);
    expect(ask).not.toHaveBeenCalled();
    expect(fill).toEqual({ fields: { complaint: "Cough since Monday" }, lines: [], missed: [], fallback: true });
  });

  it("falls back the same way when the model call fails", async () => {
    const ask = vi.fn(async () => { throw new Error("NVIDIA API 503"); });
    expect((await extractFields("triage", "Cough", cfg, ask)).fallback).toBe(true);
  });
});

describe("extractFields: shift note", () => {
  it("fills the note and vitals; without a key the words become the note", async () => {
    const said = "Slept well, pain 2 out of 10. Temperature 37.1, pulse 80.";
    const fill = await extractFields("nursing_note", said, cfg, replying({ note: "Slept well, pain 2 out of 10.", temperatureC: 37.1, pulse: 80 }));
    expect(fill.fields).toEqual({ note: "Slept well, pain 2 out of 10.", temperatureC: "37.1", pulse: "80" });
    expect((await extractFields("nursing_note", said, modelConfig({}))).fields).toEqual({ note: said });
  });
});

describe("extractFields: doctor report", () => {
  it("fills the patient summary and the clinical note", async () => {
    const said = "For the patient: your blood count is normal. Clinical note: FBC within range, no action.";
    const fill = await extractFields("doctor_report", said, cfg, replying({ patientSummary: "Your blood count is normal.", clinicalNote: "FBC within range, no action." }));
    expect(fill.fields).toEqual({ patientSummary: "Your blood count is normal.", clinicalNote: "FBC within range, no action." });
  });

  it("drops a text field with a number that was not said", async () => {
    const fill = await extractFields("doctor_report", "Haemoglobin is low.", cfg, replying({ patientSummary: "Your haemoglobin is 9.", clinicalNote: "Hb low." }));
    expect(fill.fields).toEqual({ clinicalNote: "Hb low." });
    expect(fill.missed).toEqual(["Summary for the patient"]);
  });

  it("puts the words in the clinical note when no key is set", async () => {
    expect((await extractFields("doctor_report", "Hb low, start iron.", modelConfig({}))).fields).toEqual({ clinicalNote: "Hb low, start iron." });
  });
});

describe("extractFields: prescription", () => {
  const said = "Amoxicillin 500 mg, one capsule three times a day for 5 days, after food. And Panadol Extra.";

  it("fills formulary medicines, names them as the formulary does, and lists the rest", async () => {
    const ask = replying({
      lines: [
        { drug: "amoxicillin", dose: "one capsule", frequency: "three times a day", duration: "5 days", instructions: "Take after food." },
        { drug: "Panadol Extra", dose: "", frequency: "", duration: "", instructions: "" },
      ],
    });
    const fill = await extractFields("prescription", said, cfg, ask);
    expect(fill.lines).toEqual([{ drug: "Amoxicillin", dose: "one capsule", frequency: "three times a day", duration: "5 days", instructions: "Take after food." }]);
    expect(fill.missed).toEqual(["Panadol Extra (not in the formulary)"]);
  });

  it("lists what a medicine still needs", async () => {
    const fill = await extractFields("prescription", "Paracetamol for 3 days", cfg, replying({ lines: [{ drug: "Paracetamol", duration: "3 days" }] }));
    expect(fill.lines).toEqual([{ drug: "Paracetamol", dose: "", frequency: "", duration: "3 days", instructions: "" }]);
    expect(fill.missed).toEqual(["Paracetamol: dose, how often, instructions"]);
  });

  it("drops a duration the doctor never said", async () => {
    const fill = await extractFields("prescription", "Paracetamol one tablet", cfg, replying({ lines: [{ drug: "Paracetamol", dose: "one tablet", duration: "7 days" }] }));
    expect(fill.lines[0]).toMatchObject({ dose: "one tablet", duration: "" });
  });

  it("fills nothing without a key", async () => {
    expect(await extractFields("prescription", said, modelConfig({}))).toEqual({ fields: {}, lines: [], missed: [], fallback: true });
  });
});

describe("extractFields: registration", () => {
  it("fills name, phone, date of birth and sex", async () => {
    const said = "Wanjiku Kamau, phone 0712 345 678, born 12 March 1990, female.";
    const fill = await extractFields("registration", said, cfg, replying({ name: "Wanjiku Kamau", phone: "0712345678", dateOfBirth: "1990-03-12", sex: "female" }));
    expect(fill.fields).toEqual({ name: "Wanjiku Kamau", phone: "0712345678", dateOfBirth: "1990-03-12", sex: "female" });
  });

  it("drops a name, phone number or birth year that was not said", async () => {
    const said = "Otieno, phone 0712 345 678, aged 40";
    const fill = await extractFields("registration", said, cfg, replying({ name: "Otieno Ouma", phone: "0712345679", dateOfBirth: "1985-01-01", ageYears: 40, sex: "boy" }));
    expect(fill.fields).toEqual({ ageYears: "40" });
    expect(fill.missed).toEqual(["Full name", "Mobile number", "Date of birth", "Sex"]);
  });
});
