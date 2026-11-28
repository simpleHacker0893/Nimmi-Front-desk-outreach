import { ChevronDown, EyeOff, FileLock2, MessageSquareQuote, ScrollText } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { DemoCardList, DemoCards } from "@/app/(public)/_landing/demo-cards";
import { DOTS, HeroArt, Pulse } from "@/app/(public)/_landing/hero-art";
import { PilotForm } from "@/app/(public)/_landing/pilot-form";
import { SiteHeader } from "@/app/(public)/_landing/site-header";
import { SiteFooter } from "@/app/(public)/_landing/site-footer";
import { FlagBadge, MAIN_STEPS, STEP_META } from "@/components/status-badge";
import { StepTracker } from "@/components/step-tracker";
import { WelcomeToast } from "@/components/welcome-toast";
import { readViewer } from "@/lib/access";
import { homeFor } from "@/lib/policy";

// Signed-in staff can still read the landing page (the logo always leads here), with a way back to work.
async function SignedInRedirect() {
  const viewer = await readViewer();
  if (!viewer) return null;
  const home = homeFor(viewer.role);
  if (!home) return <WelcomeToast />;
  return (
    <Link
      href={home}
      className="fixed right-4 bottom-4 z-30 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 font-bold text-accent-ink shadow-[var(--gnh-shadow-brand)]"
    >
      Open my dashboard <span aria-hidden>→</span>
    </Link>
  );
}

const WHO_MOVES: Record<(typeof MAIN_STEPS)[number], string> = {
  ordered: "The doctor orders the test.",
  paid: "Accounts confirms payment: cash, M-Pesa, insurance or SHA.",
  sample_collected: "A nurse or the lab takes the sample.",
  in_analysis: "The lab runs the test.",
  verified: "A lab technician checks the value.",
  released_to_doctor: "The doctor reads the result.",
  released_to_patient: "The doctor releases it to the patient's phone.",
};

const ROLES = [
  { role: "Reception", helps: "Answers “where’s my result?” at a busy desk in seconds, from a name, phone number or patient code." },
  { role: "Nurse", helps: "Collects samples, follows assigned patients, and covers the desk when it is busy." },
  { role: "Doctor", helps: "Orders tests, sees new results for their own patients first, and releases them to the patient." },
  { role: "Lab", helps: "Works the bench queue, records and verifies values, and sends back samples that can't be tested." },
  { role: "Accounts", helps: "Clears payment so a test can go ahead, without ever seeing a result." },
  { role: "Patient", helps: "Follows each test on their own phone, and sees the value once their doctor releases it." },
];

const ACCESS = [
  { role: "Reception", step: "Yes", value: "Never" },
  { role: "Accounts", step: "Payment only", value: "Never. Sees the test name and price." },
  { role: "Nurse", step: "Yes", value: "Only for patients assigned to them" },
  { role: "Doctor", step: "Own patients", value: "Own patients" },
  { role: "Lab", step: "Tests on the bench", value: "To record and verify them" },
  { role: "Patient", step: "Own tests", value: "After the doctor releases them" },
];

// Nimmi has no real users yet (PRODUCT.md: no invented testimonials), so these are labelled design scenarios.
const SCENARIOS = [
  {
    who: "Wanjiru, reception",
    story:
      "A mother asks about her son's blood test. Wanjiru types the patient code from his card and sees In analysis, 25 minutes over. She tells her the lab is on it, without picking up the phone.",
  },
  {
    who: "Dr Kamau, doctor",
    story:
      "Between patients, Dr Kamau opens New results, reads Baraka's full blood count, and releases it to him with one confirmation.",
  },
  {
    who: "Baraka, patient",
    story:
      "In the waiting area Baraka checks his phone. His test says With doctor, so he waits for his name instead of queueing at reception.",
  },
];

const FAQ = [
  { q: "Is this real patient data?", a: "No. Every patient, test and result on this site is synthetic. Nimmi has no real users yet." },
  {
    q: "Who can see my result?",
    a: "Your doctor and the care team assigned to you, the lab while it records and verifies it, and you once your doctor releases it. Reception and accounts only see the step.",
  },
  {
    q: "How does a patient start?",
    a: "Sign in with your phone or email, then link your record with the patient code on your card and the last 4 digits of the phone number you gave the hospital.",
  },
  { q: "Do patients need to install an app?", a: "No. Nimmi opens in the phone's browser and is built to stay light on slow mobile data." },
  { q: "Are real text messages sent?", a: "Not in this demo. The one-time code that opens a result is shown on screen instead." },
  { q: "Which languages does it use?", a: "English for now. A Kiswahili voice assistant is planned." },
];

