# Release notes

## v8.2.0 — December 27, 2026

- Type a schedule in Work & Other Commitments. Cancel to keep the draft or discard it explicitly.
- Review a shift relative to a scheduled class, including its gap, length or clock endpoint. The recurring editor offers the same choices.
- Check the triggering class and times by date. Reserve travel as Other and choose what happens on class-free days.
- Keep pending dates visible through calendar edits and download review. Replace a single matching course during STAR review without losing study choices or job corrections.
- [Examples, verification and limits](docs/class-scheduling.md)

## v8.1.0 — December 27, 2026

- Drop files or use the same keyboard-accessible picker in STAR and Work & Other Commitments.
- Read DOCX and UTF-8 notes, paste text or correct a local image reading. Review work and other restrictions separately from study preferences and course information.
- Check weekly patterns, dated exceptions, report totals and conflicts. Keep existing corrections when reimporting matching entries. Warn on different student names.
- [Workflow checks and limitations](docs/note-import.md)

## v8.0.0 — December 26, 2026

- Import multiple work files in one review. Check employee names, dates,
  source totals, missing coverage, duplicate shifts and revisions.
- Enter recurring schedules, every-other-week shifts and dated commitments.
  Replace a split shift, add hours, mark a day off or restore the original.
- Inspect actual FTW dates and edit overlaps. Work stays off the forms.
  Flexible attendance and study fit around the remaining openings.
- STAR adds classes alongside existing entries. The 13-step guide includes
  the calendar and the Friday replacement example.

[Local verification and limits](docs/v8.0.0.md)

## v7.4.0 — December 26, 2026

1. Keep **How to use** open while you work. Two panels, one panel or a compact
   bar fit the available window. The full instructions open beside the fields.
2. The guide highlights the step that matches your current field or section.
3. Select a step to jump to that part of the form, including settings for the
   last class you edited. The signing step leaves your files and email alone.

[Guide behavior and testing](docs/v7.4.0.md)

## v7.3.7 — December 21, 2026

You can correct a STAR schedule after importing it, list more than one school
on the same forms and compare a typical week with the total for your report
dates. If you ask for two study hours on Thursday and leave Tuesday blank,
the tool sets aside Thursday's time before it divides up the remaining hours.

All four test suites passed. Browser tests covered 2,785 actions, including
repeating an import and editing during a download. A separate check covered
41 generated PDFs.

[Read the 23 changes and testing report](docs/v7.3.7.md)

## v7.1.4 — October 5, 2026

One time-entry improvement: **Classes → Choose study times → Starts** now uses
the same native time selector as scheduled class meetings and unavailable times.
Users can select the hour, minute and AM/PM without typing a formatted time.
Study allocation, calculated end times and PDF output rules are unchanged.

Validation: all four existing regression scripts passed, including 972 monthly
holiday schedules, 120 varied scheduling workloads, importer checks and PDF
readbacks. Browser checks covered the picker, evening/noon/midnight times,
multiple study times, equal and requested hours, incomplete entries and moving
study around unavailable times. Three browser-generated development PDFs passed
independent dated-row, hour-total, editable-field, widget and appearance checks;
rendered attendance and both study forms showed populated, unclipped values.
The replacement Test Suite 2 scenarios and saved user runs were not executed or
modified for this release.

## v7.1.3 — October 1, 2026

One functional correction: explain zero-hour reports and prevent empty-form
downloads. When all courses fall outside the selected report dates, the hours
summary explains the mismatch; for one dated course it shows the course's dates.
The selected month is preserved during import. Generation skips selected forms
with no rows and refuses an entirely empty download. Forms containing recorded
hours still generate, including when study or other hours cannot fit.

The scheduler, course dates, async allowances, fixed meetings, availability and
FTW reporting calendar are unchanged. No automatic month switching was added.

Validation: all four existing regression scripts passed. Normal browser checks
reproduced Suite 2 scenario 02's October zero-hour case, verified that October
stays selected and that no PDF is emitted, and checked active-course, manual-entry
and partial-report generation. Seven captured PDFs passed exact row/minute,
canonical field/widget, editable-field and visible-appearance checks. Rendered
attendance and both study forms showed populated, unclipped values. These are
focused development checks; existing pressure-test runs were preserved.

## v7.1.2 — October 1, 2026

One functional update: unavailable-day groups can be limited to specific dates.
Weekly entry remains the default. The collapsed **Limit to dates (optional)**
section uses First date for one day and an optional Last date for an inclusive
range. All selected weekdays and time periods in that group share those dates;
clearing both restores weekly behavior. Dates persist when the report month changes.
Invalid date entries show a plain message and prevent generation until corrected.

This supports optional month-end entry without an appointment reason or missed-class
history. Fixed meetings, attendance/study calculation policy, the FTW calendar and
STAR importing are preserved. School breaks and canceled meetings remain outside
this update; scenario 22 is deferred.

