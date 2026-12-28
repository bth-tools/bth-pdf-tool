# Bridge to Hope — DHS Hours Auto-Filler

[Open the tool](https://bth-tools.github.io/bth-pdf-tool/) · **v8.2.0** ·
[Student quick start](https://bth-tools.github.io/bth-pdf-tool/docs/quick-start.html) ·
[Guide and testing notes](docs/class-scheduling.md) · [Release history](CHANGELOG.md)

Bridge to Hope helps student parents prepare First-To-Work attendance and study
forms. Enter your classes once or import a STAR schedule. You can correct a
meeting before or after import, check the hours for each week, and download
the forms you need.

- **DHS 816** *Educational Activity Attendance Form* — records scheduled attendance; automatic defaults are **Monday & Wednesday**.
- **DHS 819** *Unsupervised Study Timesheet* — records study; automatic defaults are **Tuesday & Thursday**.
- **DHS 817** *Monitored Study Session Form* — gets the **same study schedule**
  as the DHS 819. Its certification block (study-monitor name, signature, date, phone,
  email, other contact) is left **blank and fillable** for the monitor to complete.

Choose the forms listed in your BTH instructions. The tool downloads each
selected form that has hours to report. If a form is empty, check the report
period, course dates and scheduling notices before trying again.

Use **Appearance → System, Light, or Dark** at the top of the page. System follows
the device's color preference. Light and Dark are remembered on this browser;
if browser storage is blocked, the choice still works for the current page.
The theme affects the screen only, not the generated PDFs.

## Keep instructions beside your work

Select **How to use** to open the Quick Reference Guide. You can still import a
schedule, fill in the form and download your PDFs. The guide follows the field
you’re using. The numbers are shortcuts, so you can work in any order.

- Select a numbered heading to go to its section. For a class, the guide returns
  to the last class you worked on while the guide was open.
- Select the **ⓘ** beside a heading to read the full instructions in the form.
  Choose **Collapse** to put them away.
- In a smaller window, use the arrows, **All steps** or the current heading
  in the top bar to move around. **Details** opens the same full instructions.
- Choose **×** or **Hide guide** to close it. Escape also works outside controls
  that need that key for their own menus or pickers. Your entries stay in place.

The guide starts closed each time you load the tool. Opening a step never
selects a form, changes attendance settings or starts a download.

---

## Import a STAR schedule (optional)

In **MyUH Services → STAR GPS Registration**, select the current term, then
**Print → Save as PDF**. Drop one PDF or choose it in **Import a STAR schedule**, above Student.
Review the name, institution, course codes, credits, meeting times and date ranges.
Compare the course count with the original too. Check any extraction notices,
check the review box, then select **Use these classes**.

**Everything stays editable after import.** You can correct meeting days, times and
dates during review. After **Use these classes**, choose **Edit classes** to jump to
the same controls. Student information, credits, attendance type and study preferences
remain editable. You can also add and remove classes.

Meetings marked **Uses course dates** follow changes to **Course dates** automatically.
Separate meeting ranges, such as a lab that starts later, remain visible and apply
within the course dates. Clear both **Meeting dates** to use the course range again.

Import adds to your class list. For a matching code, the default keeps the existing entry.
You can add another section or replace the credits, dates and meetings of a single match.
Replacement keeps your study choices and clears the additional approved hours option for that course.
Report month, commitments and
form selections remain. Additional approved hours start off. A course without extracted
meeting days/times defaults to async, including TBA/ONLINE. Mixed scheduled/TBA components do not
automatically receive extra attendance. Study and automatic async times come from the
existing scheduler, not from the PDF. Imported date limits persist when switching months.

Damaged meeting text is flagged for review without blocking import. Check the original
and add missing fixed meetings in the normal class fields.

**Multiple institutions.** STAR campus labels populate one editable field in source
order. Repeated campuses are combined, with no home campus selected. Review the names
before applying the import, especially if some courses have missing or unclear labels.
You can enter several schools manually, separated by semicolons, such as
`UH Hilo; UH Maui College`. The same list appears on every generated form and
continuation. Changing this text does not add classes or split reports by school.

The official PDF font lacks Hawaiian vowels with macrons and the ʻokina. The editor
shows how those characters will print in the institution field. If the names will
not fit at the minimum font size, shorten them and generate again. No files from
that attempt download if the list is too long for any selected populated form.

Text extraction and scanned-page OCR run locally in the browser. No schedule is sent to
an OCR or AI service. Supported input is the STAR print view (up to 12 pages / 30 MB).
Scans require careful review. Different layouts or mixed image/text pages can omit or
misread information; manual entry remains available, and a failed import preserves existing entries.

PDF.js and OCR assets load only when needed, so ordinary manual entry does not download
them. Vendored assets total about 26 MB; a scan uses only its browser-compatible OCR core.
Hosting must serve `.mjs` as JavaScript over HTTP(S). GitHub Pages needs no backend or build step.
Third-party versions, licenses and asset details are in `lib/IMPORT-LIBRARIES.md`.

---

## Install as an app

Open the hosted tool in Chrome or Edge and choose **Install BTH Tool** (or the
browser's **Install this site as an app** menu option). The installed app opens in
its own window and uses the Bridge to Hope bridge-and-sun icon. Choose a desktop
shortcut if the browser offers that option. On iPhone or iPad, use Safari's
**Share → Add to Home Screen**.

If you installed the tool before these icons were added and still see the old
icon, uninstall that shortcut/app and reinstall from the updated site. Browser
installation does not add offline support; an internet connection is still needed.

`manifest.webmanifest` uses relative URLs so installation works under the GitHub
Pages repository path. The PNGs in `icons/` use the bridge-and-sun portion of the
official `BTH_logo.png` from `BTH Tool/Updated BTH Tool Training Dossier/Reusable Assets/`,
centered on white. Sizes are 32px (browser tab), 180px (Apple touch icon), and
192px/512px (installed app).

---

## How First-To-Work report periods work

Each **Sunday–Saturday** week belongs to the month of its **Friday**. Choose a
four-digit year from 2020 through 2100. The first or last dates on the form can
fall in a neighboring month.

| You pick | The form covers | Weeks |
| --- | --- | --- |
| September 2026 | Su 8/30 – Sa 9/26 | 4 |
| October 2026 | Su 9/27 – Sa 10/31 | 5 |
| January 2027 | Su 12/27/26 – Sa 1/30/27 | 5 |

- The month dropdown shows each span beside the name: *September 2026 (Aug 30–Sep 26)*.
- Dates from the neighbouring month print with their **real** dates (`Su 8/30`, `M 8/31`).
- The form's own **Month/Year** field still reads the plain month: *September 2026*.
- The optional partial-period clip is a pair of **dates** (not day numbers, which would be
  ambiguous across two calendar months), bounded to the chosen period and defaulting to
  its full span. A date outside the period is refused.
- The hours panel states the span plainly: *This period: 4 FTW weeks (Aug 30–Sep 26)*.

Recurring **UH observed holidays** are calculated each year: New Year's Day,
MLK Day, Presidents' Day, Prince Kūhiō Day, Good Friday, Memorial Day,
King Kamehameha I Day, Independence Day, Statehood Day, Labor Day, general
Election Day (even years), Veterans Day, Thanksgiving, and Christmas.
Fixed-date holidays falling on Saturday are observed Friday; Sunday holidays
are observed Monday. A following year's New Year holiday may fall on December 31.
These are the current recurring rules, projected through the supported year range;
future changes to UH policy will require an update.

Classes with **set times enabled** omit holiday attendance (including additional
class hours). Async attendance and **all study** may occur on holidays. Study is
limited to actual recorded attendance per class, per FTW week, after date clipping.
If time is insufficient, the tool records what fits, lists unplaced hours, and
still generates the selected PDFs. It does not enforce a 20- or 30-hour target.

### Work & Other Commitments

Open **Type or paste your schedule** and write a few sentences, for example
“I work Mon-Fri for 4 hours, 30 minutes after my last class of each day.”
Select **Review note**. Canceling returns you to your draft. **Discard note**,
confirmation and reloading the page clear the typed note.

Check the class and shift on each date. The gap can stay available for study
and flexible attendance or count as **Other** for travel. On days without a
scheduled class, choose no shift, specific hours or **Review later**. You can
answer once for matching days or change a single date. Pending hours stay open.
If you enter classes later, return to **Edit recurring schedule** and check the
calendar. A calculated shift is an estimate. Verify actual hours against your records.

For manual entry, choose **Add recurring schedule** and use **Set times by**.
Keep clock times or start after a class or finish before one. The first class
has the earliest start and the last has the latest end. Scheduled online classes
count. Flexible attendance, additional hours and study cannot trigger a shift.
Course dates, meeting dates and observed holidays can change which class counts.
For overnight class-based hours, edit the date of the triggering class.

You can also drop schedules or notes on **Choose files**, or activate it with Enter or Space.
Try “I babysit Tuesdays from 2 pm to 5 pm.” Compare
each suggestion to the source. Check type, time blocks, the next-day box and
the scope of repeating entries. A blank first or last date leaves that side
unbounded. Exclude anything you do not want to apply. Remove or split an entry,
add missing details and verify uncertain readings before confirming.

Only **Work** contributes to work totals. **Other commitments** also reserve time.
Notes never establish pay-period coverage. Study and course information stays in
review. Enter preferences under each class, leaving the hours blank for automatic
allocation. Check workshop dates and approval separately. If a file names a
different student, cancel and check the originals. Start a fresh session for
another student. Unnamed notes cannot be matched automatically.

For payroll, select both halves of the month,
even if they use different formats. A later import works too. Choose the same job
for both files or name a different job. On a shared roster, select your name.
Compare the original lines, dates, split shifts and hours with the source. Choose
**Show only flagged rows** to find uncertain readings. Enter missing shifts, then
choose **Use shift** or **Exclude** for each unresolved row. Check any control
total difference before confirming. **Cancel import** discards the whole review.

A pay period can span two FTW reports. The preview compares source hours before
applying the report dates. All confirmed dates stay available in this tab.
Missing coverage may mean you need another file. An empty cell never cancels
a recurring shift. For the same job and date, identical shifts in a repeated
day are skipped. For differences, keep the current hours, replace the entire
day, or add only the new shifts. Check the proposed totals before confirming.

The local reader accepts PDF (including scans), JPEG, PNG, WebP, CSV, .xlsx,
.xls, Word .docx and UTF-8 .txt. Save old .doc files as .docx first.
An embedded Word image needs a separate photo or manual entry.
For a scan, open **Compare with original**, correct the recognized text and
select **Re-read corrected text**. This rebuilds the suggestions for that file.
Check them again. Unreadable text never proves that a day is free.
Use the phone's camera if the file chooser offers it. For best results,
use a clear upright image or a table with Date, Start and End, a four-digit
year and explicit AM/PM or 24-hour times. Spreadsheet formulas, links and error
cells need manual review. Check handwritten times, breaks and faint pages
against the original. The tool cannot reliably infer times from a daily total.
See [reader limits and examples](docs/v8.0.0.md).

**Manual entry** works without files. Give each job or other commitment a label.
Use **Add recurring schedule** for weekdays. Add separate blocks for 8–10 a.m.
and 4–6 p.m. Optional dates limit repetition. Every other week uses the
Sunday–Saturday week containing your anchor date. **Add specific dates** accepts
a date, several dates, ranges or a combination. Select **Ends next day** for
10 p.m. to midnight or to 6 a.m. Edit a fixed overnight shift on its starting date.

**Changed just this Friday?** Open the FTW calendar and select Friday. Under
that job choose **Replace hours for this date**, enter 1–5 p.m. and apply.
Both regular shifts disappear for that date. Add Monday in the same edit if
needed. **Add another shift** keeps current hours. **Mark day off** clears that
job for the date. **Restore regular hours** clears the correction. Recurring
edits keep dated overrides. Undo the last saved change or cancel an open edit.

The calendar shows all classes and study, including estimates. Weekly work
totals combine overlapping jobs once. Your selected forms determine the
education totals in Hours summary. Work and other commitments never print.
Fixed meetings stay where entered. Use the overlap notice to edit either entry
or continue downloading with the fixed times unchanged. Flexible attendance,
additional hours and study use the remaining openings within each FTW week.

### Custom study

**Choose study times** is off by default on each course. One preferred day/start
receives the whole weekly allowance, with its end calculated automatically.
Use **+ Add study time** for another preferred time. Explicit Hours are reserved first.
Blank rows share the remaining minutes evenly. If requests exceed the allowance,
the tool fills them in entry order up to attendance and displays a notice. Enter at
least one minute (0.017 hours) or clear the field. An invalid duration must be
corrected before generating study forms. Attendance alone remains available.
For example, if you have three hours to divide between Tuesday and Thursday,
leave Tuesday blank and enter **2** on Thursday. Tuesday gets one hour.
Preferred times can move or split around conflicts. The scheduler
searches other openings in the same FTW week if needed, starting automatic times
at the configured day start (8:00 a.m. by default). It never moves hours into another
week or exceeds that week's recorded attendance. Custom study is placed before
automatic study. Expand **Scheduled study times** to review actual dated results,
including holidays and partial weeks. Both 819 and 817 use those same results.
Changing or removing any block immediately updates the schedule and hours summary.

Spring break, other non-instructional days, semester boundaries, emergency closures,
and FTW employment holiday rules are **not** automatically excluded. Review the
PDFs for your actual course dates. Sources checked September 27, 2026:
[UH academic calendar](https://www.hawaii.edu/academic-calendar/) and
[UH holiday policy](https://www.hawaii.edu/ohr/benefits-leave/benefit/holidays/).

---

## What it does

The tool is a **weekly-timetable builder**: each class contributes weekly attendance
blocks, study blocks fill in around them, and the PDFs report the timetable.

- Enter each class's actual **Credits** (1–4, default **3**). The tool uses
  credits for automatic attendance in classes without set meetings and for
  optional additional approved hours.
  - A three-credit async class usually gets 1.5 hours each on Monday and
    Wednesday. One credit gets one hour. Four credits get 1.5 + 1.5 + 1 hours.
  - **Study aims to match attendance when space permits**, including selected flexible blocks and typed async
    overrides. A 3-credit class meeting for 1.25 hours gets 1.25 study hours; with
    1.75 flexible attendance hours added, it gets 3 study hours in a non-holiday week.
- Each class row also asks: **"Does this class meet in person or online at scheduled times?"** (off by default).
  - **Off** — the class uses automatic online attendance. Expand **Automatic attendance**
    to set preferred times for both Monday and Wednesday. These times can move around
    conflicts. **Use automatic times** restores the credit-based schedule.
  - **On** — the row expands into one or more meetings (Day + Starts + Ends, with
    "+ Add another day"). Those meetings claim their exact days and times on the forms,
    and **by default that is all the class documents.** A one-credit lab that meets for
    three hours records three hours of attendance and allows up to three hours of study.
- Async blocks automatically **skip over** any time already claimed by a scheduled class
  on the same day and all unavailable intervals. Fixed meetings stay as entered
  without an overlap repair notice; automatic blocks never add overlaps.
- **Remainder blocks are opt-in.** When a scheduled class meets for fewer hours than it
  carries in credits, its row shows the difference and offers **Include additional
  approved class hours**, off by default. Leave it off to document real meetings only.
  Extra hours pause while a meeting is incomplete. Turn it on and
  the difference is added as a flexible block mirrored onto the meeting day's partner
  (Mon↔Wed, Tue↔Thu; Fri/Sat/Sun mirror to Mon) at the same clock time, sliding later in
  the day if that slot is taken. For online activities counted as class time,
  such as recorded lectures. A class already meeting its
  credit hours or more shows no note and no switch.
- **Every clock input uses the device's time picker.** A meeting ending at midnight
  uses 12:00 a.m. Automatic previews and PDFs use compact times such as `8:00a`,
  `12:00p` (noon) and `1:30p`. Durations are decimal hours.
- **Every duration is computed from exact minutes** and printed to 2 decimals with
  trailing zeros trimmed: 12:00–12:50 is `0.83`, 10:00–11:40 is `1.67`, 9:00–12:20 is
  `3.33`, 14:00–16:45 is `2.75`, 90 minutes is `1.5`. The summary adds the exact
  minutes before rounding. Adding rounded rows by hand can differ slightly.
- Study is laid out in 1.5-hour blocks (the final block shorter or longer to hit the
  exact total) on Tue & Thu from the day start time, skipping claimed intervals,
  overflowing to Fri, Sat, Sun, Mon, Wed if needed.
- DHS 816 lists **every** day of the week that carries attendance blocks in the report
  period; DHS 819/817 list every day carrying study blocks — with an optional start/end
  date clip for part of a period. Day letters cover the full week (M, Tu, W, Th, F,
  Sa, Su), so a Saturday class prints `Sa 8/29`.
- Lets you pick any combination of the three forms with checkboxes (none selected by
  default); generates and downloads only the ones you check.
- Prints the date only on the **first** class row of each day (matching the official forms).
- The PDF writer measures each value and reduces the font size when needed.
  Review the downloaded forms before signing, especially long names and course codes.
- Leaves all signature / instructor / "Department Use" fields **blank** so the student
  signs in Adobe after download.
- Overflows cleanly from page 1 to page 2 of each form — and **never silently truncates**.
  A period with more rows than one copy of a form holds continues into an additional filled
  copy of the same blank form, named with a `_continued` suffix, and the student is told
  plainly to submit both. The continuation's first row carries its date even when one
  day's rows are split across the boundary.
- Shows a live hours summary below the Classes section (class attendance, study time, and
  total hrs/period for the checked forms) that reflects the actual dated rows after
  holiday exclusions, availability and date clipping. Study cannot exceed attendance; selecting both
  study forms does not double-count the same study time in the summary.
  **Typical full week** shows the weekly schedule with all classes in session.
  **View totals by week** shows the actual Sunday–Saturday totals for the selected
  forms, including weeks with zero hours.
  The panel is informational only — required hours vary by situation and should be
  confirmed with the FTW case manager or BTH Campus Contact. It also names the report
  period the forms will cover, as neutral context.

The PDFs stay editable. If you correct information in the tool after a download,
generate a new copy before signing. The previous download stays as it was.

---

## Files

```
index.html                 the page
styles.css                 styling
app.js                     UI wiring
guide.js                   optional Quick Reference Guide and section navigation
theme.js                   appearance settings
manifest.webmanifest       app installation and icons in icons/
schedule-import.js         STAR course and campus parsing
import-reader.mjs          local document and image reading, OCR
work.js                    date resolution, exceptions and interval unions
commitments.js             job editor, dated calendar and conflict actions
upload.js                  shared picker, drag and drop, keyboard and busy states
word-note.mjs              bounded Word document reader
note-import.mjs            local note interpretation
note-review.mjs            recurring entries, dated exceptions and duplicate checks
work-import.mjs            payroll, roster, CSV and table parsing
work-review.mjs            review and reconciliation before confirmation
sheet-reader.js            isolated workbook worker using lib/sheets/
lib/pdfjs/ and lib/ocr/    bundled readers, workers and language data
schedule.js                date/schedule/formatting logic
pdffill.js                 fills the AcroForm fields with pdf-lib
lib/pdf-lib.min.js         the pdf-lib library (bundled locally, not a CDN)
ClassAttend_DHS 816.pdf    blank attendance form
StudyTimesheet_DHS 819.pdf blank study timesheet
MonitoredStudy_DHS 817.pdf blank monitored-study form
```

`pdf-lib` is bundled locally at `lib/pdf-lib.min.js` — there is nothing to install or
build, but that file **must** be deployed along with everything else or the Generate
button will fail.

---

## Replacing the three blank PDFs

Keep all three fillable PDFs next to `index.html` with these exact filenames.

- `ClassAttend_DHS 816.pdf`
- `StudyTimesheet_DHS 819.pdf`
- `MonitoredStudy_DHS 817.pdf`

They are already included in this folder. If you ever replace them with newer official
versions, keep the same filenames (or update the `blank:` entries in the `FORMS` table at
the top of `app.js`). The forms must keep their fillable AcroForm fields — all current
versions do.

---

## Running locally

For an app-only loopback preview, run `node _dev_server.js` and open the address it prints. Stop with Ctrl+C.

Because the app **fetches** the blank PDFs, opening `index.html` directly with `file://`
will be blocked by the browser. Serve the folder over HTTP instead:

```bash
# from inside this folder
python -m http.server 8000 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8000/> in your browser.

(Any static server works — e.g. `npx serve` if you prefer Node.)

---

## Publishing a release

GitHub Pages serves the root of `main` at
[the public tool address](https://bth-tools.github.io/bth-pdf-tool/).
There is no build step. Keep the files under [Files](#files) together, including
the complete `lib/` and `icons/` directories and all three blank forms.
Keep filled forms, student schedules and local test evidence out of Git.

1. Count each distinct change a user can see once. Every ten changes carry into
   the middle digit. The three guide changes take v7.3.7 to v7.4.0 (37 + 3 = 40).
2. Update the version in this file, `docs/quick-start.html`, `package.json`, both version labels and the
   local asset queries in `index.html`, and the `import-reader.mjs` query in
   `app.js`. This helps returning users load the matching scripts and styles.
3. Update the in-app instructions and [release history](CHANGELOG.md). Run
   [the tests](#testing) and check the staged file list before pushing to `main`.
4. After Pages deploys, check the version under the title, import a sample
   schedule, edit a class and download each form using fictional data.

---

## How to use

1. Tick the form(s) you want: Class Attendance (816), Unsupervised Study (819), and/or
   Monitored Study (817). Any combination works.
2. Enter the student name and institution. Separate multiple schools with semicolons.
3. Pick the month and a four-digit year from 2020 through 2100. The dropdown shows the
   FTW report period each month covers, and the start/end dates start on that full
   period — narrow them only for part of a period.
4. Optionally add recurring work or other commitments under **Work & Other Commitments**.
   Then add each class by course code and number, such as ENG 100. Automatic attendance
   and study times start at **8:00 a.m.**; expand **Automatic scheduling** to adjust
   that start time. Scheduled meetings keep their entered times. Leave **Credits** on 3 unless a class
   is worth a different number.
5. For a class that meets at a set day and time (a Zoom class or an in-person class),
   turn on **"Does this class meet in person or online at scheduled times?"** and enter its day(s) and start/end
   times. Online classes with no set meeting time: skip this — the tool handles them.
6. If such a class meets for fewer hours than its credits, its row says so and offers
   **"Include additional approved class hours"** for activities counted as class time,
   such as recorded lectures. The note shows how many hours this adds before holidays.
7. To pick study times, turn on **Choose study times**. Enter the hours you want
   for specific slots. Leave hours blank to share the remaining time. Review
   **Scheduled study times** and compare a typical week with the report total.
   Expand the weekly breakdown to check holidays and partial weeks. Check any
   course-specific breaks yourself. If some hours cannot fit, you can still
   download the entries that fit.
8. Click **Generate & download selected forms**.
9. Open each PDF in Adobe, review, sign (and have the monitor complete Section 1 of the
   817 if generated), and submit. If a period needed more rows than one form holds you
   also get a file ending **`_continued`** — submit that one too.

---

## Privacy

The tool reads schedules and fills forms in your browser. It saves only the
appearance preference in browser storage. Refreshing clears your entries.
Downloaded files stay on your device. Keep them somewhere private.

---

## Testing

See the [v8.1.0 workflow checks](docs/note-import.md), [v8.0.0 verification notes](docs/v8.0.0.md) and [previous guide evidence](docs/v7.4.0.md#testing).
To run the five regression suites locally, install the development dependency
and run `npm test`. You can also run each suite separately.

```bash
npm install
node _dev_test.js
node _dev_holidays_test.js
node _dev_scheduling_test.js
node _dev_import_test.js
node _dev_work_test.js
node _dev_notes_test.mjs
node _dev_relative_test.mjs
# Run all Node suites:
npm test
```

Run `npm run test:notes` for upload, note and local recognition checks. Set
`BTH_KIT` to an external unpacked workflow kit to include the three student
workflows and December exception test. [Class-based examples, test notes and limitations](docs/class-scheduling.md).

For the guide and payroll browser suites, run `npm run test:browser` (or `node _dev_guide_test.js` and `node _dev_work_browser.js`)
with Chrome installed and `playwright` available on the Node module path.
You can use an existing development installation via `NODE_PATH`. Set
`BTH_BROWSER=msedge` to use Edge. This test serves project files directly
to the browser through Playwright, imports a synthetic STAR PDF and verifies
downloads. The deployed tool has no Playwright dependency.

The holiday suite checks published 2026/2027 dates and per-class weekly equality,
holiday exclusions, async retention, overlaps, and a/p formatting across every
month from 2020 to 2100, plus partial ranges and insufficient-space partial output.

The scheduling suite covers unavailable intervals, split/custom study, holiday study,
fragmented gaps, partial output, 120 varied workloads, and editable PDF readback.

The PDF suite writes filled PDFs to `_dev_out/v8/` for inspection. `_dev_golden.json` is a snapshot of
the original tool's output for all-async configs; the suite fails if the **weekly
pattern** — which blocks, in what order, on which weekday, with which totals — ever
departs from it. Only the span of dates and the time format are allowed to differ, which
is exactly what the report-period and meridiem changes altered. Not needed to run or
deploy the app.

The import suite covers names and campuses, class boundaries, mixed meeting
types, weekday labels and warnings about damaged text.

For the separate local scenario collection, use the next unused `Test N` folder
inside each numbered scenario (`01/Test 1`, `01/Test 2` and so on through `30`).
Keep earlier runs intact. Shared reports, matrices and inventories go in `INFO`.
