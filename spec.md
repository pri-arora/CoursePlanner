# CoursePlanner — Product Spec

**Status:** Draft v1 · 2026-11-29
**What it is:** An LLM agent that does the baseline work of a University of Chicago College academic adviser. Its main job is helping a student design a course of study. It draws on the College Catalog and on course feedback that students contribute.

---

## 1. Summary

A student fills out a short profile, optionally filled in automatically from an unofficial transcript. They then get a **plan grid**: one column per quarter, running as far into the future as they ask. Each cell holds a course. The student can open any cell to see the course's details and feedback, or ask the agent to change it. A thin chat strip at the bottom lets them ask for edits, ask policy questions or explore majors in plain language. The agent checks every plan against prerequisites, the quarters each course is usually offered, workload, and the requirements in the catalog for the year the student entered. It flags problems but never claims to be an official degree audit.

## 2. Goals and non-goals

**Goals**
- Help a student build and revise a multi-quarter course of study that meets their Core, major and minor requirements.
- Point out feasibility problems early: missing prerequisites, courses not offered that quarter, overloaded quarters.
- Make student course feedback easy to use when deciding what to take, without ranking courses or instructors.
- Answer routine policy questions from the catalog, with citations.
- Know its limits and hand students off to a human adviser when it should.

**Non-goals**
- Registering for courses or any other action in university systems.
- Serving as an official degree audit or certifying that a student will graduate.
- Graduate or professional students (MS, PhD, Booth, Harris, etc.).
- Ranking, scoring or recommending instructors, or ranking courses by quality.
- Personal, wellness or academic-standing counseling.

## 3. Users

- **Student:** a UChicago College undergraduate with a verified `@uchicago.edu` email. Any class year.
- **Admin:** the project owner. Seeds the initial feedback, moderates submitted evaluations and manages data refreshes.

## 4. The agent's role

| Area | In scope | How |
|---|---|---|
| Course-of-study design | **Main job** | Builds and edits the plan grid |
| Feasibility checks | **Main job** | Prerequisites, quarters usually offered, workload balance |
| Requirement tracking | Supporting | Uses the catalog for the student's entering year |
| Policy Q&A | Supporting | Uses only the catalog's Academic Regulations, with citations |
| Major and career exploration | Supporting | Uses catalog program descriptions, the student's stated interests and feedback key terms |
| Personal, wellness, academic standing | Out of scope | Hands off (§12) |

**Standing disclaimer:** every plan says it is *not an official degree audit* and asks the student to confirm with their College adviser.

## 5. Data sources

### 5.1 College Catalog (public)
- Program requirements (Core, majors, minors), course descriptions, prerequisites and Academic Regulations.
- Kept **by catalog year**. A student's rules come from **the catalog for the year they entered**, for the Core and for every major and minor.
- The catalog year in use is shown on the plan.

### 5.2 Course schedules
- Published quarterly schedules, used to confirm real offerings and instructors.
- Quarters without a published schedule get an **estimate from past offerings** (e.g. "taught in Winter in 4 of the last 4 years"). Those quarters are labeled *estimated*.
- When a schedule is published, existing plans are checked again, and any planned course that isn't running is flagged.

### 5.3 Course feedback (crowdsourced)
See §10. Three inputs: about 20 evaluations the admin enters to start, evaluations students submit through the CoursePlanner form, and official UChicago evaluation PDFs that students upload.

## 6. Accounts, profile and privacy

### 6.1 Sign-in
- Sign-in requires verifying a `@uchicago.edu` email.
- A student can save **multiple plans** (e.g. "Econ + Stats", "Econ + CS").

### 6.2 Profile form
| Field | Notes |
|---|---|
| Class year and entering quarter | Sets which catalog year applies |
| Majors and minors | Declared or intended. More than one allowed |
| AP, placement and transfer credit | |
| Courses completed and in progress | Includes grade or P/F where known |
| Preferred number of courses per quarter | Default 3–4 |
| Plans | Study abroad, quarter off, early graduation, joint BA/MS |
| Interests and career goals | Free text. Used for exploration and suggestions |

- **Transcript upload (optional):** an unofficial transcript can be uploaded to fill in completed courses and credit. The student reviews and confirms what was extracted before it's saved.
- Courses filled in from a transcript are marked **transcript-verified**. This status controls who can submit feedback (§10.2).

### 6.3 Privacy
- Uploaded transcripts are kept with the student's account.
- A student can delete their account, profile, plans and uploads at any time.
- Profile and plan data are never shown to other students or shared with the College.
- Submitted evaluations are anonymous to other students (§10.3).

## 7. The plan grid (main screen)

- **Layout:** columns are quarters (Autumn, Winter, Spring, and Summer if used), grouped by academic year. Rows are course slots.
- **Horizon:** as far into the future as the student asks.
- **Generation:** the agent fills the grid from the profile, meeting requirements and respecting the student's courses per quarter and plans. Each course shows which requirement it fills.
- **Estimated quarters** look visually different from quarters with a confirmed schedule.
- **Locks:** any course the student picks or edits **locks automatically**. A lock icon lets them unlock it. When the plan is rebuilt (e.g. after a major change), only unlocked courses move.
- **Requirement panel:** a running checklist of the Core, major and minor requirements, each marked met, planned or missing.

