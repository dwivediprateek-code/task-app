# Decision log

Newest last. Never rewrite an old entry: add a new one and mark the old one "Superseded by D-NNN".
After the spec is frozen, change notes go here too.

## D-001 · Scope · Costly

**Superseded by D-017.**

- **Question:** What is in version 1?
- **Answer:** Core first, then Huddle, Gmail stars, SocReel. Readout after version 1.
- **Decided by:** Agent default
- **Why:** The core must earn trust before anything feeds it. Readout holds no actions.
- **Date:** 2026-12-13
- **Affects:** brief

## D-002 · Domain · One-way door

**Superseded by D-017.**

- **Question:** Which app owns a commitment?
- **Answer:** This app. Sources only suggest. No write-back in version 1.
- **Decided by:** Agent default
- **Why:** Huddle's IDs and ticks don't survive a regenerate, so it can't be the record.
- **Date:** 2026-12-13
- **Affects:** data model, integrations

## D-003 · AI behaviour · Costly

**Superseded by D-025.**

- **Question:** Can AI create commitments?
- **Answer:** No. It may suggest wording or a project. A person accepts.
- **Decided by:** Agent default
- **Why:** 60 machine-made actions and no ticks shows that volume isn't the problem.
- **Date:** 2026-12-13
- **Affects:** clarify, suggestions

## D-004 · Roles · One-way door

**Superseded by D-018.**

- **Question:** One person or many?
- **Answer:** One person, no tenancy.
- **Decided by:** Agent default, asked as Q1
- **Why:** A personal tool. Multi-user adds work to every feature.
- **Date:** 2026-12-13
- **Affects:** data model, permissions

## D-005 · Privacy · One-way door

**Superseded by D-021.**

- **Question:** May work actions live here, and may a hosted model read them?
- **Answer:** Yes on this computer. No hosted model reads them in version 1.
- **Decided by:** Agent default, asked as Q2
- **Why:** They cover staffing and name colleagues.
- **Date:** 2026-12-13
- **Affects:** AI, hosting, backups

## D-006 · Integrations · Cheap

**Superseded by D-017.**

- **Question:** How does an email get in?
- **Answer:** Star it. Only stars added after go-live. Read-only.
- **Decided by:** Agent default, asked as Q3
- **Why:** The inbox is mostly bulk mail, and there are 130 old starred threads.
- **Date:** 2026-12-13
- **Affects:** Gmail feature

## D-007 · Integrations · One-way door

**Superseded by D-017.**

- **Question:** How do apps connect?
- **Answer:** This app pulls a small versioned read-only feed from each app, with a token.
- **Decided by:** Agent default
- **Why:** Reading their databases directly is quicker, but breaks whenever they change. Pulling also survives either side being off.
- **Date:** 2026-12-13
- **Affects:** Huddle, SocReel

## D-008 · Integrations · Costly

**Superseded by D-017.**

- **Question:** How do SocReel problems appear?
- **Answer:** One alert per cause, which closes itself when fixed.
- **Decided by:** Agent default
- **Why:** 42 failures have about ten causes.
- **Date:** 2026-12-13
- **Affects:** alerts

## D-009 · Operations · Costly

**Superseded by D-020.**

- **Question:** Where does it run?
- **Answer:** This computer, over Tailscale, with nightly encrypted backup and a tested restore.
- **Decided by:** Agent default
- **Why:** Free, private and the same as the owner's other apps. Cost: no fresh lists when the computer is off.
- **Date:** 2026-12-13
- **Affects:** architecture

## D-010 · Platforms · Costly

- **Question:** Native or web?
- **Answer:** Installable web app. Captures queue on the device and send once.
- **Decided by:** Agent default
- **Why:** One codebase for phone and desktop. iPhone web apps have no background sync, so queued captures send when the app is next opened.
- **Date:** 2026-12-13
- **Affects:** capture

## D-011 · Integrations · Cheap

**Superseded by D-017.**

- **Question:** Import old Huddle actions?
- **Answer:** Only meetings from the last 14 days before go-live.
- **Decided by:** Agent default
- **Why:** Older ones stay in Huddle. A stale pile on day one kills trust.
- **Date:** 2026-12-13
- **Affects:** Huddle feature

## D-012 · Notifications · Cheap

**Superseded by D-036.**

- **Question:** What may interrupt?
- **Answer:** One weekly reset reminder and items due today. Nothing for suggestions.
- **Decided by:** Agent default
- **Why:** Interruptions work against a trusted system.
- **Date:** 2026-12-13
- **Affects:** notifications

## D-013 · Data · Costly

- **Question:** What does delete mean?
- **Answer:** Trash for 30 days, then gone. Rejected suggestions keep a fingerprint only, so they don't return.
- **Decided by:** Agent default
- **Why:** Undo matters more than space.
- **Date:** 2026-12-13
- **Affects:** data model

## D-014 · Analytics · Cheap

**Superseded by D-023.**

- **Question:** How do we know it worked?
- **Answer:** A finished weekly reset in 4 of the first 6 weeks of use.
- **Decided by:** Agent default
- **Why:** The review is the habit the system depends on. Stored locally.
- **Date:** 2026-12-13
- **Affects:** analytics

## D-015 · Monetization · Cheap

**Superseded by D-022.**

- **Question:** Will it be sold?
- **Answer:** No.
- **Decided by:** Agent default
- **Why:** Depends on Q1.
- **Date:** 2026-12-13
- **Affects:** none

## D-016 · Design · Cheap

**Superseded by D-026.**

- **Question:** Look and layout?
- **Answer:** Calm, few fields, one item at a time when sorting. Mockups come before the freeze.
- **Decided by:** Agent default
- **Why:** Owner prefers uncluttered screens and samples to choose from.
- **Date:** 2026-12-13
- **Affects:** screens

## D-017 · Scope · Costly

- **Question:** What is in version 1?
- **Answer:** The core system only: catch, sort, lists, dated items, weekly reset. No connection to the owner's apps or Gmail.
- **Decided by:** Owner
- **Why:** The owner dropped the integrations.
- **Date:** 2026-12-13
- **Affects:** brief

## D-018 · Roles · One-way door

- **Question:** One person or many?
- **Answer:** Many people, each with an account. Every record belongs to an account from day one.
- **Decided by:** Owner
- **Why:** They may sell it.
- **Date:** 2026-12-13
- **Affects:** data model, permissions

## D-019 · Roles · One-way door

**Superseded by D-027.**

- **Question:** Private accounts, or shared projects and teams?
- **Answer:** Private accounts. With others holds a person's name, not a link to their account.
- **Decided by:** Agent default, asked as Q2
- **Why:** This is a personal system. Sharing needs invitations, permissions and conflict rules.
- **Date:** 2026-12-13
- **Affects:** data model, permissions

## D-020 · Operations · Costly

**Superseded by D-028.**

- **Question:** Where does it run?
- **Answer:** A hosted service in one region. Provider, region and cost come to the owner at the foundation step, before anything is paid for.
- **Decided by:** Agent default
- **Why:** Customers can't depend on a home computer.
- **Date:** 2026-12-13
- **Affects:** architecture, budget

## D-021 · Privacy · Costly

**Superseded by D-029.**

- **Question:** What do we promise about people's data?
- **Answer:** Full export, account deletion that removes data, encryption in transit and at rest, no ads, no selling. Staff access is logged. Not end-to-end encrypted.
- **Decided by:** Agent default
- **Why:** Task lists are intimate. End-to-end encryption would be very hard to add later, but it breaks search, email reminders and account recovery.
- **Date:** 2026-12-13
- **Affects:** privacy

## D-022 · Monetization · Cheap

- **Question:** Will it be sold?
- **Answer:** Maybe. Version 1 is a free invited beta with no billing.
- **Decided by:** Agent default
- **Why:** Prove people keep using it before building payments.
- **Date:** 2026-12-13
- **Affects:** roadmap

## D-023 · Analytics · Cheap

**Superseded by D-030.**

- **Question:** How do we know it worked?
- **Answer:** By 31 March 2027, 5 of 10 invited people finish a weekly reset in their fourth week.
- **Decided by:** Agent default
- **Why:** The weekly reset is where people give up, so it's our claim to test.
- **Date:** 2026-12-13
- **Affects:** analytics

## D-024 · Brand · Costly

- **Question:** Can the product mention the method that inspired it?
- **Answer:** No. No reference to it, its author or its special terms in the product, name, marketing or code. We use our own words, listed in the brief. Get legal advice before selling.
- **Decided by:** Owner
- **Why:** The method's names are registered trademarks, and the product should stand by itself.
- **Date:** 2026-12-13
- **Affects:** name, every screen, marketing

## D-025 · AI behaviour · Cheap

- **Question:** Is there AI in version 1?
- **Answer:** No.
- **Decided by:** Agent default
- **Why:** It adds cost per user and privacy questions before the method itself is proven.
- **Date:** 2026-12-13
- **Affects:** none

## D-026 · Design · Costly

- **Question:** Which look and elements?
- **Answer:** C's layout with A's colours, 2B and 3A. The owner wrote "1", read as 1A, one question at a time. Colours belong to places.
- **Decided by:** Owner
- **Why:** Owner's taste. 1A was the recommendation, and its name matches.
- **Date:** 2026-12-13
- **Affects:** screens

## D-027 · Roles · One-way door

- **Question:** Private accounts or sharing?
- **Answer:** Private accounts.
- **Decided by:** Owner
- **Why:** Confirms D-019.
- **Date:** 2026-12-13
- **Affects:** permissions

