# 0001 — Nimmi runs standalone for the pilot, integrations come later

**Status:** accepted (2026-11-28)

## Context

Kenyan hospitals usually already run an EMR or hospital management system. Since 2025, Digital Health Agency regulations expect facilities to use certified systems that exchange data through the national HL7 FHIR R4 exchange (see `docs/research/kenya-context.md`). Nimmi could either plug into the pilot hospital's existing system or own its own data.

## Decision

For the pilot at Guru Nanak Hospital, Nimmi is a standalone system and holds its own data. Integration with hospital systems and the national exchange is a later phase.

## Consequences

- No dependency on the pilot hospital's vendor exposing an API, so the pilot can start now.
- Staff may enter some data twice (in Nimmi and in the hospital's system) while the pilot runs.
- The data model must stay mappable to FHIR R4 resources (Patient, Appointment, Encounter, ServiceRequest, Task) so integrating later means writing an adapter, not doing a migration.
- Before Nimmi becomes any hospital's system of record, certification (or sitting behind a certified system) has to be resolved.