const WRAP = "mx-auto max-w-5xl px-4 sm:px-6";

function Section({ id, title, intro, tone, children }: { id: string; title: string; intro?: string; tone?: "raised" | "sunken"; children: ReactNode }) {
  const band = tone === "raised" ? "border-y border-line bg-raised" : tone === "sunken" ? "border-y border-line bg-sunken" : "";
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-20 ${band}`}>
      <div className={`${WRAP} py-16`}>
        <h2 id={`${id}-title`} className="text-3xl font-bold tracking-tight text-balance">{title}</h2>
        {intro && <p className="mt-3 max-w-[65ch] text-muted text-pretty">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Suspense>
        <SignedInRedirect />
      </Suspense>

      <SiteHeader />

      <main id="main" className="flex-1">
        <section className="bg-raised">
          <div className={`${WRAP} grid grid-cols-1 items-center gap-y-10 py-12 md:grid-cols-12 md:gap-x-8 md:py-20`}>
            <div className="md:col-span-7">
              <p className="flex items-center gap-3 font-bold text-ink">
                The question at every front desk
                <Pulse gradient className="h-6 w-12 shrink-0 sm:w-28" />
              </p>
              <h1 className="mt-4 text-5xl leading-[1] font-extrabold tracking-tight text-balance text-accent lg:text-7xl">
                Where&apos;s my result?
              </h1>
              <p className="mt-6 max-w-[40ch] text-lg text-ink text-pretty sm:text-xl">
                Nimmi tracks every lab test at Guru Nanak Hospital, from the doctor&apos;s order to the patient&apos;s
                phone, and flags tests that stall.
              </p>
              <div className="mt-8 grid gap-3 sm:flex">
                <Link href="/demo" className="inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-7 text-lg font-bold text-accent-ink shadow-[var(--gnh-shadow-brand)] hover:bg-accent-strong">
                  Try the demo
                </Link>
                <a href="#how" className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-accent px-7 text-lg font-bold text-accent hover:bg-accent-soft">
                  How it works
                </a>
              </div>
            </div>

            {/* Soft grey curve with a faint dot texture. Greyscale object, so the current step is the one colour point. */}
            <div className="mx-auto flex w-full max-w-[360px] items-center gap-4 rounded-3xl bg-sunken p-5 sm:p-6 md:col-span-5 md:max-w-none" style={DOTS}>
              <HeroArt />
              <figure className="min-w-0 flex-1 rounded-2xl border border-line bg-raised p-4 shadow-[var(--gnh-shadow-brand)]">
                <p className="font-bold">Full blood count</p>
                <p className="text-sm text-muted">Baraka Otieno, 34</p>
                <div className="mt-3 text-sm">
                  <StepTracker current="in_analysis" orientation="vertical" />
                </div>
                <figcaption className="mt-3 border-t border-line pt-2 text-xs text-muted">Example, synthetic data.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <Section id="desk" title="What changes at the desk">
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-bold">Today</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
                <li>Patients queue at reception to ask if their result is ready.</li>
                <li>Reception phones the lab, and the lab looks through the bench.</li>
                <li>A test that stalled stays unnoticed until a patient complains.</li>
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-bold">With Nimmi</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
                <li>Reception searches a name, phone or patient code and reads the step.</li>
                <li>Patients follow their own tests on their phone.</li>
                <li>Old and missing tests are listed for staff, without anyone asking.</li>
              </ul>
            </div>
          </div>
        </Section>

        <Section
          id="how"
          tone="raised"
          title="How it works: seven steps, one answer"
          intro="Each test moves through the same steps. Whoever does the work moves the test, so the step is always current."
        >
          <ol className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {MAIN_STEPS.map((step, i) => {
              const { label, Icon } = STEP_META[step];
              return (
                <li key={step} className="flex gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <div>
                    <p className="font-bold">
                      <span className="sr-only">Step {i + 1}: </span>
                      {label}
                    </p>
                    <p className="text-muted">{WHO_MOVES[step]}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <h3 className="mt-12 text-xl font-bold">Stuck tests come to you</h3>
          <dl className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <dt><FlagBadge flag="old" /></dt>
              <dd className="mt-2 max-w-[50ch] text-muted">The test has been in its step longer than its usual turnaround time.</dd>
            </div>
            <div>
              <dt><FlagBadge flag="missing" /></dt>
              <dd className="mt-2 max-w-[50ch] text-muted">
                The test was ordered but never got past Paid by the end of the visit, or within 24 hours for an admitted patient.
              </dd>
            </div>
          </dl>
        </Section>

        <Section id="roles" title="Who it helps" intro="Every role gets its own screen, opened on the question that role is asked most.">
          <dl className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-2">
            {ROLES.map((r) => (
              <div key={r.role} className="border-t border-line pt-4">
                <dt className="font-bold">{r.role}</dt>
                <dd className="mt-1 text-muted">{r.helps}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section
          id="privacy"
          tone="raised"
          title="Privacy by design: status for many, values for few"
          intro="Knowing where a test is helps many people. The result itself belongs to the patient and their care team."
        >
          <div className="mt-8 overflow-hidden rounded-lg border border-line bg-raised">
            <table className="w-full text-left text-sm sm:text-base">
              <caption className="sr-only">Who sees a test&apos;s step and who sees its value</caption>
              <thead className="bg-sunken">
                <tr>
                  <th scope="col" className="px-3 py-3 align-top sm:px-4">Role</th>
                  <th scope="col" className="px-3 py-3 align-top sm:px-4">Sees the step</th>
                  <th scope="col" className="px-3 py-3 align-top sm:px-4">Sees the value</th>
                </tr>
              </thead>
              <tbody>
                {ACCESS.map((r) => (
                  <tr key={r.role} className="border-t border-line">
                    <th scope="row" className="px-3 py-3 align-top sm:px-4">{r.role}</th>
                    <td className="px-3 py-3 align-top sm:px-4">{r.step}</td>
                    <td className="px-3 py-3 align-top sm:px-4">{r.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            <li className="flex gap-3">
              <ScrollText aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" />
              <p><strong>Every view is logged.</strong> <span className="text-muted">Who opened what, and when, including attempts that were refused.</span></p>
            </li>
            <li className="flex gap-3">
              <FileLock2 aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" />
              <p><strong>No admin can read results.</strong> <span className="text-muted">There is no role above the access rules.</span></p>
            </li>
            <li className="flex gap-3">
              <EyeOff aria-hidden className="mt-0.5 size-6 shrink-0 text-accent" />
              <p><strong>Sensitive tests stay private.</strong> <span className="text-muted">Outside the care team they show only as &ldquo;Confidential test&rdquo;.</span></p>
            </li>
          </ul>
        </Section>

        <Section
          id="scenarios"
          title="Illustrative scenarios from the Guru Nanak pilot design"
          intro="Nimmi has no real users yet. These are the moments it is designed for, not quotes from real people."
        >
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {SCENARIOS.map((s) => (
              <li key={s.who} className="flex flex-col rounded-lg border border-line bg-raised p-5">
                <p className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line-strong/50 bg-sunken px-2.5 py-0.5 text-sm font-bold text-muted">
                  <MessageSquareQuote aria-hidden className="size-4" />
                  Scenario — not a real quote
                </p>
                <p className="mt-4 flex-1 text-pretty">{s.story}</p>
                <p className="mt-4 font-bold">{s.who}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-muted">Pilot feedback will appear here.</p>
        </Section>

        <Section
          id="demo"
          tone="sunken"
          title="Try the demo"
          intro="Pick a role to sign in as its demo account and land on that role's own screen. All patients and results are synthetic."
        >
          <Suspense fallback={<DemoCardList enabled={false} loading />}>
            <DemoCards searchParams={searchParams} />
          </Suspense>
        </Section>

        <Section id="faq" title="Questions">
          <div className="mt-8 divide-y divide-line border-y border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="max-w-[65ch] pb-5 text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        <Section id="hospitals" tone="raised" title="For hospitals: bring Nimmi to yours">
          <div className="mt-3 grid gap-10 md:grid-cols-[1fr_1.4fr]">
            <div>
              <p className="max-w-[45ch] text-muted">
                Nimmi runs at Guru Nanak Hospital first. Setting it up for other hospitals is on our roadmap. Leave a
                contact and we will call you about a pilot.
              </p>
              <p className="mt-3 max-w-[45ch] text-sm text-muted">We only ask for a contact. Please don&apos;t send patient details.</p>
            </div>
            <PilotForm />
          </div>
        </Section>
      </main>

      <SiteFooter />
    </>
  );
}