## D-028 · Operations · Costly

- **Question:** Where does it run for now?
- **Answer:** The owner's Ubuntu computer over Tailscale. Built so it can move later.
- **Decided by:** Owner
- **Why:** No cost, and no need to choose a host yet.
- **Date:** 2026-12-13
- **Affects:** architecture

## D-029 · Operations · Costly

- **Question:** What about the duties of running a service?
- **Answer:** Parked: backups, export, account removal, email, policies, support, monitoring, legal. They return before the first account that isn't the owner's. Account privacy and password safety stay in, because they're hard to add later.
- **Decided by:** Owner
- **Why:** The owner asked to revisit them later. The trigger is the agent's.
- **Date:** 2026-12-13
- **Affects:** scope

## D-030 · Analytics · Cheap

- **Question:** How do we know it worked?
- **Answer:** The owner finishes a reset in 4 of the first 6 weeks, by 28 February 2027.
- **Decided by:** Agent default
- **Why:** Outside testers are parked, so the owner is the first user.
- **Date:** 2026-12-13
- **Affects:** metrics

## D-031 · Journeys · Cheap

**Superseded by D-039.**

- **Question:** Which sorting questions, in what order?
- **Answer:** Five at most, in R-005. Nothing saves until the last.
- **Decided by:** Agent default
- **Why:** Half-sorted tasks would undermine trust in the lists.
- **Date:** 2026-12-13
- **Affects:** R-005

## D-032 · Privacy · Cheap

- **Question:** What does the app promise now?
- **Answer:** No outside services. Whoever runs the computer can read the database, and sign-up says so.
- **Decided by:** Agent default
- **Why:** Honest and simple while it's private.
- **Date:** 2026-12-13
- **Affects:** privacy

## D-033 · Access · Cheap

- **Question:** How is a forgotten password reset?
- **Answer:** By a command that prints a one-time link.
- **Decided by:** Agent default
- **Why:** The app sends no email yet.
- **Date:** 2026-12-13
- **Affects:** R-001

## D-034 · Business rules · Costly

- **Question:** When is a project stuck?
- **Answer:** No Ready, no With others and nothing with a bring-back date.
- **Decided by:** Agent default
- **Why:** Anything else would flag projects that are moving.
- **Date:** 2026-12-13
- **Affects:** R-007

## D-035 · Edge states · Costly

- **Question:** What works offline?
- **Answer:** Catching only. Lists are read-only.
- **Decided by:** Agent default
- **Why:** Full offline editing needs conflict handling on every screen. Losing a thought is the failure that matters most.
- **Date:** 2026-12-13
- **Affects:** R-003, R-011

## D-036 · Notifications · Cheap

- **Question:** What may interrupt?
- **Answer:** One line inside the app from reset day. Nothing outside the app.
- **Decided by:** Agent default
- **Why:** No email, and push on iPhone needs extra setup.
- **Date:** 2026-12-13
- **Affects:** R-010

## D-037 · Edge states · Cheap

- **Question:** Two devices change the same task?
- **Answer:** Last save wins for each field.
- **Decided by:** Agent default
- **Why:** One person rarely edits the same field twice at once.
- **Date:** 2026-12-13
- **Affects:** R-011

## D-038 · Design · Cheap

- **Question:** How many places?
- **Answer:** Up to 8, each with its own colour.
- **Decided by:** Agent default
- **Why:** Signs get crowded, and more colours become hard to tell apart.
- **Date:** 2026-12-13
- **Affects:** R-004

## D-039 · Journeys · Cheap

- **Question:** How are loose ends sorted?
- **Answer:** 1B, everything on one card. This replaces the 1A part of D-026. Only a place is needed beyond what is filled in already.
- **Decided by:** Owner
- **Why:** Faster. The risk is that beginners face a form, so the card starts filled in and the three easy ways out need no fields.
- **Date:** 2026-12-13
- **Affects:** R-005, J-2, sort screen

## D-040 · Business rules · Cheap

- **Question:** How are the gaps from the first independent review settled?
- **Answer:** 24 findings from GLM-5.3-Flash, all settled in the spec. The main ones: a skipped reset step moves on but the reset isn't counted, the reset week starts on reset day, restored items fall back to no project or Anywhere, and only changed fields are saved.
- **Decided by:** Agent default
- **Why:** Each had one reading that fitted the product's purpose, and none is hard to change. The review read the spec while 1A was being replaced by 1B, so a second review covers the new card.
- **Date:** 2026-12-13
- **Affects:** R-001, R-003, R-005 to R-011, data model

## D-041 · Business rules · Cheap

- **Question:** How are the gaps from the second independent review settled?
- **Answer:** 11 findings from GLM-5.3-Flash, none blocking, all settled in the spec. The main ones: undo covers all four buttons and restores the loose end exactly, a reset starts only when the person presses Start, and changing reset day never rewrites past weeks.
- **Decided by:** Agent default
- **Why:** Each is small and easy to change. No third round, because nothing material is left.
- **Date:** 2026-12-13
- **Affects:** R-005, R-006, R-010, R-011, data model

## D-042 · Scope · Costly

- **Question:** Is the version 1 spec frozen, and are backups in it?
- **Answer:** Frozen as written. Backups stay parked (D-029). The owner was told a disk failure would lose every task, was offered a nightly copy to pCloud, and chose to go without.
- **Decided by:** Owner. "Catching only works offline" (D-035) and "whoever runs the app can read the database" (D-032) were listed as costly to change and accepted without comment.
- **Why:** Owner's choice. Changes from here go through `spec-feature`.
- **Date:** 2026-12-13
- **Affects:** all of `specs/product/`

## D-043 · Architecture · Costly

- **Question:** What is it built with?
- **Answer:** A TypeScript web app and one server, with PostgreSQL 18. Details in `specs/tech-stack.md`, and ADRs 0003 and 0007. Earlier decisions now have records too: D-018 is ADR 0001, D-027 is 0002, and the IDs in R-003 are 0004.
- **Decided by:** Agent default, awaiting the owner's approval of part A
- **Why:** R-002 needs a database that enforces privacy itself. One language keeps each rule in one place.
- **Date:** 2026-12-13
- **Affects:** every feature

## D-044 · Access · Costly

- **Question:** Buy, borrow or build sign-in?
- **Answer:** Build a small one from standard parts (ADR 0005), with an independent security review.
- **Decided by:** Agent default, awaiting the owner's approval of part A
- **Why:** R-001 has no email, which libraries and services assume.
- **Date:** 2026-12-13
- **Affects:** R-001, features 001 and 007

## D-045 · Scope · Cheap

- **Question:** In what order are features built, and when does real use start?
- **Answer:** The order in `specs/roadmap.md`. Real use starts after 008, in an empty live copy, by 16 January 2027. Custom places and offline catching follow.
- **Decided by:** Agent default, awaiting the owner's approval of part A
- **Why:** Sorting the first real loose end starts the six weeks, so the weekly reset must exist by then. Cost: the first weeks of real use have fixed places and need a connection to catch.
- **Date:** 2026-12-13
- **Affects:** roadmap, success measure

## D-046 · Operations · Costly

- **Question:** How does it live beside the owner's other apps?
- **Answer:** Separate preview and live copies, own containers, ports, cookie names and links (ADR 0006). Never HSTS or `Clear-Site-Data`.
- **Decided by:** Agent default, awaiting the owner's approval of part A
- **Why:** All the apps share one computer name, and browsers apply some settings to the whole name.
- **Date:** 2026-12-13
- **Affects:** N-003, features 001 and 008

## D-047 · Operations · Cheap

- **Question:** Which Node version?
- **Answer:** 22.23.3, already installed. Move to a newer one by March 2027.
- **Decided by:** Agent default
- **Why:** Nothing to install, and nothing changes for the other apps. Its security fixes end on 30 April 2027.
- **Date:** 2026-12-13
- **Affects:** tech stack, risks

## D-048 · Architecture · Cheap

- **Question:** How does the offline part get built?
- **Answer:** About a page of our own code in feature 010, not the usual plugin.
- **Decided by:** Agent default
- **Why:** In a test install the plugin added 298 packages and four moderate security warnings.
- **Date:** 2026-12-13
- **Affects:** feature 010

## D-049 · Brand · Cheap

- **Question:** How is D-024 kept without listing the ruled-out words?
- **Answer:** A check in part B compares scrambled (hashed) words across the code, screens and specs.
- **Decided by:** Agent default
- **Why:** A plain list in the repository would itself be the hint.
- **Date:** 2026-12-13
- **Affects:** tooling

## D-050 · Architecture · Costly

- **Question:** Is the foundation plan approved?
- **Answer:** Yes, all of part A: D-043 to D-049 and ADRs 0003, 0005, 0006 and 0007. Also a private GitHub repository, a database container, a new private preview link, and real use starting at feature 008 without custom places or offline catching.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the whole list.
- **Date:** 2026-12-13
- **Affects:** every feature

## D-051 · Accessibility · Cheap

- **Question:** R-011 asks for single-key shortcuts, and N-002 promises WCAG 2.2 AA. WCAG 2.1.4 allows single-key shortcuts only if they can be switched off or changed. Which gives?
- **Answer:** Neither. The shortcut list gets one switch, remembered on that device. It's also in Settings.
- **Decided by:** Agent default, awaiting the owner's approval of feature 001. This changes the frozen spec
- **Why:** People who speak to their computer can set off single-key shortcuts by accident. A switch is the smallest fix.
- **Date:** 2026-12-13
- **Affects:** R-011, AC-001.9, every later shortcut

