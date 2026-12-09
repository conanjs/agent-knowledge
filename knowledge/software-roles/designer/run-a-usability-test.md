---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/designer
status: verified
applies-to: ["GOV.UK Service Manual, 'Using moderated usability testing' (last updated 2017, as fetched December 2026)", "Nielsen, 'Why You Only Need to Test with 5 Users' (2000)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [designer, user-research, usability-testing, moderated-testing, think-aloud, five-users, discussion-guide, assistive-technology, software-roles]
derived-from: [software-roles/designer/designer-deep-dive.md]
ranked-sources: true
---

# Run a moderated usability test

## Summary
**TL;DR:** Agree the research questions with the team, recruit 5 actual or likely users per round, write tasks that set a clear goal without giving away the answer, put them in a discussion guide, then watch each participant try the tasks while thinking aloud and mostly stay quiet. Fix what you found and test again with another 5: Nielsen's model says round 1 finds about 85% of the problems and later rounds find most of the rest and check the fixes. The steps follow the GOV.UK Service Manual's moderated usability testing guide and Nielsen's five-users article.
**Use this when:** you have a prototype or a built service and want to see whether people can complete its tasks, and where they get stuck.
**Not this doc:** why the designer owns this → [role-and-accountabilities.md](role-and-accountabilities.md); the testing rules with their modal verbs → [practices-and-artifacts.md](practices-and-artifacts.md).

## Goal & prerequisites
**End state:** one round of moderated usability testing, which means watching participants try to complete specific tasks with the service while they think aloud ✅[^sm-ut], run with 5 participants, with notes from every session and a list of problems to fix before the next round.

**When it fits:** it is most useful in the alpha, beta and live phases, to test prototypes or the built service, and can also be used in discovery to learn about problems with an existing service ✅[^sm-ut].

**What you need:**
- Something to test. Code prototypes are better for user research than sketches, because they are more realistic ✅[^sm-proto].
- The team's agreement on research questions, types of users and the parts of the prototype or service to focus on ✅[^sm-ut].
- Participants who are actual or likely users of the service ✅[^sm-ut].
- A note-taker for each session, and observers you have invited ✅[^sm-ut].
- A day plan: sessions usually take 30 to 60 minutes; plan no more than 6 one-hour sessions a day, with at least 15 minutes between sessions plus time for lunch ✅[^sm-ut].

## Steps
1. **Agree the focus.** With the team, agree the research questions, the types of users and the parts of the prototype or service to focus on ✅[^sm-ut].
2. **Set the number of participants.** Plan 5 users per round: the best results come from testing no more than 5 users and running as many small tests as you can afford ✅[^five]. If the service has highly distinct user groups, such as children and parents, test each group: 3–4 users from each of two groups, or 3 from each of three or more ✅[^five]. Example: children and parents means 6 to 8 participants a round instead of 5.
3. **Recruit.** Recruit participants who are actual or likely users of the service ✅[^sm-ut].
4. **Book the day.** Keep each session to the planned length and stay within 6 one-hour sessions, 15-minute gaps and a lunch break ✅[^sm-ut]. One schedule that fits: 09:30, 10:45 and 12:00; lunch 13:00 to 13:45; then 14:00, 15:15 and 16:30, each one hour.
5. **Invite observers and a note-taker.** Arrange a note-taker for every session ✅[^sm-ut].
6. **Write the tasks.** Each task sets a clear goal, is relevant and believable to the participant, is challenging enough to uncover usability issues, and does not give away the answer or hint at how to complete it ✅[^sm-ut].
7. **Write the discussion guide.** Include your introduction script, the description of each task with any instructions, and a planning checklist ✅[^sm-ut].
8. **Rehearse.** Use the guide to try the tasks and instructions with a colleague; during sessions it keeps tasks given in a consistent way ✅[^sm-ut].
9. **Decide the test data.** Participants using their own data are likely to be more engaged, and you will probably learn more, but real data is possible only if the service can process it and you can keep personal data secure ✅[^sm-ut]. With dummy data, participants are likely to be less engaged and will probably uncover fewer contextual issues ✅[^sm-ut].
10. **Prepare for assistive technology users.** It is usually best if they use their own devices; learn beforehand how screen readers or screen magnifiers work, so you can tell a problem with the service from a problem with the technology ✅[^sm-ut].
11. **Open each session.** Give the participant time to relax, run through the introduction script, and reassure them that you are testing the service, not them ✅[^sm-ut].
12. **Give each task.** Explain it with clear, neutral instructions; personalise it if you can, as in the guide's example "you told me your daughter is ready for nursery, can you choose a nursery that would be right for her?"; and ask the participant to say their thoughts as they go ✅[^sm-ut].
13. **Watch and listen.** Try to stay quiet. Interrupt only occasionally: to ask about something really interesting, to help a participant who is completely stuck get back on track, or to ask open-ended questions about an opinion or suggestion they give ✅[^sm-ut].
14. **Fix and test again.** Fix the problems in a redesign, then run another round of 5. The second test shows whether the fixes worked, catches problems the redesign introduced, and can probe deeper issues such as information architecture and task flow that surface problems hid in round 1 ✅[^five]. With a budget of 15 participants, run 3 rounds of 5 ✅[^five].

## Verify
| Check | Expected result |
|---|---|
| Participants in the round | 5; or 3–4 per group for two distinct groups, 3 per group for three or more ✅[^five] |
| Day plan | At most 6 one-hour sessions, at least 15 minutes between sessions, a lunch break ✅[^sm-ut] |
| Each task, read against step 6 | Clear goal, relevant and believable, challenging enough, no hint at the answer ✅[^sm-ut] |
| Discussion guide | Has an introduction script, task descriptions with instructions and a planning checklist, and was tried with a colleague ✅[^sm-ut] |
| Notes | A note-taker's record exists for every session ✅[^sm-ut] |
| Share of problems found, by Nielsen's model | About 85% after round 1 of 5 users; most of the remaining 15% after round 2; the last 2% in round 3 ✅[^five] |
| Round 2 report | States, for each round-1 problem, whether the fix worked ✅[^five] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| One participant's odd behaviour dominates the findings | Testing a single user at a time risks being misled by one person's unrepresentative behaviour ✅[^five] | Test at least 3 users per group, 5 for a single group (step 2) |
| Two kinds of users behave very differently | The five-user formula holds only for comparable users who use the site in fairly similar ways ✅[^five] | Split the round by group (step 2) |
| The round surfaced few contextual issues | Dummy data: participants are less engaged and uncover fewer contextual issues ✅[^sm-ut] | Use participants' own data when the service can process it and you can keep it secure (step 9) |
| You cannot tell whether a failure comes from the service or from the participant's screen reader | Not knowing how the assistive technology works ✅[^sm-ut] | Learn how screen readers or magnifiers work before the session (step 10) |
| Round 1 found only surface problems | Surface-level problems often hide issues such as information architecture and task flow in initial studies ✅[^five] | Fix them and run round 2, which can probe deeper (step 14) |
| A stakeholder wants to show users two designs and ask which they prefer | Users who have not tried the designs judge surface features; in 113 comparisons, measured performance and stated preference correlated at only 0.44 ✅[^listen] | Have users try the tasks, and collect preference only after they have used a design ✅[^listen] |
| You need usability metrics or a card sort, not problem finding | Five users is the rule for finding problems; Nielsen's follow-up articles say quantitative studies need 20 users and card sorting 15 ✅[^five] | Recruit 20 for a quantitative study, 15 for card sorting |

## Takeaways
- Run small rounds of 5 users, fix, and test again, rather than one large study; split the round only for highly distinct user groups. [rule-candidate]
- Write every task with a clear goal and no hint at the answer, and give it from a rehearsed discussion guide. [rule-candidate]
- During the session, mostly stay quiet; interrupt only to probe something interesting, unstick a participant, or ask an open question.
- Collect preference only after people have used the design.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Using moderated usability testing](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) — GOV.UK Service Manual, 2017. Rank 1. Backs: Goal & prerequisites; Steps 1, 3–13; Verify; Troubleshooting, test data and assistive technology. [^sm-ut]
- [Making prototypes](https://www.gov.uk/service-manual/design/making-prototypes) — GOV.UK Service Manual, 2016. Rank 1. Backs: Goal & prerequisites, code prototypes for research. [^sm-proto]
- [Why You Only Need to Test with 5 Users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) — Jakob Nielsen, Nielsen Norman Group, 2000. Rank 1. Backs: Steps 2 and 14; Verify, participants and shares found; Troubleshooting. [^five]
- [First Rule of Usability? Don't Listen to Users](https://www.nngroup.com/articles/first-rule-of-usability-dont-listen-to-users/) — Jakob Nielsen, Nielsen Norman Group, 2001. Rank 4. Backs: Troubleshooting, preference data. [^listen]
- `knowledge/software-roles/designer/designer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/designer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [designer-deep-dive.md](designer-deep-dive.md) — the full investigation, including the Nielsen–Landauer model behind the 85%.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the usability-testing rules and the heuristics to review designs between rounds.
- [role-and-accountabilities.md](role-and-accountabilities.md) — where testing sits in the Double Diamond and who takes part.
- [skills-by-level.md](skills-by-level.md) — the user researcher and designer levels that run and support tests.
- [Designer subtopic](index.md) and [Software delivery roles](../index.md).
- [Quality assurance and control](../quality-assurance-and-control/index.md) — testing that checks the build, next to testing that checks the design with users.
