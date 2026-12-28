# Class-based scheduling in v8.2.0

## Enter a schedule

Open **Work & Other Commitments → Type or paste your schedule**. Type a few sentences and select **Review note**. For example, try the sentence that exposed the original problem.

> I work Mon-Fri for 4 hours, 30 minutes after my last class of each day.

Check the explanation and each date. Choose whether to reserve the gap for travel. Reserved travel counts as Other. If you leave it open, the tool can use it for study or flexible attendance.

Use the common answer for matching days without class or change one date. You can also choose **Review later**. A pending shift leaves those hours open. Check the calendar and **Hours summary** before downloading. Cancel the download prompt to make corrections or continue with provisional forms.

If you have no classes entered, confirm the rule, enter your classes or import STAR, then choose **Edit recurring schedule**. Check the new times and any dates still pending. To work without a note, choose **Add recurring schedule** and **Set times by**. Fixed times are the default.

To change a single shift, select its date in the FTW calendar. A replacement or day off also removes the gap tied to that shift. Independent commitments stay in place. **Restore regular hours** uses the current class times. For a shift that starts the night before class, the rule belongs to the class date. Each calendar day counts only the minutes on that day.

## What the reader understands

| Wording | What to check |
| --- | --- |
| “Weekdays I start work half an hour after my last class. I work four hours.” | The delay is 30 minutes and the shift lasts 240 minutes. |
| “On Tuesdays and Thursdays I work four hours right before my first class.” | The shift ends when the earliest scheduled meeting starts. |
| “I finish work 30 minutes before my first class on Fridays. My shift is 4 hours.” | Count back 30 minutes from class, then four hours from that end time. |
| “I work right after my last class until 6 pm on weekdays.” | The end is on the same date. A class that ends at or after 6 PM needs a correction. |
| “I need 45 minutes to get home after my last class.” | Review travel under Other and choose the days. |
| “I pick up my kids an hour after my last class.” | The hour is a delay. Enter the days and when you are free again. |
| “On weekdays with no classes I work 8 am to noon.” | Link these hours to the right job. No class-related travel applies. |
| “I only work on days I have class.” | This can modify a shift rule. It supplies no shift times on its own. |

“I work four hours after class” could describe a length or a delay. Check the excerpt and enter those values separately. For “after class” choose the first or last meeting. If you mean a particular middle meeting, use specific dates. For on-call work, enter confirmed shifts by date. Enter study preferences under each class. Review course activity and any approval separately.

The reader uses local English patterns for common names and ranges of days, dates, clocks, number words and durations. It cannot reliably infer a job from a pronoun, interpret every exception or recover missing information from a scan. Check each excerpt, including Other text. Correct image text and re-read it before verifying the times. The limits are 60,000 characters per note, 5,000 per paragraph and 300 review items.

## How the calendar uses a rule

The rule keeps weekdays, optional date bounds, alternating weeks, the class reference, gap, length or clock endpoint, travel decision, class-free answers and corrections. The note excerpt is temporary. The confirmed rule keeps structured source information in memory. Reloading clears the session.

The attendance planner and the commitment calendar share the same fixed meeting checks. They include scheduled online meetings, course and meeting dates and the existing UH holiday exclusions. First means earliest start and last means latest end, regardless of row order. Flexible attendance, TBA entries, additional hours and study never trigger shifts. A missing or incomplete schedule can leave dates pending.

Changes apply before overnight splitting. Reported hours for a matching job can replace calculated hours. Compare differences and choose whether to keep, replace or add. Overlapping intervals reserve time once. The calendar keeps individual entries and calculates work separately. Class-based estimates cannot prove hours worked or establish payroll coverage.

## Verification

The baseline was v8.1.0. The Node suites passed. Both browser commands initially failed because Node could not locate Playwright. Setting `NODE_PATH` to the installed runtime let both pass without installing dependencies. The new regression first failed with the original sentence classified as course instead of work.

Run from the repository root in PowerShell. The kit and browser runtime paths below describe the local test setup. The optional render directory is ignored by Git. Use synthetic data only.

```powershell
$env:NODE_PATH="$env:USERPROFILE/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
$env:BTH_KIT=(Resolve-Path '../BTH Tool/v8 Update Files/Workflow-kit').Path
npm test
$env:BTH_RENDER_DIR=(Resolve-Path _dev_out).Path
npm run test:browser
npm run test:notes
node "$env:BTH_KIT/check-schedules.cjs" .
git diff --check
```

| Check | Observed result |
| --- | --- |
| `npm test` | Passed. Includes 972 monthly schedules, 120 varied schedules, the existing golden and overflow checks, PDF readback and the new parser and calendar cases. |
| `npm run test:browser` | Passed. Guide navigation, keyboard, 16 viewports in three themes, STAR, fixed manual schedules, dates, payroll, rosters, OCR, privacy and downloads. |
| `npm run test:notes` | Passed. The new workflow read 24 editable downloads across typing, pasting, TXT, native PDF, DOCX paragraph, DOCX table, manual entry and corrected image text. It also checked cancellations, draft cleanup, duplicate notes, undo, initial STAR entry, course replacement, report changes, date edits and both timesheet import orders. |
| Workflow kit and independent schedule checker | Passed for Caleb, Eli and Jonah. The browser exercised each case with Word and text, with STAR first and last. |