## D-052 · Journeys · Cheap

- **Question:** What happens on screen between pressing Enter and the server having the thought?
- **Answer:** The box clears at once and the thought shows and counts straight away. It says "Saving" after a second, and "Not saved" with "Try again" if it fails or gets no answer in 10 seconds. A blank first line is skipped. Text too long for the note stays in the box instead of being cut.
- **Decided by:** Agent default, awaiting the owner's approval of feature 001. The last two add detail to the frozen R-003
- **Why:** Waiting for the server would break the 200 ms promise on a slow phone connection. Showing the state keeps it honest.
- **Date:** 2026-12-13
- **Affects:** R-003, AC-001.5 to AC-001.7

## D-053 · Access · Costly

- **Question:** Which details of accounts and sessions were left open?
- **Answer:** One password box with "Show", not two. Passwords and emails are converted to Unicode NFKC before they're hashed or matched, and emails also to lower case. Any open, visible app counts as use. Unsaved thoughts are never saved to another account, whether the session ran out or another tab changed account. Changes from any other address are refused.
- **Decided by:** Agent default, awaiting the owner's approval of feature 001
- **Why:** The password and email rules are the costly part: changing them later could lock people out, because only a hash of the password is stored. The rest protects R-002 in a browser that two accounts share.
- **Date:** 2026-12-13
- **Affects:** R-001, R-002, AC-001.1 to AC-001.4, AC-001.10 to AC-001.12

## D-054 · Screens · Cheap

- **Question:** What does the app show before sorting exists?
- **Answer:** Unsorted, newest first, and Settings. The menu holds only those two. "More" arrives when it has something else in it.
- **Decided by:** Agent default
- **Why:** Newest first shows that the thought just added arrived. Sorting still goes oldest first.
- **Date:** 2026-12-13
- **Affects:** feature 001

## D-055 · Business rules · Cheap

- **Question:** How are the gaps from the independent review of feature 001 settled?
- **Answer:** 21 findings from GLM-5.3-Flash, 2 marked as blocking. 20 are settled in the spec. The main ones: exact rules for matching emails and passwords, time zones stored by name, which addresses may send changes, what counts as use of a session, what "Continue" does when the account changed, and links after sign-in limited to this app. Dropped: that AC-001.1 can't be checked on screen, because the server tests cover the parts nobody sees.
- **Decided by:** Agent default, awaiting the owner's approval of feature 001
- **Why:** Each had one reading that fitted R-001 and R-002. Newest first uses the server's time, so a device with a wrong clock can't upset the list. Each ID also holds the device's time, so this can change later. The plan must say how the two database roles save an account and its places together without widening what either can read.
- **Date:** 2026-12-13
- **Affects:** R-001 to R-003, AC-001.1 to AC-001.12

## D-056 · Business rules · Cheap

- **Question:** How are the gaps from the second independent review of feature 001 settled?
- **Answer:** 11 findings from GLM-5.3-Flash, none blocking, all settled in the spec. The main ones: emails are matched in ordinary lower case, worked out in one place, older time zone names are accepted, and the two-account warning comes before any other redirect. The sign-in cookie always needs HTTPS, even in tests.
- **Decided by:** Agent default, awaiting the owner's approval of feature 001
- **Why:** The cookie point was tested on 2026-12-13. Over plain HTTP on 127.0.0.1, Chromium 159 and Firefox 159 kept a `__Host-` cookie and WebKit 27.2 dropped it. Over HTTPS all three kept it. Weakening the cookie for tests would mean testing something we don't ship. No third round, because the remaining points were one-line clarifications.
- **Date:** 2026-12-13
- **Affects:** R-001, AC-001.1, AC-001.3, AC-001.6, AC-001.10 to AC-001.12

## D-057 · Scope · Costly

- **Question:** Is the spec for feature 001 approved?
- **Answer:** Yes, with D-051 to D-056. That includes two changes to the frozen product spec: a switch for single-key shortcuts, and refusing text that is too long for a note. The rules for matching emails and passwords were listed as costly to reverse.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the whole list.
- **Date:** 2026-12-13
- **Affects:** feature 001, R-003, R-011

## D-058 · Architecture · Costly

- **Question:** How is feature 001 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: each page tells the server which account it was opened for, sign-in shows in place instead of using a return address, notes load when opened, the accounts role may add places but not read them, and browser tests run over HTTPS. The matching rules approved in D-057 are ADR 0008.
- **Decided by:** Agent default, agreed by the owner in D-092
- **Why:** The database rules, password cost, time zone check and address check were each tried on this computer on 2026-12-13. No new packages.
- **Date:** 2026-12-13
- **Affects:** feature 001, architecture

## D-059 · Architecture · Costly

- **Question:** Is the plan for feature 001 agreed?
- **Answer:** Yes, as in D-058, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the plan and its risks.
- **Date:** 2026-12-13
- **Affects:** feature 001

## D-060 · Journeys · Cheap

- **Question:** Which details of the sorting card were left open?
- **Answer:** On a phone the keyboard stays closed until the first step is tapped. The card shows an existing note, to read only. Changed words go at the start of the note, and if the note has no room, nothing is saved and the card offers the original words back. After "Undo" the card opens again as it was filled in. A save that got no answer can be tried again without being called "sorted elsewhere".
- **Decided by:** Agent default, awaiting the owner's approval of feature 002. These add detail to the frozen R-005
- **Why:** An open phone keyboard would cover the places, and the quickest path is one tap on a place. The usual reason to undo is a wrong place, so retyping the first step would punish a small slip. Refusing a full note follows D-052: text is never cut.
- **Date:** 2026-12-13
- **Affects:** R-005, AC-002.1 to AC-002.6, AC-002.13

## D-061 · Accessibility · Cheap

- **Question:** "Undo" after a tick lasts 5 seconds (R-006), but N-002 promises WCAG 2.2 AA, which asks for more time where there's a time limit. Which gives?
- **Answer:** Neither. The task counts as done at once, and the 5 seconds wait while the keyboard focus or mouse pointer is on "Undo". From 003 a task can also be reopened from Done at any time.
- **Decided by:** Agent default, awaiting the owner's approval of feature 002. This adds detail to the frozen R-006
- **Why:** Someone using a keyboard needs time to reach the button. Saving at once means closing the app never loses a tick.
- **Date:** 2026-12-13
- **Affects:** R-006, AC-002.9

## D-062 · Scope · Cheap

- **Question:** What can't be done between 002 and 003, and does this spec need an independent review?
- **Answer:** A ticked task can't be brought back after its 5 seconds, a filed task's note can't be read, and a mistaken thought can't be deleted. No spec review. The independent code review in `sdd-validate` still happens.
- **Decided by:** Agent default, awaiting the owner's approval of feature 002
- **Why:** Only pretend tasks exist until 008, and a temporary Done list would be thrown away. The feature doesn't change sign-in rules, and the database change only adds, so none of the triggers for a review apply.
- **Date:** 2026-12-13
- **Affects:** feature 002

## D-063 · Scope · Cheap

- **Question:** Is the spec for feature 002 approved?
- **Answer:** Yes, with D-060 to D-062, including the details they add to the frozen R-005 and R-006.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the whole list.
- **Date:** 2026-12-13
- **Affects:** feature 002, R-005, R-006

## D-064 · Architecture · Cheap

- **Question:** How is feature 002 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: each change of a task's state carries an ID made on the device, the words and note from before sorting are kept until the task next changes, a card waits for the server before the next one shows, and the half-filled card lives outside the screen.
- **Decided by:** Agent default, agreed by the owner in D-092
- **Why:** One ID settles both "was this already done?" and "has it changed since?". The database change, asking before Back, and selecting on tap were each tried on this computer on 2026-12-13. No new packages, and no one-way doors.
- **Date:** 2026-12-13
- **Affects:** feature 002, data model, architecture, every later change to a task

## D-065 · Architecture · Cheap

- **Question:** Is the plan for feature 002 agreed?
- **Answer:** Yes, as in D-064, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the plan and its risks.
- **Date:** 2026-12-13
- **Affects:** feature 002

## D-066 · Experience · Cheap

- **Question:** How should feature 003's lists, task details and Trash behave where the frozen spec leaves the shape open?
- **Answer:** A More page holds With others, Later, Done and Trash with counts, the same on phone and desktop. A task opens as a full page on a phone and as a panel beside the list on a desktop; a direct address is a page, and another account's task is not found. Done shows the last 90 days by the day it was done in the account's time zone. Trash purges at server start and once a day, in batches. Only http and https addresses in a note are links, and they open in a new tab. No state moves back to Unsorted by hand.
- **Decided by:** Owner accepted the recommendation
- **Why:** One More page avoids two different menus, the 720-pixel layout already decides page versus panel, and a daily batch keeps the purge cheap. The owner replied "go" to the whole draft.
- **Date:** 2026-12-13
- **Affects:** feature 003, AC-003.4 to AC-003.9

## D-067 · Experience · Cheap

- **Question:** Do the three quick actions on a card sit behind one "More actions" control, or stay visible as a second row?
- **Answer:** Behind one "More actions" control, so the card stays short and File it stays above the keyboard.
- **Decided by:** Owner accepted the recommendation
- **Why:** The three are not the quickest path. The owner replied "go" to option A.
- **Date:** 2026-12-13
- **Affects:** feature 003, AC-003.2