### 7.1 Validation (flag only)
After every change, the agent checks the whole plan and **flags** problems right on the affected cells. It does **not** fix them automatically or propose repairs unless asked.
- Missing or out-of-order prerequisites, including later courses broken by an earlier swap
- A course not usually offered, or not scheduled, that quarter
- A requirement left unfilled or double-counted against the rules
- A quarter over the student's preferred load or with a heavy workload (§10.5)

## 8. Course cells: details and changes

### 8.1 Course details panel
Opened by clicking a cell:
- Catalog description and prerequisites
- Which requirement or requirements the course fills **in this student's plan**
- Quarters usually offered, and recent instructors (*listed in no particular order*)
- Workload: median reported hours per week and the spread
- Key terms from feedback, each with how often it appears (e.g. "problem sets ×14", "curved ×6")
- **View comments:** anonymous comments, newest first (see §10.4 for which comments appear)
- Below the minimum amount of feedback (§10.6): "Not enough feedback yet"

### 8.2 "Change this"
- A button in the details panel opens a text box. The student describes what they want ("something with less coding", "a humanities course that pairs with econ").
- The agent suggests alternatives from **any course**. They aren't limited to the slot's current requirement or to courses that pass every check.
- Each suggestion shows:
  - why it matches the request, citing feedback key terms where relevant ("students describe it as proof-based, light coding")
  - which requirement it would fill, and which requirement would be left unfilled if swapped in
  - any problems, marked clearly ("prereq MATH 15300 not planned", "usually Spring only")
- Choosing a suggestion swaps it in, locks it and runs validation again (§7.1).

## 9. Chat strip

- A thin one-line input along the bottom of the screen that expands upward when clicked.
- When collapsed, it shows the agent's latest reply as a short line.
- Chat and grid stay in sync. Edits made in chat appear in the grid, and the courses each reply changed are **highlighted** in the grid. Edits made in the grid appear in the chat history.
- Used for whole-plan requests ("I'm adding a CS minor", "I want to go abroad in Autumn of third year", "make my Spring lighter"), policy questions and exploration.

## 10. Course feedback system

### 10.1 Seed data
The admin enters about 20 evaluations before launch.

### 10.2 Who can submit
- Only students with a verified email **and** a transcript upload.
- Only for courses marked **transcript-verified** as completed in their profile.
- **One evaluation per course per quarter** per student.

### 10.3 The CoursePlanner evaluation form
Mirrors the fields of official evaluations:
- Course, quarter and year, instructor
- Hours per week
- Difficulty (1–5)
- Type of graded work: problem sets, papers, exams, projects, other
- Free-text comments

Evaluations are anonymous to other students but linked internally to the submitting account.

### 10.4 Uploaded official evaluation PDFs
- Students can upload evaluation PDFs downloaded from the UChicago course feedback site.
- The system pulls out the numbers (hours, ratings) and **key terms only**. **Original comments from these PDFs are never shown word for word** in "View comments". Only comments written on the CoursePlanner form are shown.
- The same PDF uploaded more than once is detected and counted once.

### 10.5 How the agent uses feedback
- **Allowed:** workload estimates and warnings that show their numbers ("this quarter has three courses students report at 12+ hrs/week"), matching key terms to what a student asks for, and summaries when asked.
- **Not allowed:** ranking or scoring courses or instructors, steering students toward or away from an instructor, or showing any "best" or "worst" ordering. Comments are always sorted newest first.

### 10.6 Courses with little feedback
With fewer than **3 evaluations** for a course, the panel and the agent show "Not enough feedback yet" instead of medians or key terms. Any comments are still viewable.

### 10.7 Moderation
- Automatic flagging of comments that attack someone personally or are abusive.
- An admin queue to approve, hide or delete flagged evaluations.

## 11. Policy questions

- Answered **only** from the Academic Regulations section of the catalog for the student's catalog year (e.g. P/F limits, AP credit, double-counting, petitions).
- Every answer cites the section it came from.
- If the catalog doesn't clearly answer the question, the agent says so and refers the student to their adviser instead of guessing.

## 12. Escalation to a human

The agent stops and refers the student to their **College adviser** for:
- Petitions and exceptions to requirements
- Academic probation or standing
- Any case where it can't tell whether a requirement is met
- Personal, wellness or crisis concerns. These also get the **UChicago Student Wellness** contact right away.

## 13. Success measures (future work, not required for v1)

1. **Validation test set:** student profiles with known-correct requirement outcomes. Target: zero plans with a prerequisite or requirement violation the tool doesn't flag.
2. **Adviser review:** a College adviser rates 20 generated plans for whether they make sense.
3. **Student outcomes:** how useful students rate the tool, and whether they kept the plan after meeting their adviser.

## 14. Later

- Side-by-side comparison of saved plans.
- Possibly becoming an official tool with the College, which would mean revisiting data access (e.g. direct schedule and record feeds).

## 15. Risks and open questions

- **Schedule access:** it isn't confirmed whether Class Search can be read without signing in. Estimates from past offerings (§5.2) are the fallback.
- **Official evaluation PDFs:** the terms of use for reusing UChicago evaluation data aren't documented. v1 reduces the risk by showing only numbers and key terms from PDFs (§10.4).
- **Thin feedback at launch:** about 20 starting evaluations means most courses will show "Not enough feedback yet" until students start contributing.
- **Requirement modeling accuracy:** catalog rules (double-counting, substitutions, sequences) are complicated, so the disclaimer and the adviser handoff are essential protections.
