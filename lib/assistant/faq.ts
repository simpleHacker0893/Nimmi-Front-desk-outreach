import type { Role } from "../policy";

// Suggested questions in Ask Nimmi. "ask" goes to the guarded assistant; "help" is a fixed how-to answer
// shown without any model call, so it can't drift from how the app works.
export type Faq = { kind: "ask"; question: string; answer?: undefined } | { kind: "help"; question: string; answer: string };

const ask = (question: string): Faq => ({ kind: "ask", question });
const help = (question: string, answer: string): Faq => ({ kind: "help", question, answer });

const FAQ: Record<Role, Faq[]> = {
  receptionist: [
    ask("What is old or missing today?"),
    ask("Where is Baraka Otieno's full blood count?"),
    help("How do I find a patient quickly?", "Use the search at the top of the sidebar. Type a name, phone number, ID number or patient code. If several people match, pick the right one by age."),
    help("A patient says their result is late. What do I say?", "Open the patient and read out the status line. If the test is marked Old, say the hospital is already checking with the lab or the doctor. Don't promise a new time."),
    help("Can I give a patient their result?", "No. Results go to the doctor first. The doctor releases them to the patient's phone, and the patient opens them with a one-time code. You can confirm that a result has been released."),
    help("Why does a row say Confidential test?", "Some tests, such as HIV, are confidential. Only the patient's care team sees the test name. You still see where it is."),
  ],
  nurse: [
    ask("What is old or missing today?"),
    ask("Show my patients' tests"),
    ask("Draft an update for Baraka Otieno's family"),
    help("How do I mark a sample collected?", "Open Collect samples, find the patient and choose Collect. Check the name and age against the sample label first."),
    help("The lab sent a sample back. What now?", "It appears in Sent back with the lab's reason, for example haemolysed. Collect a new sample and mark it collected again."),
    help("Why can't I see some results?", "You see results only for the patients assigned to you. For anyone else you see where the test is, not what it shows."),
  ],
  doctor: [
    ask("Which of my patients have new results?"),
    ask("Show all my patients' tests"),
    help("How do I release a result to the patient?", "Open New results, review the result and choose Release to patient. The patient gets a message and opens it with a one-time code."),
    help("Why do I release confidential results myself?", "Confidential tests such as HIV are never sent automatically. You release them after talking with the patient. They are flagged if they wait more than 24 hours."),
    help("A result looks wrong. What should I do?", "Don't release it. Call the lab and ask for a recheck or a new sample."),
  ],
  lab_technician: [
    help("How do I record and verify a result?", "Pick the test in Bench queue and record the value. A colleague checks it in To verify. A test can't be verified until a value is recorded."),
    help("When should I send a sample back?", "When it is haemolysed, clotted, too small, unlabelled or mislabelled. Choose Send back and give the reason. The nurse sees it straight away."),
    help("What does Old mean?", "The test has taken longer than its usual turnaround time. Old tests move to the top of your queue."),
    help("Why can't I see the patient's phone number?", "The lab works from the patient code and the test. Contact details stay with the front desk and the care team."),
  ],
  accounts_officer: [
    help("How do I mark a test paid?", "Open Waiting for payment, choose Mark paid and pick M-Pesa, cash, SHA or insurance."),
    help("A patient has paid but the test hasn't moved.", "Check Paid today. If the payment is there, the sample still needs collecting. Let the nurse know."),
    help("Why can't I see results?", "Finance sees prices and payment status only, never results. That protects patient privacy."),
    help("Where do I see today's payments?", "Open Paid today. It lists every test marked paid today and how it was paid."),
  ],
  pharmacist: [
    help("How do I dispense from the pharmacy queue?", "Open Pharmacy queue and choose Start when you begin preparing it. Check the patient's name, patient code and age with them, hand the items over, then choose Dispensed. The patient sees when they collected it."),
    help("What do I do when something is out of stock?", "Choose Can't dispense and give the reason, for example out of stock. It goes back to the doctor, who decides what to give instead, and the patient is not charged for it."),
    help("Why can't I see the patient's results?", "The pharmacy sees only what it is sent to hand over: the items, the patient's name, code, age and sex, and the doctor who sent it. Results, the doctor's notes and nursing notes stay with the care team."),
    help("Where do I see what was handed over today?", "Open Dispensed today. It lists everything handed over today, and anything sent back to the doctor."),
  ],
  patient: [
    ask("Where are my tests?"),
    ask("Is my result ready?"),
    ask("Matokeo yangu ya damu yako tayari?"),
    help("How do I open my result?", "When your doctor releases a result, choose See result and enter the one-time code sent to your phone."),
    help("Why is my test taking long?", "Some tests take longer, and sometimes a new sample is needed. If a test says Old, the hospital is already checking on it."),
    help("Can Nimmi explain my result?", "No. Your doctor will explain what your result means and what happens next."),
    help("Who can see my results?", "Only your doctor and the nurses caring for you. Reception and finance see where a test is, never what it shows. Every look at your record is logged."),
  ],
};

export const faqFor = (role: Role | null): Faq[] => (role ? FAQ[role] : []);
