## Clarifications
### Session 2026-12-07
- Q: How many times may one loan be renewed? → A: 2
### User Story 1 - Renew a loan (Priority: P1)
**Acceptance Scenarios**:
1. **Given** a loan due 2026-12-10 with no reservation and 0 renewals, **When** the member renews it, **Then** the new due date shown is 2026-12-24 (FR-001)
2. **Given** a loan whose item another member has reserved, **When** the member renews it, **Then** the message "Reserved by another member: renewal not possible" is shown and the due date stays 2026-12-10 (FR-002)
3. **Given** a loan already renewed 2 times, **When** the member renews it, **Then** the message "Renewal limit reached" is shown (FR-003)
### Functional Requirements
- **FR-001**: When a member renews a loan whose item has no reservation, the library system MUST move the due date 14 days later.
- **FR-002**: If the loaned item is reserved by another member, then the library system MUST refuse the renewal and show "Reserved by another member: renewal not possible".
- **FR-003**: If a loan has already been renewed 2 times, then the library system MUST refuse the renewal and show "Renewal limit reached".
### Measurable Outcomes
- **SC-001**: 95% of renewal requests show their result to the member within 2 seconds.