### October 4–10, 2026

The fixture supplied Monday 9–10 AM and 11 AM–noon in reverse order, Tuesday and Thursday 1–2:30 PM, Wednesday 10–11:45 AM and an asynchronous course. Friday had no scheduled meeting.

| Date | Expected work | Observed work | Observed reserved travel |
| --- | --- | --- | --- |
| Mon Oct 5 | 12:30–4:30 PM | 12:30–4:30 PM | noon–12:30 PM |
| Tue Oct 6 | 3–7 PM | 3–7 PM | 2:30–3 PM |
| Wed Oct 7 | 12:15–4:15 PM | 12:15–4:15 PM | 11:45 AM–12:15 PM |
| Thu Oct 8 | 3–7 PM | 3–7 PM | 2:30–3 PM |
| Fri Oct 9 | Ask about hours | Pending until reviewed | None |

Each expected total matched. Skipping Friday gave 16 hours of work and 18 hours blocked with travel. Entering 8 AM–noon gave 20 hours of work and 22 blocked. Leaving the gaps available gave 20 and 20. These totals exclude classes.

In the separate Monday and Tuesday fixture, requested Monday study at 1–2 PM moved to 4:30–5:30 PM. A 30-minute request at noon fit when the gap was available. No flexible activity entered a reserved interval.

Changing Tuesday’s class end to 3:15 PM moved work to 3:45–7:45 PM. Thursday stayed at 3–7 PM. A Tuesday 5–8 PM replacement survived a class edit to 3:45 PM. Restoring the rule used 4:15–8:15 PM. Other checks covered a course ending midmonth, meeting limits, a holiday, an asynchronous-only schedule, missing classes, fixed overlaps, adjacent endpoints and shifts crossing weeks, months and New Year in both directions.

### Forms and previous workflows

The browser compared the downloaded dates, course codes, starts, ends and totals with the education rows. The typed reference week produced seven attendance rows and seven matching study rows on each study form. All three forms showed 9.75 hours apiece. Work, travel and the source note stayed off the education rows. Certification fields stayed blank. The original overflow fixtures checked continued files and the first date on the continuation.

I reopened the typed example with pypdf and compared page widgets with the field tree. DHS 816 had 223 fields, 817 had 232 and 819 had 243. The widget values matched and populated text fields had appearance streams. I inspected both pages of each form after rendering with Poppler. It reported missing display fonts for Symbol and ArialUnicode. The filled rows were legible and aligned. No official template or certification wording changed.

| Synthetic case | Work minutes | Blocked minutes | Attendance and study minutes, each | Fixed conflict |
| --- | ---: | ---: | ---: | --- |
| Caleb | 5,400 | 5,700 | 1,975 | Oct 6, ACC 124, 20 minutes |
| Eli | 1,800 | 1,800 | 2,250 | Oct 17, BUS 293, 20 minutes |
| Jonah | 0 | 3,825 | 2,475 | Oct 14, BUS 120, 15 minutes |

### Interface review

I walked through the tool with the guide closed, then repeated the note workflow with it open. I reviewed the 13 guide titles, summaries and details, the form labels and examples, keyboard targets, import dialogs, correction controls, empty states, accessible names, notices, confirmations and download instructions. The guide test checked all destinations, the calendar link, focus, contextual highlights, pinned panels and scrolling.

| Guide steps | Review and changes |
| --- | --- |
| 1–2, appearance and forms | Kept the theme options and official form names. Replaced “form(s)” with “one or more forms” and referred students to their BTH email. |
| 3–5, STAR, student and report | Checked file limits, comparison, missing fields, duplicate codes, name mismatch, school list, date validation and period explanation. Marked the name required, explained replacement, widened the month control and kept optional labels visible on phones. |
| 6, commitments | “Paste a note” became “Type or paste your schedule” so students can start without a file. Reviewed picker, camera guidance, recognition, source totals, labels, conflicts, correction, cancel, undo, calendar actions and provisional dates. Split the long guide explanation into paragraphs. |
| 7–10, classes and study | Kept the credit, meeting date, additional approved activity and study allocation examples. Added accessible names to the two removal buttons. Checked placeholders, automatic times, invalid study hours and scheduled study previews. |
| 11–13, totals, download and signing | Checked weekly and period totals, overlaps, shortfalls, no rows, continued forms and download errors. Added the pending-date warning. “Sign them in Adobe” became guidance to open each PDF in a reader that supports signing, consistent with the guide. |

The walkthrough caught a draft that survived confirmation and a blur event that could remove a calendar button before the click completed. Both were fixed and retested. A separate check accepted the provisional warning and downloaded all three files. The automated test also declined it and returned to pending dates. Tests restricted app requests to local assets and checked draft disposal. A fresh provisional run left local and session storage empty.

This was a developer walkthrough with synthetic data. Phone widths and 200% CSS zoom were exercised in Chrome, including System, Light and Dark. I did not test physical phone cameras, assistive technology on a device, every possible OCR reading or every rare error in a running browser. I did not collect independent student feedback.