## D-068 · Scope · Cheap

- **Question:** Is the spec for feature 003 approved?
- **Answer:** Yes, with D-066 and D-067, and the build may be planned.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" after reading the draft and its one question.
- **Date:** 2026-12-13
- **Affects:** feature 003

## D-069 · Scope · Cheap

- **Question:** Is the plan for feature 003 agreed?
- **Answer:** Yes, as in D-066 and D-067, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the approach and its risks. There are no one-way doors.
- **Date:** 2026-12-13
- **Affects:** feature 003, plan and design

## D-070 · Business rules · Cheap

- **Question:** How should projects behave where the frozen spec leaves it open?
- **Answer:** "What's next?" is asked only if Ready is still open when the 5 seconds end, and never takes focus. Stuck projects come first in the list, then by name. Finished projects are listed in Done for 90 days. A finished project holds no unfinished tasks, so one that is reopened or restored leaves it and says so. Deleting a project "with its tasks" includes its done ones, after saying how many. They are listed in Trash one by one, so one can be restored alone. Undoing a card keeps a project it created if that project has changed since. Settings moves from the menu into More.
- **Decided by:** Owner accepted the recommendation. These add detail to the frozen R-005 to R-008
- **Why:** A question that pops up on another screen interrupts. Stuck projects are what the screen is for. Done already holds finished things, so no new list is needed. Moving a task back to life shouldn't quietly reopen a whole project. Four menu links fit a phone, and the screens already put Settings in More.
- **Date:** 2026-12-13
- **Affects:** feature 004, R-005 to R-008, AC-004.4, AC-004.6, AC-004.8, AC-004.10

## D-071 · Scope · Cheap

- **Question:** Does the spec for feature 004 need an independent review?
- **Answer:** No. The independent code review in `sdd-validate` still happens.
- **Decided by:** Owner accepted the recommendation
- **Why:** It doesn't touch sign-in, payments or new personal data, and the database change only adds. Only pretend tasks exist until 008.
- **Date:** 2026-12-13
- **Affects:** feature 004

## D-072 · Scope · Cheap

- **Question:** Is the spec for feature 004 approved?
- **Answer:** Yes, with D-070 and D-071, including the details they add to the frozen R-005 to R-008. The plan also looks into two browser tests that failed once on a busy computer: a lost first letter on the card, and a task that stayed in a list.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the draft and its seven choices.
- **Date:** 2026-12-13
- **Affects:** feature 004, R-005 to R-008

## D-073 · Architecture · Cheap

- **Question:** How is feature 004 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: stuck is worked out and never stored, a project in Later hides its tasks without changing them, changes take turns within an account, the server says when a choice is needed, and words typed for a next step are kept in memory per project. Two bugs found while testing are fixed first: a lost letter on the sort card, and focus that jumps back to a task that was closed.
- **Decided by:** Agent default, agreed by the owner in D-074
- **Why:** The database change, its undo and the lock were tried on this computer on 2026-12-13, and both bugs were reproduced. No new packages, and no one-way doors.
- **Date:** 2026-12-13
- **Affects:** feature 004, architecture, every later change to a task

## D-074 · Scope · Cheap

- **Question:** Is the plan for feature 004 agreed?
- **Answer:** Yes, as in D-073, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the approach and its risks. There are no one-way doors.
- **Date:** 2026-12-13
- **Affects:** feature 004, plan and design

## D-075 · Business rules · Cheap

- **Question:** A Later task with a due date comes back as a loose end, and the frozen rule removes its dates. What happens to the due date?
- **Answer:** The line added to its note names the due date as well as the project.
- **Decided by:** Owner accepted the recommendation. This adds detail to the frozen R-009 and data model
- **Why:** Losing a deadline without a word would break trust in the list. The other choice is to let loose ends keep a due date and have the card start with it. That saves retyping, but changes the frozen rule that nothing in Unsorted has dates. Choose it if Later things often have deadlines. Things and OmniFocus keep the deadline as a separate date when a start date arrives (checked in their help pages on 2026-12-14), but neither sends the task back to be sorted.
- **Date:** 2026-12-14
- **Affects:** feature 005, R-009, data model, AC-005.4

## D-076 · Business rules · Cheap

- **Question:** How should dates behave where the frozen spec leaves it open?
- **Answer:** On a phone, a closed place in Ready says what is overdue or due today. "Coming back" lists both Ready and Later tasks, and Later ones stay in Later too. "Make ready" and "Reopen" mean now, so they drop a bring-back date that is still ahead and say so. A task due today can't be put away past today, but an overdue one can. A Later task inside a Later project waits until the project is active, then goes to Unsorted. The line about what a returning task lost goes first in its note, and is left out if the note is full. A bring-back date stops showing once its day has come. Years run from 2000 to 2099. Date fields are the browser's own.
- **Decided by:** Owner accepted the recommendation. These add detail to the frozen R-005 to R-009
- **Why:** One place is open at a time on a phone, so something overdue in a closed one would go unseen. A task someone just made ready shouldn't vanish. R-007 already hides everything in a Later project. Text is never cut (D-052), and a return can't stop to ask. The browser's own fields work by touch and keyboard, and need no new package.
- **Date:** 2026-12-14
- **Affects:** feature 005, R-005 to R-009, AC-005.1 to AC-005.10

## D-077 · Scope · Cheap

- **Question:** Does the spec for feature 005 need an independent review?
- **Answer:** No. The independent code review in `sdd-validate` still happens, and looks hardest at AC-005.4, the one change the app makes by itself.
- **Decided by:** Owner accepted the recommendation
- **Why:** It doesn't touch sign-in, payments or new personal data, and the database change only adds. Only pretend tasks exist until 008.
- **Date:** 2026-12-14
- **Affects:** feature 005

## D-078 · Scope · Cheap

- **Question:** Is the spec for feature 005 approved?
- **Answer:** Yes, with D-075 to D-077, including the details they add to the frozen R-005 to R-009.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the draft, its choices and its one question.
- **Date:** 2026-12-14
- **Affects:** feature 005, R-005 to R-009

## D-079 · Architecture · Cheap

- **Question:** How is feature 005 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: the server works out today in the account's time zone and says it with every answer. A hidden Ready task is only left out of lists. A Later task returns when its account next asks for anything, under the account's lock, with no nightly job. Dates use the browser's own fields, and clashes are judged when a field is left, not on each key.
- **Decided by:** Agent default, agreed by the owner in D-080
- **Why:** The database change, its undo and four devices at the same moment were tried on this computer on 2026-12-14. So was typing dates in all three browser engines, which report wrong days such as the year 0120 while a year is being typed. No new packages, and no one-way doors.
- **Date:** 2026-12-14
- **Affects:** feature 005, architecture, every task and project request

## D-080 · Scope · Cheap

- **Question:** Is the plan for feature 005 agreed?
- **Answer:** Yes, as in D-079, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the approach and its risks. There are no one-way doors.
- **Date:** 2026-12-14
- **Affects:** feature 005, plan and design

## D-081 · Business rules · Cheap

- **Question:** Someone skips a step and reaches the end of the reset. What happens?
- **Answer:** Before it ends, it names the skipped steps and offers "Do them now" or "End without counting".
- **Decided by:** Owner accepted the recommendation. This changes the frozen R-010, which ended the reset at once
- **Why:** A step skipped by accident, or for lack of time, would cost the whole week, because a new reset starts again from step 1 and asks steps 2, 4 and 5 afresh. The success measure needs 4 counted weeks of 6, so one slip matters. The cost is one more screen, seen only by someone who skipped. Keep the frozen rule if that screen feels like nagging.
- **Date:** 2026-12-14
- **Affects:** feature 006, R-010, AC-006.2, AC-006.8

## D-082 · Business rules · Cheap

- **Question:** How should the weekly reset behave where the frozen spec leaves it open?
- **Answer:** Step 2 runs from this weekday last week to this weekday next week. A stuck project can be left for the end of step 3. Steps 4 and 5 fix their items when they open. Putting something in Later counts as looking at it, and isn't asked about in the same reset. If an answer in step 4 or 5 leaves a project stuck, "What's next?" is asked there, and "Not now" still counts. Steps 3 to 5 have no Undo, but a line says what happened, with "Open". A reset that runs over Saturday midnight counts for the new week, and the finish screen names the week. The finish screen says only what is true at that moment. The reminder first shows on the first reset day after the day of sign-up. "Resets finished" includes this week, and the week of the first sort is remembered even if that task is deleted. An account from before this feature starts at its next sort.
- **Decided by:** Owner accepted the recommendation. These add detail to the frozen R-010
- **Why:** Counting exactly 7 days would lose what was finished after last Sunday's reset. Steps 4 and 5 come after the project check, so without the question a "finished" reset could leave projects stuck, which is what it exists to prevent. Without fixed items, each "Keep" would bring in an eleventh. Asking about something put in Later minutes ago is the homework feeling in risk 9. Trash empties after 30 days, so the first week can't be worked out from tasks.
- **Date:** 2026-12-14
- **Affects:** feature 006, R-006, R-010, data model, AC-006.4 to AC-006.14

## D-083 · Scope · Cheap

- **Question:** Does the spec for feature 006 need an independent review?
- **Answer:** No. The independent code review in `sdd-validate` still happens, and looks hardest at which week a reset counts for.
- **Decided by:** Owner accepted the recommendation
- **Why:** It doesn't touch sign-in, payments or new personal data, and the database change only adds. Only pretend tasks exist until 008.
- **Date:** 2026-12-14
- **Affects:** feature 006

