# Learner screen-reader journeys

Tester: ______  Date: ______  Screen reader and version: ______
Browser: ______  Device: ______  Account: e2e-learner@example.test
Setup: run npm run seed:e2e and npm run seed:demo, then npm run dev (or the hosted copy).
Rules: use only the keyboard (or touch with the screen reader on phones).
Do not help. Write down the exact words the screen reader says at any confusing moment.

| # | Task | What to watch |
|---|------|---------------|
| 1 | Open the site and sign in | Skip link first? Form labels, "required", and error messages read? |
| 2 | Find the course on the dashboard and its progress | Is "0 of 3 required lessons completed" read? Is the progress bar named? |
| 3 | Open the course and list its headings | One H1, sensible H2/H3 order? |
| 4 | Open the lesson "Welcome to the course" | Breadcrumb, "Lesson 1 of 3", the H1 read first? |
| 5 | Move through the lesson by headings, then by lists | Lists announced with item counts? Link purpose clear? |
| 6 | Open the lesson "Reading a table" and read the table | Table named "Table 1"? Column headers read with each cell? Can the table be scrolled by keyboard? |
| 7 | Open the Course outline and jump to another lesson | Does the outline open with Enter? Is the current lesson announced? |
| 8 | Press "Mark lesson as complete" | Is the success message read once? Is focus sensible? |
| 9 | Use Previous and Next lesson links | Are the names clear? |
| 10 | Open Display settings, choose dark theme and 150% text, save | Groups announced? Is saving announced? |
| 11 | Sign out | Is the result clear? |

Screen readers to cover: NVDA + Chrome (Windows), JAWS + Chrome (Windows),
VoiceOver + Safari (iPhone), TalkBack + Chrome (Android). Also repeat tasks 4 and 6
at 200% and 400% browser zoom.

Result form (one per task and screen reader):
Task #:
Result: Done / Done with difficulty / Could not
Screen reader said (exact words at the confusing moment):
What was expected instead:
Severity: blocks work / slows work / cosmetic