# Specification Quality Checklist: Moudir Operations Chat

**Purpose**: Check that the specification is complete and of good enough quality before task breakdown
**Created**: 2026-12-04
**Feature**: [spec.md](../spec.md)

**Review Ownership**: This checklist was self-reviewed by the planning agent. A human reviewer should confirm each item before `/speckit-tasks`.

## Content Quality

- [x] CHK001 No implementation details (languages, frameworks, APIs) in the user stories or requirements
- [x] CHK002 Focused on user value and operational outcomes
- [x] CHK003 Readable by non-technical stakeholders (French operations vocabulary is kept where it is the product language)
- [x] CHK004 All mandatory sections are completed

## Requirement Completeness

- [x] CHK005 No `[NEEDS CLARIFICATION]` markers remain
- [x] CHK006 Requirements are testable and unambiguous (FR-001–FR-019 each map to an acceptance scenario or edge case)
- [x] CHK007 Success criteria are measurable (SC-001–SC-009 give counts, thresholds or pass/fail rules)
- [x] CHK008 Success criteria do not name a technology
- [x] CHK009 Every user story defines acceptance scenarios
- [x] CHK010 Edge cases are identified (empty periods, zero denominators, mixed currency, late responses, duplicate imports, deleted conversations)
- [x] CHK011 Scope is clearly bounded (Assumptions exclude a scheduler, external messaging, arbitrary skills and cloud connectors)
- [x] CHK012 Dependencies and assumptions are identified (the telecom spec is the business authority; timezone and currency come from the spec or the user)

## Feature Readiness

- [x] CHK013 Every functional requirement has clear acceptance criteria
- [x] CHK014 User stories cover the primary flows (P1: trusted metrics and visible scope; P2: investigations, playbooks, briefs; P3: refresh)
- [x] CHK015 The feature meets the measurable outcomes defined in Success Criteria
- [x] CHK016 No implementation details leak into the specification

## Open Items for Human Review

- [x] CHK017 Default `successful-amount` variant: decided 2026-12-04, **no default**. When both the KPI-normalized and channel voucher-aware rules apply, Moudir asks which one to use.
- [x] CHK018 Reference machine and model: decided 2026-12-04. The targets are measured on the developer machine (i5-12500H, 23 GiB RAM, RTX 3050 Ti Laptop) with `minicpm-v-4.6-q4_k_m.gguf`, the only model installed.
- [ ] CHK019 Ratify or replace the unfilled `.specify/memory/constitution.md`; until then, the root and app AGENTS instructions are the governing constraints

## Notes

- CHK017 and CHK018 were answered in the Plannotator Inbox and are reflected in spec.md, plan.md, data-model.md, the contracts and quickstart.md.
