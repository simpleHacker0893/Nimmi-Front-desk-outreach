# How to search patients (synthetic data)

One search box on **Find a patient** (reception or nurse) takes any identifier. Press `/` from anywhere to jump to it, or use **Scan QR** for a patient card.

| Try | Shows |
|---|---|
| `Baraka Otieno` | 2 patients (34 and 61): same-name warning; pick by age, phone or ID |
| `Mary Wanjiku` | Mary Wanjiku (35) and (58) |
| `Gurpreet Singh` | Gurpreet Singh (29), (74) and Gurpreet Singh Bhamra (71) |
| `John Kariuki` | John Kariuki (42) and (67) |
| `barak`, `otieno`, `Barak Otienno` | Fuzzy name matches (typos are fine) |
| `+254744210421` | Mary Wanjiku (35) |
| `37123557` (national ID) | John Kariuki (42), opened directly |
| `SHA60976292` (SHA number) | Mohamed Hassan (51), opened directly |
| `NMK-3N0M-1E1G` (patient code, any case) | Baraka Otieno (34): the hero journey, FBC overdue |
| `NMK-895W-3KHC` | Wambui Njeri Macharia (29): a result released to her phone |
| `NMK-HVVX-E2XR` | Revoked card: "No patient found" (and logged) |

## Visits at each stage of the care flow

Search by name or patient code to show a visit at each stage.

| Stage | Search for | What it shows |
|---|---|---|
| Registered | Njambi Wangari Gitau (41) `NMK-QYAG-AQSG`, Juma Mwinyi Bakari (36), Lokwang Ekai (29), Mumbi Waithera (3) | Registered a few minutes ago; no triage yet |
| Triaged | Odera Okello (52) `NMK-RSND-QTZD`, Chelangat Ngetich (24), Ali Hussein Noor (67), Nalangu Nkoitiko (33) | Triaged by a nurse, waiting for a doctor |
| With doctor | Kamene Mutheu (45), Nanjala Wanyonyi (7) (both Dr Kamau's), Ekiru Lomuria (38), Raj Kumar Varsani (58) | A doctor is assigned; no referrals or medicines yet |
| Referred | Baraka Otieno (34) `NMK-3N0M-1E1G`, Wambui Njeri Macharia (29) `NMK-895W-3KHC`, most open visits | Lab and pharmacy referrals still open |
| Awaiting payment | Moraa Kemunto (31) `NMK-Z0HG-ZX02` (H. pylori positive, Dr Kamau), Rashid Omar Salim (44) `NMK-0EKC-FCDV` (typhoid positive), Faith Akinyi Ochieng (22) | Every referral is done; the bill is open |
| Ready to leave | Jemutai Kiprop (27) `NMK-ZSPP-K6TF` (urine infection, Dr Kamau), Mwikali Nzioka (39) `NMK-HTX2-3BPW` (malaria) | The bill is paid; ready for checkout |
| Checked out: discharged home | Faith Akinyi Ochieng (47) `NMK-3RJB-99AX`, Kiprotich Ruto (45) | Paid and discharged (22 visits in all) |
| Checked out: admitted | Saitoti Ole Kaelo (47) `NMK-2DKR-CSDK` | Admitted from the clinic |
| Checked out: referred out | Halima Abdalla Said (35) `NMK-6TJB-8ZMG` | Referred to another facility; bill waived |
| Checked out: deceased | Gakuru Ndungu (79) `NMK-1SR9-ZRK5` (inpatient, bill waived), Awuor Anyango Ogola (84) `NMK-MKDZ-AHX1` (emergency) | Shown as "Deceased"; recorded by the doctor |

## Doctor reports, medicines and access grants

- **Baraka Otieno (34)** has doctor reports on his malaria rapid test (negative) and random blood sugar (normal), and a prescription for paracetamol, already counselled by the nurse. In **My record** he has given read-only access to Dr Kamau and nurse Njeri, and an older grant to another doctor has expired. **Who viewed my record** lists views by Dr Kamau and nurse Njeri.
- **Wambui Njeri Macharia (29)** has a report on her high blood sugar (H) and a prescription for metformin and paracetamol, which is not yet counselled. She revoked an earlier grant to a clinic nurse.
- **Baraka Otieno (61)**: Dr Kamau gave a second doctor read-only access for a second opinion on his raised creatinine.
- New test types: **Thyroid function (TSH)**, **Hepatitis B surface antigen** (sensitive, so the doctor releases it), **H. pylori stool antigen** and **Typhoid (Salmonella antigen)**, at every test step.

The dataset has 122 patients, 337 tests, 118 triages, 162 referrals, 71 doctor reports and 26 prescriptions. Reseed before a demo with `npm run db:seed`, which also prints this cheat sheet.
