# Feature Specification: Package Ownership Migration

**Feature Branch**: `feat/tauri-migration` (existing branch preserved; feature directory is independent)

**Created**: 2026-12-04

**Status**: Draft — validated for implementation planning

**Input**: User requests a comprehensive package refactor and eventual removal of the app's features and platform folders, using the specify skill to plan the migration.

## User Scenarios & Testing

### User Story 1 - Continue Work Without Losing State (Priority: P1)

As an analyst, I can reopen existing work and continue importing, querying, charting, reporting, and talking to Moudir after each migration release without relearning the application or losing saved work.

**Why this priority**: A structural improvement must preserve the product's identity and the reliability of users' daily work.

**Independent Test**: Open a synthetic workspace created before a migrated capability, exercise that capability, restart, and compare saved state and outcomes with the baseline.

**Acceptance Scenarios**:

1. **Given** saved datasets, folders, settings, charts, conversations, and operational records, **When** the updated application opens them, **Then** their identifiers, relationships, content, and visible behavior are preserved.
2. **Given** a working chart and conversation, **When** the user filters, customizes, pins, cancels, resumes supported work, and restarts, **Then** results and state transitions match the baseline without duplicate artifacts or writes.
3. **Given** a supported environment without a native capability, **When** the user requests that capability, **Then** the existing supported fallback or capability error remains available.

### User Story 2 - Change a Capability in One Place (Priority: P2)

As a maintainer, I can find a capability's authoritative behavior and verify it independently, without tracing duplicate implementations through the application.

**Why this priority**: Clear ownership reduces regressions and makes future operations-chat improvements safer.

**Independent Test**: Select the charting capability, verify its documented interface in an independent consumer, and confirm the application uses that same implementation.

**Acceptance Scenarios**:

1. **Given** a migrated capability, **When** its behavior is changed through its supported interface, **Then** all consumers use the same authoritative implementation.
2. **Given** a capability requiring a host service, **When** it is used in an independent supported environment, **Then** host requirements are explicit and unsupported services fail clearly without loading unavailable runtimes.
3. **Given** shared analytical definitions, **When** a report and Moudir use them, **Then** both use the same authoritative definitions and preserve existing results.

### User Story 3 - Deliver and Reverse Small Migration Slices (Priority: P2)

As a maintainer, I can deliver one capability at a time, prove compatibility, and reverse a failed slice without restoring user data or reversing unrelated work.

**Why this priority**: The application remains usable during a long migration.

**Independent Test**: Migrate one capability, use both supported entry paths during transition, save synthetic work, and roll back the code slice while retaining that work.

**Acceptance Scenarios**:

1. **Given** migrated and unmigrated consumers coexist, **When** both access shared state, **Then** they observe the same state and each user action is applied once.
2. **Given** a slice fails verification, **When** its code is reverted, **Then** previously saved and newly saved compatible work remains readable.
3. **Given** all consumers have migrated, **When** obsolete organizational paths are removed, **Then** all supported workflows, build outputs, and integrations continue working.

### Edge Cases

- Old and new imports coexist, potentially creating duplicate stores, listeners, chart registrations, or persistence writes.
- A restart occurs during hydration; the working copy and backup disagree or one is missing.
- A conversation contains older serialized message parts or existing operational references.
- A chart worker is cancelled or unavailable; offline assets and packaged application paths differ from development paths.
- A feature is disabled or activation fails; navigation, commands, cleanup, and rollback retain their current behavior.
- A package works through development aliases but fails for a consumer of its built distribution.
- A native service is unavailable in the browser, or authentication/collaboration state is restored across a release.

## Requirements

### Functional Requirements

- **FR-001**: Preserve existing user workflows, labels, navigation, accessibility, analytical results, and Moudir's interaction behavior throughout the migration.
- **FR-002**: Preserve saved data identifiers, formats, relationships, retention, restore precedence, and compatibility with the previous release; no data conversion is required by this migration.
- **FR-003**: Assign each migrated capability and shared definition one authoritative owner; consumers must use that owner's supported interface.
- **FR-004**: Keep environment-specific responsibilities explicit and isolated so reusable capabilities can be verified independently of the product host.
- **FR-005**: Preserve one active state owner and one application of each user action across temporary compatibility paths, including cleanup and restart.
- **FR-006**: Deliver independently verifiable slices with documented entry conditions, acceptance evidence, and code rollback procedures.
- **FR-007**: Preserve existing feature enablement, registration, ordering, activation, and failure cleanup behavior.
- **FR-008**: Preserve current local execution, privacy, authentication, authorization, validation, and cancellation boundaries without introducing external services.
- **FR-009**: Verify supported development and packaged environments, independent capability consumption, and existing fallback/error behavior before removing compatibility paths.
- **FR-010**: Remove obsolete organizational folders only after every responsibility has an explicit owner and every active consumer has migrated; the runtime-adapter responsibility must remain represented.
- **FR-011**: Preserve the already completed operations-chat functionality, including evidence, scopes, investigations, briefs, saved analyses, and refresh behavior.

### Key Entities

- **Capability**: A cohesive product responsibility with a single owner, supported interface, consumers, and acceptance evidence.
- **Host Responsibility**: Environment-specific execution, persistence, transport, or composition needed by a capability.
- **Compatibility Path**: A temporary old entry point delegating to the same owner while consumers migrate.
- **Migration Slice**: A bounded capability move with a baseline, dependency prerequisites, verification, contraction gate, and rollback reference.
- **Saved Workspace**: Existing user state and operational records whose meaning and identity remain unchanged.

## Success Criteria

### Measurable Outcomes

- **SC-001**: All baseline workflow scenarios pass after each affected capability migrates, with zero changed analytical results or lost saved records in deterministic synthetic fixtures.
- **SC-002**: Every migrated capability has one documented authoritative owner and passes independent consumption checks; no duplicate authoritative implementations remain at completion.
- **SC-003**: Every slice passes a rollback rehearsal using work saved both before and after that slice, without data restoration or conversion.
- **SC-004**: Transition scenarios produce zero duplicate actions, artifacts, or persistence writes attributable to old/new access paths.
- **SC-005**: At completion, all active consumers use supported owners and no capability depends on the retired organizational locations.
- **SC-006**: On the same synthetic workload and machine, median startup, chart interaction, and first visible chat-event latency over five comparable runs each are no more than 10% slower than baseline; investigate noise by repeating both baseline and candidate under identical conditions before accepting a result.

## Assumptions

- This is a behavior-preserving structural migration; product redesign, new AI features, model changes, metric/formula changes, data migrations, and new services are out of scope.
- Existing completed work is the baseline, including operations-chat behavior and the current native runtime transition; the migration does not restart earlier plans.
- Existing supported environments and capability limitations remain unchanged; no additional host is promised.
- Folder deletion is the final consequence of verified ownership, not a reason to move environment-specific execution into reusable capabilities.
- Baselines use synthetic deterministic fixtures only. Implementation will capture them against the then-current checkout, since the workspace already contains unrelated ongoing changes.
