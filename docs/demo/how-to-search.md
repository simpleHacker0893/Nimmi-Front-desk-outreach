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

The dataset has 102 patients and 301 tests across every step, including old, missing, sent-back and sensitive tests. Reseed before a demo with `npm run db:seed`.