## D-084 · Scope · Cheap

- **Question:** Is the spec for feature 006 approved?
- **Answer:** Yes, with D-081 to D-083, including the changes they make to the frozen R-010.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the draft, its choices and its one question.
- **Date:** 2026-12-14
- **Affects:** feature 006, R-010, data model

## D-085 · Architecture · Cheap

- **Question:** How is feature 006 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: an answer is the same change to the task as on its own list, and only "still waiting" and "keep" are saved by the reset. Progress is one result for each step. The server decides when a step is clear and which week counts, and reading never moves a reset. The first week and a dismissed reminder have their own small table, because the part of the server that handles tasks can't read accounts.
- **Decided by:** Agent default, agreed by the owner in D-086
- **Why:** The database change, its undo, each rule and five starts at the same moment were tried on this computer on 2026-12-14. Saving answers twice would let the reset and the task disagree. No new packages, and no one-way doors.
- **Date:** 2026-12-14
- **Affects:** feature 006, data model, architecture, adding a step

## D-086 · Scope · Cheap

- **Question:** Is the plan for feature 006 agreed?
- **Answer:** Yes, as in D-085, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the approach and its risks. There are no one-way doors.
- **Date:** 2026-12-14
- **Affects:** feature 006, plan and design

## D-087 · Access · Cheap

- **Question:** How should password change, the pause and the reset link behave where the frozen spec leaves it open?
- **Answer:** Wrong current passwords in Settings get the same limit as sign-in, 10 in 15 minutes, on a separate count. The pause runs from the 10th failed try, tries during it don't extend it, and a right sign-in clears the count. A reset link signs the person in and ends a pause. Only the newest link works, only setting a password uses it up, and a password change cancels it. Failed tries are deleted within a day and hold no readable email. The new page is called "Choose a new password", and the code says `PasswordLink`, because "reset" already means the weekly reset.
- **Decided by:** Owner accepted the recommendation (D-090). It changes the frozen R-001 and the privacy table, which kept failed tries for 30 days
- **Why:** Without a limit in Settings, someone holding an unlocked phone could guess the password without end. A shared count would let a stranger on the network stop a signed-in person changing their password. If a link didn't end a pause, someone being blocked on purpose would still be locked out. Message apps open links to show a preview, so opening can't use one up. Nothing in the app shows old failed tries, so keeping them for 30 days has no use, and people sometimes type a password in the email box.
- **Date:** 2026-12-15
- **Affects:** feature 007, R-001, privacy, data model, AC-007.2 to AC-007.6

## D-088 · Access · Costly

- **Question:** What does removing an account do?
- **Answer:** A command names the account and the copy of the app, and needs the email typed to confirm. Then everything goes at once, with no undo and no Trash. Copies of the database made by 008 keep it until they're replaced.
- **Decided by:** Owner accepted the recommendation (D-090)
- **Why:** It's already in the permissions table. "Removed" should mean gone, and typing the email stops a slip. A grace period would add a hidden state to every sign-in, for a command only the owner can run.
- **Date:** 2026-12-15
- **Affects:** feature 007, AC-007.8

## D-089 · Access · Cheap

- **Question:** How are the gaps from the independent review of feature 007 settled?
- **Answer:** 21 findings from GLM-5.3-Flash, 1 marked as blocking and 3 as costly later. All are settled in the spec. The main ones: failed tries are counted by the matched email, not the typed one. A pause in Settings refuses the right password too. A sign-in with the old password that overlaps a reset link leaves no session, as with a password change. The length is checked before the current password. The link survives a reload, because phones reload a page after a visit to a password manager. Not done: a limit on sign-in tries across all emails, which would be new behaviour.
- **Decided by:** Owner accepted the recommendation (D-090)
- **Why:** Each had one reading that fitted R-001. A repeat after a lost answer counts as a new try, because 10 tries leave plenty of room and remembering answers would add more to get wrong. No second round, because the fixes mostly copy a rule from one place to its twin, and the code gets its own security review.
- **Date:** 2026-12-15
- **Affects:** R-001, R-003, AC-007.1 to AC-007.8

## D-090 · Scope · Costly

- **Question:** Is the spec for feature 007 approved?
- **Answer:** Yes, with D-087 to D-089. That includes the changes to the frozen R-001 and the privacy table, and that removing an account can't be undone.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "go" to the summary, which listed the removal and the three changes to the frozen spec.
- **Date:** 2026-12-15
- **Affects:** feature 007, R-001, R-003, privacy, data model

## D-091 · Architecture · Cheap

- **Question:** How is feature 007 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: a try is written down before its password is checked. Signing in, changing the password, using a link and removing an account take turns on the account's row. The running server has no permission to make a link or remove an account, only the commands do. The link's secret sits after the `#`, which is never sent. Checking who is signed in no longer clears the cookie, because that could wipe a newer one from another tab.
- **Decided by:** Agent default, agreed by the owner in D-092
- **Why:** The database change, its undo, the permissions, 60 tries at the same moment, both sign-in races and removing a full account were tried on this computer on 2026-12-15. Gemini 4 Neon then reviewed the design and found 14 problems, 6 marked as blocking the build. All are fixed in the design, and the two that depended on how a library behaves were tested first. No new packages, and no one-way doors.
- **Date:** 2026-12-15
- **Affects:** feature 007, data model, architecture, the 001 cookie test

## D-092 · Scope · Cheap

- **Question:** Is the plan for feature 007 agreed?
- **Answer:** Yes, as in D-091, and the build may start.
- **Decided by:** Owner accepted the recommendation
- **Why:** The owner replied "next" to the approach, its risks and the estimate. There are no one-way doors.
- **Date:** 2026-12-15
- **Affects:** feature 007, plan and design

## D-093 · Operations · Costly

- **Question:** How should the live app run, and how should updates and database copies work?
- **Answer:** A separate live copy in `/home/prateekdwivedi/taskapp-live`, with a background service named `taskapp-live`, a database container `taskapp-live-db`, and its own fixed Tailscale address `https://prateek-ubuntu.tailbfa444.ts.net:10444`. Updates are one command run by the owner or their agent; it copies and checks the live database first, keeps the last 10 owner-only copies, and restores the previous version and data if the new one fails. Starting, stopping and reading logs are also one command each. The live copy starts empty, with no preview data.
- **Decided by:** Owner accepted the machine-wide changes and the fixed address; the folder names, one-command update, 10 copies and empty start are agent defaults.
- **Why:** The live app must survive reboots and keep real tasks apart from the preview. The address is fixed because sign-in and the Home Screen icon follow it (ADR 0006). A command costs less than unattended deployment and can stop before a bad change lands. Local copies are the only protection against a database change losing data; off-disk copies stay parked (D-042).
- **Date:** 2026-12-15
- **Affects:** feature 008, N-003, N-004, N-005, N-007, ADR 0006

## D-094 · Operations · Cheap

- **Question:** How are the operational ambiguities in feature 008 settled after the independent spec review?
- **Answer:** The update stops the live app before taking a copy, takes a copy before every update (not only database changes), and checks it by restoring it into a throwaway database. It deploys a clean commit from the owner's `main` branch, builds it, and runs the browser-free project checks before switching. The update holds an exclusive lock, rolls back on build, start or health failure, and leaves live stopped with the copy named if going back itself fails. Copies are pruned only after a healthy update, keeping the last 10 and never the active rollback copy. The service is a systemd user unit with lingering already enabled. The database uses its own Docker volume; its container uses `unless-stopped` so an unexpected stop recovers, while a deliberate maintenance stop stays stopped. The Tailscale mapping is registered once and never changed by start, stop or update. Logs go to the rotating systemd journal, and the log command reads recent lines without following. The live commands reuse 007's reset-link and remove-account commands against the live settings and database. The server keeps Secure `__Host-` cookies behind Tailscale's plain-HTTP loopback proxy. Host files are owner-only; the database volume belongs to the container's PostgreSQL user.
- **Decided by:** Agent default
- **Why:** The spec had more than one safe reading for data loss windows, rollback, the service, secrets, logs and existing commands. These choices keep the live data safe, keep the owner's machine and other apps untouched, and avoid adding a dependency or a second deploy system.
- **Date:** 2026-12-15
- **Affects:** feature 008, N-003, N-004, N-005, N-007

## D-095 · Access · Costly

- **Question:** Which database passwords does the running live service receive?
- **Answer:** Only the accounts and product passwords, in the service's settings file. The owner password and the database container's superuser password live in a separate owner-only admin file used by setup, update and the owner commands. The running service never receives either.
- **Decided by:** Agent default
- **Why:** The database roles already stop the server from changing an email, making a reset link or removing an account (D-091). Keeping the owner and superuser passwords out of the service process is the same boundary in the operating system, and costs one more file.
- **Date:** 2026-12-15
- **Affects:** feature 008, N-003, N-004

## D-096 · Architecture · Costly

- **Question:** Is the live deployment layout in feature 008's plan agreed?
- **Answer:** Yes: immutable releases under `taskapp-live` selected by a `current` symlink; a systemd user unit with lingering; a separate live database container and volume; stop, copy, check, migrate and switch on update, with rollback; the last 10 owner-only copies; runtime and admin secrets split. Recorded in [ADR 0009](../../docs/adr/0009-live-copy-releases.md).
- **Decided by:** Owner accepted the recommendation ("go") to the plan summary.
- **Why:** It keeps real use apart from the preview and makes rollback a symlink switch instead of a rebuild. It adds no package or database migration, and the owner already approved the live machine changes and address in D-093.
- **Date:** 2026-12-15
- **Affects:** feature 008, N-003, N-004, N-005, N-007

