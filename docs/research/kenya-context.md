# Nimmi: Kenya Context Research

Compiled 2026-11-28 to inform the design of Nimmi, an AI front-desk and outreach assistant for Kenyan hospitals. Confidence flags: **[verified]** means checked against a primary or official source or a live dataset page. **[secondary]** means news, blogs or vendor pages. **[uncertain]** means conflicting sources or none found.

---

## 1. Patient flow and triage

### KEPH levels of care
| Level | Facility | Who runs it |
|---|---|---|
| 1 | Community health units (CHPs, formerly CHVs) | County |
| 2 | Dispensaries, private clinics | County |
| 3 | Health centres | County |
| 4 | Sub-county hospitals, nursing homes | County |
| 5 | County referral and teaching hospitals | County |
| 6 | National referral hospitals (KNH, MTRH, etc.) | National |

- Sources: [Wikipedia: Healthcare in Kenya](https://en.wikipedia.org/wiki/Healthcare_in_Kenya), [Nation explainer](https://nation.africa/kenya/health/which-hospital-should-you-go-to-a-guide-to-kenya-s-six-levels-of-care-5651476), [MoH referral guideline (MEASURE Evaluation)](https://www.measureevaluation.org/pima/referral-systems/referral-guideline-insert), [Kenya Health Sector Referral Strategy 2014–2018](https://medbox.org/dl/5e148832db60a2044c2d4dff). [secondary/verified]
- Patients often skip lower levels and go straight to Level 4–6 even for simple illness ([MEASURE baseline](https://measureevaluation.cpc.unc.edu/pima/baseline-assessments/07rssbaselineassessment_rev.pdf)). This makes "general vs specialist" routing and redirection to the right level a real need for Nimmi.

### Typical outpatient flow (Level 4–6)
Registration/records (new or returning patient, file or MRN, SHA eligibility) → payment or SHA authorisation → triage (vitals, nurse) → consultation (Clinical Officer or MO; specialist clinics run on booked days, usually after referral) → lab, imaging, pharmacy (each often with its own queue and payment point) → billing/cashier and SHA claim → exit, or admission (inpatient) or referral.
- At Level 2–3 the steps are compressed: a single nurse or Clinical Officer often does registration, triage and consultation, and the register is frequently paper (MOH 204A/B outpatient registers). **[uncertain: no single official flow document found. This flow is synthesised from practice literature.]**
- Waiting times are long. Babadogo HC (Nairobi) cut waits from about 6 h to 30–60 min by mapping client flow ([UMB CQI case](https://www.medschool.umaryland.edu/cqi/kenya/case-studies/decreasing-long-waiting-times-through-cqi/)). At Aga Khan Nairobi ED, 51% waited 31–60 min ([PMC12047815](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12047815/)). A Kisumu trial tested designated-time appointments ([PMC4499059](https://pmc.ncbi.nlm.nih.gov/articles/PMC4499059)).
- Since Aug 2025, SHA service authorisation at Level 4–6 uses **biometric verification** (or the Practice 360 app). OTP was dropped, and Level 2–3 onboarding was still in progress ([The Star](https://www.the-star.co.ke/news/2025-08-04-duale-drops-otp-sha-shifts-to-biometric-only-authorisation), [Citizen](https://citizen.digital/article/sha-will-no-longer-accept-otp-based-authorization-cs-duale-says-n367410)). This is a hard constraint on registration: Nimmi can pre-check eligibility, but authorisation needs the patient physically present.

### Triage standards
- **ETAT+ (paediatric)** is the WHO ETAT adapted by Kenya MoH and KEMRI-Wellcome, rolled out to provincial and district hospitals from 2007–2010. It sorts children into Emergency / Priority / Queue ([PMC3039658](https://pmc.ncbi.nlm.nih.gov/articles/PMC3039658), [Smart Triage comparison, PLOS Digital Health 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11293692)). [verified]
- **SATS (adult)**: Kenyatta National Hospital A&E adopted the South African Triage Scale in Nov 2014. Over-triage fell from 70.9% to 62.3%, sensitivity was 92.2% and specificity 37.7%. The authors noted that **no nationally accepted adult A&E triage system existed in Kenya** ([Wachira et al., IJEM 2019](https://intjem.biomedcentral.com/articles/10.1186/s12245-019-0221-3)). SATS uses a TEWS score plus discriminators, with colours Red/Orange/Yellow/Green/Blue. [verified]
- **"KETAT"**: no national standard under this name was found. **[uncertain]** There is a draft "Kenya Emergency FHIR IG" ([build.fhir.org](https://build.fhir.org/ig/IntelliSOFT-Consulting/Kenya-Emmergency-FHIR-IG/index.html)), which suggests emergency data standards are in progress.
- **Design implication:** a QR code issued at registration should carry only an opaque token, with no PHI. Triage acuity (ETAT+ for children, SATS/TEWS for adults) must be assigned by a nurse. Nimmi can pre-fill complaints and flag danger signs, but it should not assign the final acuity.

---

## 2. Patient identity and insurance

- **SHA / SHIF replaced NHIF.** The Social Health Insurance Act 2023 commenced on 22 Nov 2023 and SHA went live on **1 Oct 2024**. It has three funds: Primary Healthcare Fund (Level 2–4 primary care), SHIF (curative and specialist), and ECCIF (emergency, chronic and critical illness). The formal-sector contribution is 2.75% of gross pay, and all NHIF members had to re-register ([EY](https://www.ey.com/en_gl/technical/tax-alerts/kenya-s-enactment-of-new-laws-moves-towards-universal-health-cov), [The Star explainer](https://www.the-star.co.ke/news/realtime/2024-09-17-explainer-all-you-need-to-know-about-the-new-health-fund-to-replace-nhif)). [verified]
- **Client Registry (CR)** at [cr.dha.go.ke](https://cr.dha.go.ke/) is the national Master Patient Index, run by the Digital Health Agency (DHA). Registration is validated against IPRS, the population register. It issues a **CR ID**, which SHA uses as the patient identifier. Self-registration is through **Afya Yangu** ([afyayangu.go.ke](https://afyayangu.go.ke)) or sha.go.ke using National ID + phone; dependants (children) are added to the principal's account ([secondary guide](https://www.standardmedia.co.ke/health/features/article/2001507504/how-to-register-for-the-social-health-authority-sha)).
- **Eligibility API** ([Afyalink eligibility docs](https://afyalink.dha.go.ke/apidocs/eligibility), [HIE eligibility workflow](https://hie-docs.dha.go.ke/docs/claims/process/eligibility/eligibilityCheck)): it accepts identification types National ID, Alien ID, Mandate Number, Temporary ID, SHA Number, Refugee ID and ClientRegistry ID. DHA recommends passing the CR ID when you have it. Access requires a DHA-certified HMIS and a bearer token from DHA developer onboarding. [verified, docs exist]
- **Maisha Namba** is a lifelong Unique Personal Identifier (UPI) assigned at birth. It becomes the birth certificate number and, at death, the death certificate number. Under-18s use birth certificates; a 2026 rollout attaches UPIs at hospital birth notification and connects to SHA facilities ([BiometricUpdate May 2026](https://www.biometricupdate.com/202605/kenya-rolls-out-digital-birth-notification-system-tied-to-national-id-reforms), [June 2026](https://www.biometricupdate.com/202606/kenya-expands-digital-id-program-to-minors-through-health-sector-rollout), [Kenyans.co.ke FAQ](https://www.kenyans.co.ke/news/93031-10-most-asked-questions-maisha-namba)). **[secondary. How the Maisha Namba ↔ CR ID linkage works is unclear.]**
- **What Nimmi needs at registration:** an ID type and number (National ID, Maisha Namba/UPI, birth certificate number for children via the guardian, Alien or Refugee ID, passport); name, DOB, sex, phone, next of kin, county/sub-county. Then: lookup or create in the CR, get the CR ID, run the SHA eligibility check, then biometric authorisation at the point of service. Fallbacks for unidentified or emergency patients (Temporary ID) are needed, and emergency care must never be blocked on identity.

---

## 3. Regulation

- **Data Protection Act 2019** ([text](https://www.odpc.go.ke/wp-content/uploads/2024/02/TheDataProtectionAct__No24of2019.pdf)) classes health data as *sensitive personal data* (s.2). It covers grounds for processing sensitive data (s.44–45) and health data processed by or under a health professional with a duty of confidentiality (s.46). Other obligations: registration with the ODPC as controller or processor, DPIAs for high-risk processing (s.31), restrictions on cross-border transfer (s.48–50, plus 2021 Regulations), and rights in relation to automated decision-making (s.35). The ODPC issued a [Guidance Note on Processing of Health Data](https://www.odpc.go.ke/wp-content/uploads/2024/02/ODPC-Guidance-Note-on-Processing-of-Health-Data.pdf) (Dec 2023), which covers HMIS and mHealth apps, and a [registration guidance note](https://www.odpc.go.ke/wp-content/uploads/2024/02/ODPC-Guidance-Note-on-Registration-of-Data-Controllers-and-Data-Processors.pdf). [verified. Section numbers are from memory of the Act; verify before citing.]
- **Digital Health Act 2023** (No. 15 of 2023, commenced 2 Nov 2023, [Kenya Law](https://new.kenyalaw.org/akn/ke/act/2023/15/eng@2023-11-24)) created the **Digital Health Agency** as custodian of health data. It also set up a comprehensive integrated health information system, e-health app certification, and data-exchange rules.
- **Regulations (2025):** Digital Health (Data Exchange Component) Regulations, 2025 (LN 77, 11 Apr 2025); Health Information Management Procedures Regulations 2025; and use of e-health applications regulations (drafts: [data exchange](https://posts.kictanet.or.ke/wp-content/uploads/2024/12/FINAL-Digital-Health-Data-Exchange-Regulations-2024-19.11.2024-1.pdf), [e-health apps](https://posts.kictanet.or.ke/wp-content/uploads/2024/12/FINAL-Digital-Health-Use-of-e-Health-Applications-and-Technologies-Regulations-2024-19.11.2024-1.pdf), [HIM](https://posts.kictanet.or.ke/wp-content/uploads/2024/12/FINAL-Digital-Health-Health-Information-Management-Regulations-19.11.24-1.pdf)). Facilities **must use a DHA-certified digital health solution**, and an Enterprise Service Bus routes messages between certified systems. About 28 HMIS were reported as certified ([secondary](https://streamlinefeed.co.ke/news/digital-health-agency-pushes-certified-systems-onto-national-health-exchange)). SHA gave hospitals extra time to comply in Sept 2026 ([AllAfrica](https://allafrica.com/stories/202609010210.html)). **Implication: Nimmi either needs DHA certification itself or must sit behind a certified HMIS.**
- **Interoperability:** the HIE uses **HL7 FHIR R4**. Relevant references are the [HMIS–HIE integration guide](https://afyalink.dha.go.ke/hmis-sha-integration-guide), [SHA Claim Bundle](https://afyalink.dha.go.ke/apidocs/claim-bundle), [preauth guide](https://afyalink.dha.go.ke/sha-portal-api-integration), [Kenya eClaims FHIR IG (draft 0.1.0)](https://build.fhir.org/ig/IntelliSOFT-Consulting/Kenya-eClaims-FHIR-IG/), [Kenya Core FHIR IG](https://build.fhir.org/ig/IntelliSOFT-Consulting/Kenya-core-FHIR-IG/) and [FHIR packages for KE](https://packages.fhir.org/jurisdictions/KE). Aggregate reporting goes to **KHIS (DHIS2)** at the county and national level. **[uncertain: whether LN 77 names FHIR explicitly was not confirmed from the gazetted text.]**
- **Telemedicine and AI:** KMPDC licenses "virtual medical services" facilities: 20 provisional approvals were issued in 2020, then annual licences ([KMPDC](https://kmpdc.go.ke/?p=2036), [application form](https://kmpdc.go.ke/resources/Application%20for%20Registration%20as%20a%20Virtual%20Medical%20Services%20Provider.pdf), [draft e-health regulation](https://kmpdc.go.ke/resources/4.%20Draft%200%20-%20Electronic%20Health%20Regulation.pdf)). There is also MoH Tele-Mental Health Guidelines 2021 and [CIPIT analysis](https://cipit.strathmore.edu/the-emerging-practice-of-telemedicine-and-the-law-kenyas-stance/). **No Kenya-specific AI-in-health law was found [uncertain].** Kenya's National AI Strategy 2025 is non-binding. Keep Nimmi administrative and non-diagnostic (scheduling, routing, status lookup). Clinical classification should be clinician-confirmed, to avoid becoming a regulated medical device or a "virtual medical service". The Pharmacy and Poisons Board regulates software as a medical device. **[uncertain, verify]**

---

## 4. Existing systems in Kenyan hospitals

| System | Notes | Confidence |
|---|---|---|
| **KenyaEMR** (OpenMRS distribution, v3.x on OpenMRS 3) | MoH/PEPFAR-backed and dominant in public facilities. Started as HIV/TB/MCH, expanding to full facility EMR with SHA/HIE integration. Since 2019, KenyaEMR is the only government-supported HIV EMR. ([JMIR survey](https://medinform.jmir.org/2018/2/e22), [BMC 2019](https://bmcmedinformdecismak.biomedcentral.com/articles/10.1186/s12911-019-1005-7)) | verified (scope details: secondary) |
| **Funsoft HMIS** | Commercial HMIS used by many county referral hospitals (e.g., Nairobi and Kiambu counties). Passed the MoH EMR review in earlier evaluations. | secondary/uncertain |
| **AfyaEHMS** (OpenMRS-based) | First implemented in Machakos County. | secondary |
| **AfyaPro** | Only found as Philips mobile obstetric monitoring pilot (Kiambu), **not** a general HMIS. | verified |
| **Care / "Care Health"** | No reliable source found. | uncertain |
| Others mentioned in market/literature | IQCare (HIV), C-PAD, eHMIS by private vendors, Medbook, Oracle/Cerner at large private hospitals (Aga Khan, Nairobi Hospital), DHIS2/KHIS for aggregate reporting. SHA's own provider portal and **Practice 360** app handle claims and authorisation. | secondary |

- The 2019 public hospital survey found HMIS purchases were mainly for patient administration and billing. Lab and radiology systems are often standalone (LIS), so "where's my result?" usually means integrating with an LIS or HMIS lab module, not the EMR alone ([BMC 2019](https://bmcmedinformdecismak.biomedcentral.com/articles/10.1186/s12911-019-1005-7)).
- **Recommendation:** position Nimmi as a layer over a DHA-certified HMIS (KenyaEMR/OpenMRS FHIR module, Funsoft, etc.), using FHIR Patient, Appointment, Encounter and ServiceRequest/DiagnosticReport status. Use the HIE for the CR and eligibility checks.

---

## 5. Hugging Face datasets (all pages verified via HF API on 2026-11-28)

### Swahili / Kenyan speech (ASR, TTS)
| HF id | Size | License | Fit |
|---|---|---|---|
| [google/fleurs](https://huggingface.co/datasets/google/fleurs) (config `sw_ke`) | ~10 h train per language | CC-BY-4.0 | Standard Kenyan Swahili ASR eval benchmark |
| [google/WaxalNLP](https://huggingface.co/datasets/google/WaxalNLP) (`swa_asr`, `swa_tts`) | 1M–10M rows overall; ~1,250 h ASR + 180 h+ TTS across languages | CC-BY-4.0 / CC-BY-SA-4.0 (per provider) | Natural Swahili speech and TTS voices. Kikuyu and Luo are also included. |
| [Kencorpus/KenSpeech](https://huggingface.co/datasets/Kencorpus/KenSpeech) | 27.5 h, 26 Kenyan speakers | CC-BY-4.0 | Kenyan Swahili read + spontaneous speech; strong fit for accent |
| [Kencorpus/KenCorpus_audio](https://huggingface.co/datasets/Kencorpus/KenCorpus_audio) | <1K clips | CC-BY-4.0 | Spontaneous sw/Luo/Luhya speech |
| [DigitalUmuganda/Afrivoice_Swahili](https://huggingface.co/datasets/DigitalUmuganda/Afrivoice_Swahili) | ~3,000 h total across 5 domains **incl. Health** | CC-BY-4.0 (gated: auto) | Best large Swahili ASR set with a health domain. Speakers are likely mixed TZ/KE [uncertain]. |
| [badrex/swahili-speech-400hr](https://huggingface.co/datasets/badrex/swahili-speech-400hr) | ~400 h, 10K–100K rows | CC-BY-4.0 | General Swahili ASR pretraining/fine-tune |
| [CLEAR-Global/Kenyan-Swahili-Speech](https://huggingface.co/datasets/CLEAR-Global/Kenyan-Swahili-Speech) | 6 h, 1 speaker | CC-BY-**NC**-4.0 | Kenyan Swahili TTS voice (non-commercial only) |
| [Bateesa/kiswahili-tts-dataset](https://huggingface.co/datasets/Bateesa/kiswahili-tts-dataset) | 10K–100K rows | CC-BY-4.0 | Swahili TTS training |
| [cdli/kenyan_swahili_nonstandard_speech_v1.0](https://huggingface.co/datasets/cdli/kenyan_swahili_nonstandard_speech_v1.0) | 32.5 h, 52 speakers | CC-BY-4.0 (gated: manual) | Speech-impaired Kenyan speakers; accessibility testing |
| [cdli/kenyan_english_nonstandard_speech_v1.0](https://huggingface.co/datasets/cdli/kenyan_english_nonstandard_speech_v1.0) | 32.3 h | CC-BY-4.0 (gated) | Same, English |
| [intronhealth/afrispeech-200](https://huggingface.co/datasets/intronhealth/afrispeech-200) | 200 h, 120 accents, 2,463 speakers | CC-BY-**NC-SA**-4.0 (gated) | **Clinical-domain** African-accented English (incl. Kenyan) |
| [intronhealth/afrispeech-dialog](https://huggingface.co/datasets/intronhealth/afrispeech-dialog) | ~50 conversations | CC-BY-NC-SA-4.0 | Simulated doctor–patient dialogues, accented English |
| [intronhealth/AfriSwitchCare](https://huggingface.co/datasets/intronhealth/AfriSwitchCare) (`swahili` config) | <1K, test only | CC-BY-NC-SA-4.0 (gated) | **Swahili–English code-switched clinical conversations**; the closest eval set to Nimmi's voice use case |
| [intronhealth/AfriSwitch](https://huggingface.co/datasets/intronhealth/AfriSwitch) | 54 h, 14 langs, test | CC-BY-NC-SA-4.0 (gated) | In-the-wild code-switched sw–en eval |
| ~~mozilla-foundation/common_voice_*~~ | — | — | **Removed from HF in Oct 2025**; now on Mozilla Data Collective. A mirror exists at [fixie-ai/common_voice_17_0](https://huggingface.co/datasets/fixie-ai/common_voice_17_0) (`sw` config, CC0), but its licence/provenance is unofficial. |

### Swahili / Kenyan text
| HF id | Size | License | Fit |
|---|---|---|---|
| [afrimedqa/afrimedqa_v2](https://huggingface.co/datasets/afrimedqa/afrimedqa_v2) | ~15K QA, 16 countries incl. Kenya | CC-BY-4.0 (the intronhealth mirror is gated, NC-SA) | African medical QA eval for the LLM; includes consumer queries |
| [Mwangi86/SwahiliMed](https://huggingface.co/datasets/Mwangi86/SwahiliMed) | <1K | none stated | Swahili–English medical sentence pairs; small, unvetted |
| [Maxyelow/kenyan-code-switch-1m](https://huggingface.co/datasets/Maxyelow/kenyan-code-switch-1m) | 1M sentences | Apache-2.0 | Sheng/Swahili-English code-switch text. Appears synthetic, so quality is uncertain. |
| [Kencorpus/KenSwQuAD](https://huggingface.co/datasets/Kencorpus/KenSwQuAD) | 1K–10K | CC-BY-4.0 | Kenyan Swahili QA (general) |
| [davidnene/Kenya_National_Medicines_Formulary](https://huggingface.co/datasets/davidnene/Kenya_National_Medicines_Formulary) | <1K | other | KNMF text, useful for drug name vocabulary |
| [Digital-Divide-Data/DDD-Kenya-Health](https://huggingface.co/datasets/Digital-Divide-Data/DDD-Kenya-Health) | 100K–1M | not stated | Health-domain ASR in Kamba, Luhya, Gusii, Somali (not Swahili) |

### Triage, intake dialogue, synthetic EHR, NCD, no-show
| HF id | Size | License | Fit |
|---|---|---|---|
| [omi-health/medical-dialogue-to-soap-summary](https://huggingface.co/datasets/omi-health/medical-dialogue-to-soap-summary) | 10K dialogues | not stated on tags (check card) | Synthetic patient–clinician dialogues with SOAP notes; intake summarisation |
| [kondratevakate/hospital-triage-and-patient-history-data](https://huggingface.co/datasets/kondratevakate/hospital-triage-and-patient-history-data) | 560K ED visits | Apache-2.0 tag; original Yale release has no explicit licence | US ED triage → admission prediction (ESI); a proxy for inpatient/outpatient classification |
| [syntech-ai/medical-triage-500](https://huggingface.co/datasets/syntech-ai/medical-triage-500) | 500 | CC-BY-NC-4.0 | Small synthetic triage cases for prototyping |
| [sweatSmile/medical-symptom-triage-conversational](https://huggingface.co/datasets/sweatSmile/medical-symptom-triage-conversational) | 1K–10K | not stated | Conversational symptom triage; unvetted |
| [richardyoung/synthea-575k-patients](https://huggingface.co/datasets/richardyoung/synthea-575k-patients) | 575K patients | MIT | Synthetic EHR (US); good for FHIR-shaped test data |
| [electricsheepafrica/synthetic-diabetes-hypertension-NCD-screening-WHO-HEARTS](https://huggingface.co/datasets/electricsheepafrica/synthetic-diabetes-hypertension-NCD-screening-WHO-HEARTS) | 10K–100K rows | CC-BY-4.0 | **Synthetic African DM/HTN screening records**. Fits the health-camp follow-up use case directly. |
| [applebaby1-2/clinic-appointment-management](https://huggingface.co/datasets/applebaby1-2/clinic-appointment-management) | <1K | MIT | Synthetic appointment and calendar records |
| No-show | — | — | **No good HF no-show dataset found.** The standard source is the Kaggle "Medical Appointment No Shows" set (Brazil, ~110K rows), which is not on HF. Plan to generate synthetic data or collect pilot data. |

---

## 6. Voice and LLM options for Kiswahili

- **ASR:** [microsoft/paza-whisper-large-v3-turbo](https://huggingface.co/microsoft/paza-whisper-large-v3-turbo) (Microsoft Paza, fine-tuned for Kenyan languages, including Swahili, with the PazaBench leaderboard; see the [MSR project page](https://www.microsoft.com/en-us/research/project/project-gecko/pazabench-models/)); [msingiai/sauti-asr](https://huggingface.co/msingiai/sauti-asr) (a Paza fine-tune with a reported 13.7% WER on Kenyan Swahili that the card says is weaker on code-switching); [openai/whisper-large-v3](https://huggingface.co/openai/whisper-large-v3) (baseline, weaker on sw); [facebook/mms-1b-all](https://huggingface.co/facebook/mms-1b-all). Cloud options: Google Cloud STT and Azure Speech both list `sw-KE` **[verify current GA status]**. **Code-switching (Swahili, English and Sheng) is the main weakness.** Evaluate on AfriSwitchCare and on the hospital's own audio.
- **TTS:** Azure Neural `sw-KE-ZuriNeural` (female) and `sw-KE-RafikiNeural` (male), MOS ~4.5 ([MS blog](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/low-resource-technology-updates-for-azure-neural-text-to-speech/3716922)); [facebook/mms-tts-swh](https://huggingface.co/facebook/mms-tts-swh) (open, CC-BY-NC); Google Cloud TTS sw voices [verify]. Custom voices can be trained on WaxalNLP `swa_tts` or Bateesa.
- **LLMs:** frontier models (Claude, GPT, Gemini) handle Swahili reasonably for admin dialogue. [Jacaranda/UlizaLlama3](https://huggingface.co/Jacaranda/UlizaLlama3) is a Swahili Llama 3 fine-tune deployed for maternal health SMS in Kenya, but its licence is research and social-good only. Paza-Phi-4-multimodal also exists. For safety, constrain the LLM to scripted intents (book, check status, register), keep a human in the loop for clinical content, and log everything for DPA audit.
- **Channels:** USSD, SMS and WhatsApp are common for outreach in Kenya (e.g., Africa's Talking). Voice calls in Swahili suit health-camp follow-up for older or low-literacy patients. **[general knowledge, not separately sourced]**

---

## Key uncertainties to resolve
1. Whether LN 77/2025 explicitly mandates FHIR, and the exact DHA certification process and cost for a non-HMIS add-on such as Nimmi.
2. The current KMPDC position on AI triage or "virtual services", and whether PPB treats triage support software as a medical device.
3. The CR ↔ Maisha Namba linkage, and biometric authorisation rollout at Level 2–3.
4. Funsoft and other vendor market share (no data found).
5. Whether ETAT+/SATS are mandated nationally (evidence suggests facility-level adoption only).
