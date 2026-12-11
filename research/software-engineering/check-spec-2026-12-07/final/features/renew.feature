Feature: Renew a loan
  @FR-001
  Scenario: Renew an unreserved loan
    Given a loan due 2026-12-10 with no reservation and 0 renewals
    When the member renews it
    Then the new due date shown is 2026-12-24
  @FR-002
  Scenario: Item reserved by someone else
    Given a loan whose item another member has reserved
    When the member renews it
    Then the message "Reserved by another member: renewal not possible" is shown
  @FR-003
  Scenario: Renewal limit reached
    Given a loan already renewed 2 times
    When the member renews it
    Then the message "Renewal limit reached" is shown