## D-097 · Experience · Cheap

- **Question:** How should changing places work where the frozen R-004 leaves it open?
- **Answer:** Places are changed in a "Places" section at the top of Settings. A new place goes at the end, with the first colour no other place has. Choosing a colour another place has swaps the two and says so. Places move by dragging with a mouse or a finger, and by "Move up" and "Move down" buttons for the keyboard and screen readers. Names lose spaces at either end, and no place but Anywhere can be called Anywhere. Deleting asks first with the number of tasks, in any state, that will move to Anywhere, then says how many did. There is no undo for it. Every change saves straight away, except a name, which saves on its button or Enter.
- **Decided by:** Agent default, except dragging, which the owner added ("go, add dragging")
- **Why:** With 8 places all 8 colours are used, so without a swap no colour could ever change. The agent proposed buttons only, to avoid a new package or a lot of hand-made code. The owner wants dragging as well, so the buttons stay for keyboard and screen readers, and the plan weighs a package against hand-made code. Undo would mean remembering which tasks moved; asking first costs less.
- **Date:** 2026-12-15
- **Affects:** feature 009, R-004, AC-009.1 to AC-009.8

## D-098 · Business rules · Cheap

- **Question:** What does changing the time zone change?
- **Answer:** Only "today". Every saved date stays the same date, and what is overdue, due today, coming back, and the reset week follow the new zone. A Later task that already came back to Unsorted stays there. The zone is chosen from the full list the browser knows, and Settings offers this device's zone when it differs from the account's. Nowhere else mentions it.
- **Decided by:** Agent default
- **Why:** Dates are days without a time (R-009), so moving them would change what the person wrote. Undoing a return to Unsorted would mean guessing what was sorted since. One line in Settings is enough for someone who travels, without nagging on every screen.
- **Date:** 2026-12-15
- **Affects:** feature 009, R-009, AC-009.9

## D-099 · Business rules · Cheap

- **Question:** How does a reset day change work, given that past weeks keep their dates?
- **Answer:** "Until the new day next comes round" means after today, so the current reset week ends the day before the next one and lasts 1 to 13 days. Settings says when this week ends and when the new weeks start. Choosing again before then replaces the change, and choosing the current day cancels it. Each change is kept, with the first day it starts a week, so past weeks and "Resets finished" can be worked out. "Resets finished" counts reset weeks of any length. A dismissed reminder stays hidden for the whole stretched week. The first reminder after sign-up follows the new day.
- **Decided by:** Agent default. Adds detail to the frozen R-010
- **Why:** Starting the new week today would split today across two weeks, and a reset done this morning could land in the wrong one. Keeping each change is the only way past weeks keep their dates without storing every week. A change during the six measured weeks shifts the target dates by a few days, which the success measure already allows by counting reset weeks.
- **Date:** 2026-12-15
- **Affects:** feature 009, R-010, success measure, data model, AC-009.10, AC-009.11

## D-100 · Scope · Cheap

- **Question:** Does the spec for feature 009 need an independent review?
- **Answer:** No. The independent code review in `sdd-validate` still happens, and looks hardest at which week a reset counts for after a reset day change.
- **Decided by:** Agent default
- **Why:** It doesn't touch sign-in, payments or new personal data. The database change adds a table, a column and rules that every saved place already meets. Moving tasks to Anywhere is something the person asks for, after being told how many.
- **Date:** 2026-12-15
- **Affects:** feature 009

## D-101 · Scope · Cheap

- **Question:** Is the spec for feature 009 approved?
- **Answer:** Yes, with D-097 to D-100 and dragging added to reordering, including the detail they add to the frozen R-004, R-009 and R-010.
- **Decided by:** Owner, who replied "go, add dragging" to the draft
- **Why:** The draft offered buttons only for reordering. The owner kept the rest and asked for dragging too.
- **Date:** 2026-12-15
- **Affects:** feature 009, R-004, R-009, R-010, data model

## D-102 · Architecture · Cheap

- **Question:** How is feature 009 built?
- **Answer:** As in its `plan.md` and `design.md`. The main choices: the database keeps places valid, every place change takes the account's turn, deleting a place moves its tasks to Anywhere in the same transaction, the reset day is a short history of changes read by one pure function, the time zone is one column the accounts role may now change, and dragging is our own Pointer Events code beside "Move up" and "Move down".
- **Decided by:** Agent default, agreed by the owner ("next")
- **Why:** The migration, its undo and a redo were tried on this computer on 2026-12-15 against migrations 0001 to 0008. On npm the same day, the drag packages were either two years without a release, before 1.0 and three days old, not made for React, or weak on phones. No new packages, and no one-way doors.
- **Date:** 2026-12-15
- **Affects:** feature 009, data model, architecture

## D-103 · Scope · Cheap

- **Question:** Which model builds feature 009?
- **Answer:** Gemini 4 Neon, instead of the usual builder in `docs/sdd/models.md`. So Gemini can't review it, and the backup reviewer (GLM 5.3 Flash) does the review in `sdd-validate`.
- **Decided by:** Owner ("build it this time with google neon model")
- **Why:** The owner's choice for this feature. The rule that the reviewer is a different family from the builder still holds.
- **Date:** 2026-12-15
- **Affects:** feature 009, build and validation

## D-104 · Edge states · Cheap

- **Question:** How does the app know it's offline?
- **Answer:** A request that fails to arrive, or gets no answer in 10 seconds. The browser's "online" flag only prompts an earlier try.
- **Decided by:** Agent default
- **Why:** Phones often say they're online on a captive or dead Wi-Fi. The 10 seconds matches AC-001.7.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-003, R-011

## D-105 · Data · Cheap

- **Question:** When does a thought caught offline count as caught?
- **Answer:** When the server gets it, as today. The thoughts still arrive in the order they were added.
- **Decided by:** Agent default
- **Why:** Device clocks can be wrong, and nothing in version 1 depends on the exact moment. Sending the device's time later is a small change if it matters.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-003

## D-106 · Privacy · Costly

- **Question:** Thoughts wait for an account whose session ended, and someone signs in to a different account on that browser. What happens?
- **Answer:** The sign-in page says how many are waiting, and that signing in to another account discards them. If that happens they're removed from the device before the other account sees anything.
- **Decided by:** Agent default. Adds detail to the frozen R-003, and matches AC-001.11 and AC-001.12
- **Why:** R-003 says a different account never sees or sends them. Sign-up and new-password links follow the same rule (D-115). Keeping them hidden for the first account would leave one person's words on a shared device indefinitely. The warning means nobody loses them by surprise.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-003

## D-107 · Edge states · Cheap

- **Question:** Can someone sign out with no connection?
- **Answer:** No. As in AC-001.2, it says they're still signed in and offers "Try again". Nothing is removed from the device until the server confirms. Changed after the spec review, which found the first answer ("Sign out is off") contradicted AC-001.2.
- **Decided by:** Agent default
- **Why:** Only the server can end the session. Clearing the device first would destroy waiting thoughts while leaving a session that still works.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-001, R-003

## D-108 · Architecture · Costly

- **Question:** How does an update reach a device that has the app saved for offline use?
- **Answer:** The device keeps one whole version of the app's files and switches to a newer one only as a whole: when a tab loads from scratch, or comes back to the front with nothing unsaved in any tab (typing, a changed card or form, an open question, an Undo, or thoughts held only in memory). Otherwise a quiet line offers "Reload". The old version's files stay until no tab uses them. The server keeps accepting thoughts sent by older versions, and a newer version reads thoughts stored by an older one without loss.
- **Decided by:** Agent default. Adds detail to the frozen R-011
- **Why:** A phone can sit offline for days with an old version and waiting thoughts. Switching silently at safe moments keeps the screen uncluttered; never switching mid-typing keeps typed words safe.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-011, architecture

## D-109 · Privacy · Costly

- **Question:** What is kept on the device for offline reading, and for how long?
- **Answer:** The last loaded version of each screen this device opened, for the signed-in account only (what counts as a screen is D-114). It's removed on confirmed sign-out, when the server says the session ended, when another account signs in or signs up, and when the newest copy is over 30 days old. Waiting thoughts have no age limit: they go when sent, removed or discarded.
- **Decided by:** Agent default. Adds detail to the frozen R-011
- **Why:** R-011 asks for the last loaded version. 30 days is the session length in R-001, so a copy older than that belongs to a session that has surely ended.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-011, privacy

## D-110 · Design · Cheap

- **Question:** How does someone add the app to the Home Screen?
- **Answer:** Steps in Settings for the device in use, and the browser's own way of adding it. No install button of our own. The icon is the current app icon, named "Task app".
- **Decided by:** Agent default
- **Why:** iPhones don't let a page offer an install button, so steps are needed anyway, and one way on every phone is less clutter. The name stays the working name until the naming advice in Phase 3 (D-029).
- **Date:** 2026-12-16
- **Affects:** feature 010, R-011

## D-111 · Scope · Cheap

- **Question:** Does the spec for feature 010 need an independent review?
- **Answer:** Yes, by both reviewers.
- **Decided by:** Agent default
- **Why:** It keeps task words on the device and changes what signing out and a lapsed session do, which is personal data and sign-in (`docs/sdd/models.md`).
- **Date:** 2026-12-16
- **Affects:** feature 010

## D-112 · Edge states · Cheap