Validation: all four regression scripts passed, including one-day/range boundaries,
month and year transitions, midnight endpoints, a fully unavailable week, invalid
dates, restored weekly behavior and retained fixed meetings. All 37 archived Suite 2
monthly configurations produced unchanged complete results with their existing weekly
inputs. Browser checks covered the weekly default, grouped times, date persistence,
validation feedback and all three form downloads. Nine PDFs / 18 pages passed exact
row, minute, editable-field, appearance and layout checks. Scenario 21's three forms
are saved in **21/Test 2**, with updated report, matrix, inventory and evidence.

## v7.1.1 — October 1, 2026

Two importer accuracy updates:

- Keep Start and End date values separate when their labels share a line. Each
  meeting inherits the correct shared range instead of using the course end as
  a later component's start date.
- Use an explicit bracketed date range beside an individual meeting, retaining
  the shared course range when that component has no date override.

Version counting carries two functional updates from v7.0.9 to v7.1.1. The
scheduler, manual input flow and fixed-meeting notice behavior are preserved.

Validation: all four regression scripts passed, including focused importer and
scheduling cases for both date formats. Archived text checks matched all 85 Suite 2
courses and preserved all 131 Suite 1 courses. Fresh PDF imports for Suite 2 cases
10 and 11 required no manual corrections; nine DHS 816/819/817 downloads across
October and December passed source-occurrence, exact-minute, overlap, editable-field
and appearance checks. All 18 form pages were rendered and reviewed. Retests are
saved in each case's Test 2 folder, with updated findings, evidence and matrix.
Scenarios 21 and 22 remain deferred.

## v7.0.9 — October 1, 2026

One functional update: remove the fixed-meeting overlap repair notice. Entered
meetings remain at their actual times, and automatic attendance and study continue
to update around those meetings and unavailable periods. Incomplete-entry and
unplaced-hours notices remain available. Help text matches this behavior.

Validation: all four regression scripts passed, including retained fixed meetings,
unavailable-time avoidance, automatic study placement and PDF readbacks. Browser
checks reproduced the MATH 103 overlap with no repair notice, confirmed automatic
times updated after meeting edits, and generated all three forms successfully.

## v7.0.8 — October 1, 2026

Three time-entry usability updates:

- Unavailable Times uses the same native clock controls as scheduled class meetings.
  A midnight end retains the end-of-day meaning used for overnight shift entry.
- Select unavailable days once and add several time periods beneath them. Remove a
  single period or the whole day group; automatic scheduling updates after each edit.
- Study uses **+ Add study time** and explains automatic equal shares versus optional
  requested hours, with end times still calculated by the existing scheduler.

Version counting follows the owner's single-digit/tens convention. Scheduling policy,
STAR import, PDF formatting and attendance/study calculations are preserved.
Test Suite 2 remains prepared and untested during this usability release.

Validation: all four existing regression scripts passed (including 972 monthly
holiday schedules, 120 varied scheduling cases, importer checks and PDF readbacks).
Browser checks covered grouped periods, independent removals, midnight endpoints,
fixed-meeting conflict notices, equal/requested study hours and a narrow-screen layout.
All three browser-generated forms retained editable fields, avoided the entered
unavailable periods and preserved matching DHS 817/819 study rows and totals.

## v7.0.5 — September 30, 2026

Five importer accuracy updates:

- Courses without extracted meeting days/times default to async, matching manual entry.
- Student-name extraction continues past invalid print headers and leaves conflicting names for review.
- Campus extraction separates quoted CRN labels from clearly stated campus names. Multi-campus presentation remains unchanged.
- Higher-resolution local OCR recovers small names and dense scanned meeting lines more accurately.
- Damaged meeting text receives a review notice without blocking import or inventing fixed meetings.

Existing scheduling calculations, approved-hours allowance, editable fields and PDF formatting are preserved.
Validation: existing scheduling, holiday and PDF suites passed. All 30 STAR scenarios
(131 courses) matched names, credits, fixed meetings and course date envelopes before
correction. All 26 single-campus institutions matched; four multi-campus entries needed
manual completion. Independent checks passed for 72 corpus PDFs (144 pages), plus
targeted manual/editability checks. Corrected evidence retains historical runs and
discloses rotating-availability and other verification limits. Hosted release is pending.

## v7.0.0 — September 27, 2026

- Import a STAR print-view schedule PDF before entering student information. Review extracted
  name, institution, actual course codes, credits, meeting days/times and course dates before applying.
- All imported values remain editable in the normal form. Adding/removing classes, custom study
  times, additional class hours, unavailable times and manual entry continue to work.
- Recognize scanned pages locally, without uploading schedules to an OCR/AI service.
- Ask the user to resolve unclear attendance types. TBA entries do not silently become async or
  add unverified attendance hours. Additional approved class hours remain opt-in.
- Respect editable course and individual meeting date ranges when generating each report month.
- Keep the existing FTW report periods, UH holiday rules, attendance/study parity, a/p notation,
  PDF naming and editable PDF forms.

Validation: three STAR schedules (17 courses), September 2026 forms 816 and 819, six PDF
readbacks and 12 rendered pages; post-import editing and ordinary manual entry; existing
holiday, scheduling and PDF regression suites; synthetic import/date-boundary checks.

Scope: supported STAR print layouts still require review. This does not add automatic semester
batch generation or saved student data. Refreshing the page clears the form as before.