- **Question:** Which failures leave a thought "Waiting to send", and which "Not saved"?
- **Answer:** Any connection problem, a page that isn't from this app, or a server error means waiting, sent again by itself. Only the app refusing the thought itself means "Not saved", with "Try again" and a new "Remove" that works offline. Later thoughts still send past a refused one. Beside the box, one line counts waiting thoughts; Unsorted lists them. This replaces AC-001.7's "Not saved" for connection problems, its warning before closing the page (kept only when the device can't store thoughts), and AC-001.8's "may be out of date" notice when offline.
- **Decided by:** Agent default, after the spec review
- **Why:** Both reviewers found a server restart or a Wi-Fi sign-in page would otherwise leave thoughts stuck as "Not saved". Once thoughts are kept on the device, a refused one would stay forever without "Remove". Holding later thoughts behind a refused one would stop all sending for days.
- **Date:** 2026-12-16
- **Affects:** feature 010, AC-001.7, AC-001.8, R-003

## D-113 · Architecture · Costly

- **Question:** How are waiting thoughts kept and sent across tabs and versions?
- **Answer:** Every thought is written to the device as it's added, before sending. One set per browser, labelled with its account and shared by all tabs. One tab sends at a time, oldest first. A newer version reads what an older one stored without loss. No age limit.
- **Decided by:** Agent default, after the spec review
- **Why:** Writing only after a failure loses a thought if the phone locks during a hung request. Two tabs sending at once could reverse the order. An update is exactly when old offline thoughts are being sent, so it can't be the moment they're lost.
- **Date:** 2026-12-16
- **Affects:** feature 010, AC-001.12, R-003

## D-114 · Architecture · Costly

- **Question:** What exactly is a saved copy, and how does the app open with one?
- **Answer:** The data, not the drawn page, kept in the browser's own database and labelled with the account. Saved: each main screen (Ready, Unsorted, the lists, Projects, More, Settings), the signed-in account with its time zone and the server's "today", and the last 50 task or project pages opened, with any notes opened. Sorting and the weekly reset aren't saved. The app opens from the saved copy at once and checks the server behind it. "As of" is per screen. If storage fills, saved copies go first. The app's offline files hold no account data.
- **Decided by:** Agent default, after the spec review
- **Why:** Waiting up to 10 seconds to discover dead Wi-Fi would break the 1-second open in N-001. Keeping data rather than pages lets one copy feed counts and menus. A limit of 50 pages keeps storage small on a phone. Sorting and the reset change things at every step, so a read-only copy is no use there.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-011, N-001, privacy

## D-115 · Privacy · Costly

- **Question:** Do sign-up and new-password links follow the same rule as sign-in for waiting thoughts?
- **Answer:** Yes. They show the same warning. A new password for the same account sends them. Signing up, or another account's new password, removes them first. Offline, these pages can't be sent and recover by themselves when the connection returns.
- **Decided by:** Agent default, after the spec review
- **Why:** Otherwise a shared browser could send one person's thoughts into another person's new account.
- **Date:** 2026-12-16
- **Affects:** feature 010, R-001, R-002, R-003

## D-116 · Scope · Cheap

- **Question:** What did the independent review of feature 010's spec find?
- **Answer:** Gemini 4 Neon found 20 points and GLM 5.3 Flash 24, overlapping heavily. All were settled in the spec as D-107, D-108, D-109, D-112 to D-115, or one-line clarifications (Home Screen opens on Ready in standalone mode, device-local Settings work offline, the account is never named on sign-in, controls that are off stay reachable by keyboard). None were dropped. The exact Android and iPhone menu names are left to validation on real phones rather than written from memory.
- **Decided by:** Agent default
- **Why:** None needed the owner's taste; each had one choice that keeps thoughts safe and private.
- **Date:** 2026-12-16
- **Affects:** feature 010

## D-117 · Scope · Cheap

- **Question:** Is the spec for feature 010 approved?
- **Answer:** Yes, with D-104 to D-116, including the detail they add to the frozen R-001, R-003 and R-011, and the changes to AC-001.7, AC-001.8 and AC-001.12. No second review round.
- **Decided by:** Owner ("approve")
- **Date:** 2026-12-16
- **Affects:** feature 010, R-001, R-003, R-011, feature 001

## D-118 · Architecture · One-way door

- **Question:** How is feature 010 built, and how do we stay able to fix or remove the offline part?
- **Answer:** As in its `plan.md` and `design.md`. Thoughts are written to the device before sending, one tab sends at a time, one place decides "offline", screens open from saved copies, and a small service worker of our own keeps one whole version of the app's files. The worker stays at `/sw.js` with scope `/` and has an off switch, and the device's stored thoughts are carried forward by every later version ([ADR 0010](../../docs/adr/0010-offline-files-and-device-thoughts.md)).
- **Decided by:** Owner accepted the recommendation ("go")
- **Why:** Without offline app files the Home Screen icon can't open with no connection. A fixed address and a carried-forward store are what keep later updates from stranding a worker or losing thoughts. No database change and no new package.
- **Date:** 2026-12-16
- **Affects:** feature 010, architecture, every later release

## D-119 · Scope · Cheap

- **Question:** What did the independent code review of feature 010 find, and what was done?
- **Answer:** Gemini 4 Neon and GLM 5.3 Flash reviewed the branch. Fixed, each with a test first: a task page dropped a place or project cleared on another device; "Start sorting" on Ready counted thoughts the server didn't have; sign-in, sign-up and the new-password form didn't go offline in place; a send that failed while a wake-up arrived waited up to a minute; a saved copy too big for a full disk made the device stop keeping thoughts; signing out in one tab let another tab write the old account's copies back, and a tab left on another account could clear the new account's copies; a switch of account was saved a second late; a slow start could show a saved account after the server had said signed out; signing out deleted another account's waiting thoughts; the offline line used the device's time zone until Settings was opened; typed changes outside the box and sorting's Undo didn't stop an update; a clean tab could reload under someone reading it; a tab with unsaved work wasn't told after another tab switched, and couldn't reach its old files. To keep the sign-in form usable, sending pauses once the server says the browser is signed out (a send could only be refused), and a sign-in form that turns offline checks the session once more at once. Left, as minor: a non-quota storage error keeps the page on memory until reload; future database versions need `blocking` handling (noted for the first version 2); on a phone, tapping an offline Settings list may still open its picker (checked on real phones).
- **Decided by:** Agent default
- **Why:** Each fix follows the frozen criteria. Two readings were chosen: sign-out removes the thoughts of the account the person was asked about, not another tab's account, whose thoughts wait for it as AC-010.5 says; and a new version found while a clean tab is in use waits until the tab next loads or comes to the front, as AC-010.10 says.
- **Date:** 2026-12-16
- **Affects:** feature 010, AC-010.2 to AC-010.8, AC-010.10

## D-120 · Design · Costly

**Supersedes D-026.**

- **Question:** Which look should the app have now that version 1 works?
- **Answer:** "Studio with Poster colours": Studio's layout (a menu column on the left on a desktop, a bar at the bottom on a phone, round tick boxes, rounded cards) with each place in its full colour from D-026. Chosen from six mock-ups in [design/new-look.html](../product/design/new-look.html). It changes how screens look and where the menu sits, not what they do.
- **Decided by:** Owner ("B with A's colours", then "go")
- **Why:** The owner found the built app basic. The build had drifted from D-026's picture: colour shrank to small squares, almost everything was underlined, and the header took a quarter of a phone screen.
- **Date:** 2026-12-17
- **Affects:** screens, R-011, feature 011

## D-121 · Tech · Cheap

- **Question:** Which font?
- **Answer:** Plus Jakarta Sans 400, 600, 700 and 800, from `@fontsource/plus-jakarta-sans` 5.3.1, served by the app, replacing Overpass. Latin only, WOFF2 only, at most 120 KB. The offline worker keeps it with the other files.
- **Decided by:** Owner ("go" to the look and the font)
- **Why:** The Studio look depends on it. Same publisher as the Overpass package, OFL 1.1, released December 2026. Serving it ourselves keeps "no outside fonts".
- **Date:** 2026-12-17
- **Affects:** tech stack, feature 011

## D-122 · Design · Cheap

- **Question:** What details did the spec for feature 011 choose without asking?
- **Answer:** The menu column starts at the existing 720 pixel switch, with no third layout in between. On a desktop Tab reaches the menu before the catch box, because the menu now comes first on screen. Menu icons are small inline drawings, with no icon package. On a desktop the sorting card becomes one column with its buttons underneath. Text on a place colour is ink, never grey, to keep 4.5 to 1. The picture's extra words (a date line on Ready, "1 of 5") are not built.
- **Decided by:** Agent default
- **Why:** Each keeps the change to looks only, keeps N-002, and adds no package beyond the font.
- **Date:** 2026-12-17
- **Affects:** feature 011, screens

## D-123 · Design · Cheap

- **Question:** Should the new look have a dark mode, and how does a person choose it?
- **Answer:** Yes. Settings gets Appearance: Match device (the starting choice), Light or Dark. The choice is kept on each device, like the shortcut switch, and isn't sent to the server. Dark uses near-black `#121417` with a wash of each place colour on its card, and full place colour for names, counts, tick boxes and the chosen tile when sorting. No flash of the other mode while loading, and the phone's browser bar matches.
- **Decided by:** Owner asked for dark mode with a choice; the details are an agent default
- **Why:** Kept per device so there's no database or server change, and because the right mode depends on the screen in front of you. Full-colour blocks glare in the dark, so dark uses tints.
- **Date:** 2026-12-17
- **Affects:** feature 011, screens, R-011

## D-124 · Design · Cheap

**Changes D-123: no Appearance section in Settings.**

- **Question:** How does a person switch between light and dark?
- **Answer:** A sliding switch with a sun and a moon, beside the catch box on a phone and at the foot of the menu column on a desktop. Until it is first used on a device, the app follows that device's setting. After that it keeps the chosen mode on that device, with no way back to following the device. Sign-in screens have no switch and use the saved mode.
- **Decided by:** Owner ("1", from three samples on the looks page, after asking for a toggle like the Huddle app's instead of a setting)
- **Why:** One tap from every screen. Two states are clearer than three. Huddle's own toggle couldn't be checked, so samples were shown instead of copying it from memory.
- **Date:** 2026-12-17
- **Affects:** feature 011, screens, R-011

## D-125 · Scope · Cheap

- **Question:** Why did the built app drift from the chosen look, and is the spec for feature 011 approved?
- **Answer:** The look lived only in a picture that the spec said gave way to the text; every criterion was about behaviour, so no test guarded it; ten features each styled their own screens with no shared sizes; "44 by 44 touch targets" was read as 44 pixel tick boxes; and validation never put the app beside the picture. Feature 011 adds AC-011.12 so screenshot tests, a token check and a contrast test guard the look from now on. Side-by-side pictures at three milestones, shared building blocks and a second reviewer go in the plan. Approved with D-120 to D-124 and AC-011.12.
- **Decided by:** Owner ("add and approve")
- **Date:** 2026-12-17
- **Affects:** feature 011, R-011, every later feature with a screen

## D-126 · UX · Cheap

- **Question:** What do "Stop" and "Carry on" do on a desktop, where the step was already beside the list and both did nothing?
- **Answer:** The same as on a phone. "Stop" closes the step and leaves the list. "Carry on" opens the step again, beside the list. While a step is open, the list has no "Carry on". Opening Weekly reset shows the list first on both. The step also gets more room beside the list, because the sort card was squashed.
- **Decided by:** Default
- **Why:** AC-006.1 says opening it offers "Carry on", on any device. One rule for both devices is easier to learn than a button that only moves focus. The cost is one more press on a desktop.
- **Date:** 2026-12-15
- **Affects:** feature 006, AC-006.1, R-010

## D-127 · Scope · Cheap

- **Question:** Which points from the later review of feature 006 by Gemini 4 Neon and Carbon are fixed, and which are left?
- **Answer:** Nine bugs are fixed, each with a test: a retry that could delete a project or another item, due tasks hidden by a bring back day already past, failures that said nothing, no "Skip this step" while sorting a card, no word when another device moved the reset, dead desktop buttons, no way back from a project on a desktop, and a start that told one account that another's reset ID was taken. Neon and GLM then reviewed the fixes. Their findings, and those of a re-check, are fixed too; the serious ones were a "Try again" that added a step instead of moving the project, one that could skip the next step, and a step 1 that couldn't clear after a failed skip. Left as they are: the layout changes by window width but the step list by kind of pointer, two resets can be made by two presses at once when there's nothing to do, and a finished project's page has no "Reopen".
- **Decided by:** Default
- **Why:** The ones left lose nothing and mislead nobody. Two empty resets in a week still count once.
- **Later:** Merged after features 007 to 010 on 2026-12-17. Since 010 (AC-010.6), a lost connection or a server error makes the whole reset wait for a connection, so "Not saved" with "Try again" now covers saves the server refuses. The finish screen's next reset day follows the reset day setting from 009 again, instead of a week after the one counted.
- **Date:** 2026-12-15
- **Affects:** feature 006, AC-006.1 to AC-006.4, AC-006.6 to AC-006.9, AC-006.11 to AC-006.13, AC-006.15

## D-128 · UX · Cheap

- **Question:** When does the phone's bottom menu bar step aside? The plan for feature 011 said "while a text field has focus".
- **Answer:** While a text field has focus and a keyboard has taken part of the screen, measured from the browser's visible height. With a hardware keyboard, or after the keyboard closes, the bar stays.
- **Decided by:** Default
- **Why:** The catch box keeps focus after a thought is added (AC-001.5), so hiding on focus alone takes the menu away. Tried it: 7 of the 8 tests in `thoughts.spec.ts` failed on a phone. AC-011.3 asks only that the bar never covers anything while the keyboard is open.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.3

## D-129 · Design · Cheap

- **Question:** The picture's lightest grey (unselected phone menu words, the catch box placeholder) is about 3.7 to 1 on its background, under N-002's 4.5. What grey is used?
- **Answer:** `#5B6673` as the quiet text colour, which passes 4.5 to 1. The picture's paler grey isn't used.
- **Decided by:** Owner accepted the recommendation ("go", at milestone 1)
- **Why:** N-002 wins over the picture; the difference is hard to see.
- **Date:** 2026-12-17
- **Affects:** feature 011, screens

## D-130 · UX · Cheap

- **Question:** AC-011.5 said the chosen place tile is "announced as pressed", but the tiles are radio buttons, announced as selected, and existing tests rely on that. Which wins?
- **Answer:** Keep the radio buttons. AC-011.5 now says "announced as selected".
- **Decided by:** Owner accepted the recommendation ("go", at milestone 1)
- **Why:** Same meaning for a screen reader user, no behaviour change, and no test churn.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.5

## D-131 · Design · Cheap

- **Question:** On Ready the picture shows a due date as a dark chip with white words, and fades a ticked task's words to half strength. AC-011.4 says project and date words are ink and every text on colour meets 4.5 to 1. Which is drawn?
- **Answer:** The spec. Date words are plain ink under the task (overdue stays bold and says "overdue"), and a ticked task's words are struck through in full-strength ink.
- **Decided by:** Default, to show the owner at milestone 2
- **Why:** Where the two differ the spec wins (plan 011, stop points), and half-strength words on a place colour fall under 4.5 to 1. Either is a small change if the owner prefers otherwise.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.4

## D-132 · Design · Cheap

**Changes D-131 for dates only.**

- **Question:** On Ready, is a due or overdue date plain ink words or the picture's dark tag?
- **Answer:** The picture's tag: ink background, white words, small rounded corners, as in "Due today". It keeps its words ("due today", "overdue"), so colour is not the only signal. A ticked task's words stay struck through in full-strength ink (D-131).
- **Decided by:** Owner accepted the recommendation ("go", at milestone 2)
- **Why:** The tag is far above 4.5 to 1, stands out when scanning, and keeps project and date on one line in desktop columns. AC-011.4's "ink, not grey" was there to rule out grey text, not tags.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.4

## D-133 · UX · Cheap

- **Question:** "What's next for…?" sticks to the bottom of the screen and slid up over the reset line's "Not this week". How is that fixed?
- **Answer:** It never rises above the reset line, and is never taller than the room under it, down to a floor of 10rem. When there is less room it scrolls inside, as it already did past 60% of the screen. It can still slide over tasks and the empty Ready's card, as feature 004 designed.
- **Decided by:** Default
- **Why:** The smallest change that keeps both the line's buttons and the question's answers reachable, with no words changed and the question still in view above the menu.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.4, AC-004.6, AC-006.9

## D-134 · Tooling · Cheap

- **Question:** Main gave feature 011 the kit's token check after this branch had already built its own, `scripts/check-look.ts`. Which one runs?
- **Answer:** Both, as two quick steps. The kit's check is "look tokens", with no baseline, because every stylesheet already passes it. The branch's check stays as "look tokens, strict".
- **Decided by:** Default
- **Why:** The branch's check catches what the kit's misses (the `font` shorthand, a raw value after a token, values over several lines), both take under a second, and removing it would mean deleting files without asking. Drop either later in one line.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.12

## D-135 · Tooling · Cheap

- **Question:** AC-011.8 asks that a place name of 40 characters still reads well, but the app allows 20 (AC-009.2). How is it tested?
- **Answer:** The hard-cases test stretches one place's name to 40 characters in the browser, as the places answer arrives. The limit stays 20.
- **Decided by:** Default
- **Why:** It holds the look to the harder case as written, without changing a business rule.
- **Date:** 2026-12-17
- **Affects:** feature 011, AC-011.8

## D-136 · Look · Cheap

- **Question:** The v1 polish found four places where the look had seams. Change them?
- **Answer:** Yes, all four: Stop sits beside the heading on weekly reset steps 2 to 5, as on step 1; a phone's sorting buttons line up with the fields; dropdowns are drawn as our fields, with our own arrow; and the shortcut list lines up its descriptions and no longer draws the dash in "1–8" as a key.
- **Decided by:** Owner, from before and after pictures
- **Why:** Each makes a screen match its siblings. The last replaces "the shortcut list stays as it is" from AC-011.7, which was there to keep feature 011 small.
- **Date:** 2026-12-17
- **Affects:** AC-011.5, AC-011.7, the sorting and Settings screenshot baselines

## D-137 · Behaviour · Cheap

- **Question:** AC-011.2 says the current menu item is marked, but not which one is current on the screens reached from More. Which is it?
- **Answer:** More, on With others, Later, Coming back, Done, Trash, Weekly reset and Settings.
- **Decided by:** Default, from the bug the owner asked to fix
- **Why:** Settings already worked this way, and so does a project's page under Projects.
- **Date:** 2026-12-17
- **Affects:** AC-011.2, risk 22
