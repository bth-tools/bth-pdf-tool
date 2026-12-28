# Reviewing student notes in v8.1.0

For the newer class-based editor and the current verification report, see [Class-based scheduling](class-scheduling.md).

## Walkthrough

1. Drop one registration PDF on **Choose a file** in step 3. Check the name, campuses, meetings, dates and async courses. Accept the classes. Skip this step for a note alone.
2. In step 6, drop files on **Choose files** or select them together. A photo, a Word document or a short pasted note can stand alone. Select **Compare with original** to check a scan. Correct the recognized text and re-read it before editing individual suggestions.
3. Compare the excerpt with each suggested entry. Separate work from other restrictions, check times and select **Ends next day** when needed. Check specific dates or repeating weekdays and any first or last date. A weekly pattern with no bounds applies across report months. For alternating weeks, enter a date in an active week.
4. Exclude unrelated suggestions or complete missing details. Use **Use** for verified readings. Choose a matching job when combining a pattern and reported hours. Review the proposed totals and overlaps, check the verification box and confirm. **Undo last change** restores the previous commitments.
5. Enter preferred study starts under each class. Leave Hours blank for automatic distribution. Review additional activity with the course separately. Check the actual FTW calendar and overlap notices before generating forms.

## What the reader can establish

The local reader recognizes common English phrases and structured times. It uses the source wording to suggest categories, including travel, family obligations and childcare. It does not certify a course activity, approve extra hours or establish payroll coverage from prose. Source excerpts and recognized text are temporary. Rules retain structured dates, block times, short labels, matching keys and session-only student association. Comparing names cannot verify authorship of an unsigned note.

Word reading uses the browser’s raw DEFLATE stream and XML parser. Only the main document is inflated, with a 4 MiB uncompressed limit and a 2,000-entry package limit. Runs are joined in paragraph order. Table cells stay in row order. No macros or relationships are loaded. Embedded images are flagged for separate entry. Save older Word files as DOCX or UTF-8 text. Notes have a 60,000-character limit, 5,000 characters per paragraph and up to 300 review items. The Word reader accepts up to 1,000 paragraphs and rows. Use shorter notes for long or complex documents.

Recognition can miss implied dates, mixed subjects, nonstandard abbreviations or complex tables. A missing time is never proof of availability. Check the other text and add missing commitments. Split documents that combine a roster and free-form explanations into separate files for the same review. Preserve the original while correcting or re-reading. Re-reading resets that file's suggestions.

## Reproducing the checks

Use the repository root, Node, Chrome and Playwright on the Node module path. Set `BTH_KIT` to the unpacked workflow directory outside the website. Set `BTH_RENDER_DIR` to an external directory for optional synthetic PDF and screenshot output.

```powershell
node "$env:BTH_KIT/check-schedules.cjs" .
npm test
npm run test:browser
npm run test:notes
```

The reference check uses the supplied snapshots and hand-coded rules. The browser suite imports original PDFs, DOCX and UTF-8 files. It observes the application's own calculation, reads downloaded form fields and checks requests. Without the kit, the note browser suite runs synthetic UI and OCR checks only. The site has no build step.

## Local verification

The original reference and Node checks passed. The initial browser command lacked Playwright on the default module path. Both original suites passed after setting NODE_PATH to the installed runtime. The installed runtime supplied Playwright without changing project dependencies.

During implementation, sentence boundaries after AM/PM merged separate obligations. Word punctuation separated a commute from its time and detached a second preference. A payroll review variable also caused a timeout. Another run attached an extra pickup to a schedule selector, and a trailing blank OCR line produced an unnecessary question. A final check found that the review could extend below the viewport at 200% CSS zoom. Its height now respects the available space. These issues were corrected in code and tested again. Browser automation now waits for the completed review, accepts the existing overlap warning for generation and waits for corrected text to finish processing.

Each full report used Sep 27–Oct 31, 2026, with default scheduling, additional hours off and all three forms checked. Both input formats were exercised in both section orders and reimported with the equivalent format. Each run started on a freshly loaded page. Preferences were entered manually with duration blank. No baseline proposal edits were necessary in the successful runs.

| Case | Original STAR observations | Note and calendar observations |
| --- | --- | --- |
| 10 | Kauai CC, 7 credits. BUS 101 Wed noon–12:50 PM, MGT 120 async, ACC 124 Tue 6–8:45 PM. | Mon/Wed/Fri 6–9 AM and 2–5 PM, Tuesday commute 4:45–5:45 PM. The Wednesday class stays in the break. |
| 12 | UH Maui College, 8 credits. BUS 293 Sat 9 AM–12:20 PM, ECON 131 async, BLAW 200 Tue/Thu 2:30–3:45 PM. | Sunday work 7 AM–1 PM. Reflection shown for course review. Workshop only Oct 3, 10 and 17, 200 minutes each. |
| 14 | Kapiolani CC, Honolulu CC and Leeward CC, 9 credits. ENG 200 Tue/Thu 8:30–9:45 AM, ICS 119 async, BUS 120 Wed 6–8:45 PM. | Childcare Mon–Fri 2:15–4 PM, family time Mon–Thu 5–6 PM. No job. Wednesday’s endpoints touch without overlap. |

Every registration produced three courses from two pages. The dates were Aug 24–Dec 18 except for BUS 293, Aug 29–Oct 17. The class grid added no duplicates. All listed preferred starts occurred in each baseline week. Each course’s study minutes matched its attendance each week. There were no baseline overlaps or unplaced minutes.

The following totals use hours and minutes. Each row compares work, all blocked time, attendance and study in that order. The count is weekly occurrences after resolving the regular rules.

| Case | Input | Rules / occurrences | Expected | Observed |
| --- | --- | --- | --- | --- |
| 10 | Word | 2 / 7 | 90:00 / 95:00 / 32:55 / 32:55 | 90:00 / 95:00 / 32:55 / 32:55 |
| 10 | Prose | 2 / 7 | 90:00 / 95:00 / 32:55 / 32:55 | 90:00 / 95:00 / 32:55 / 32:55 |
| 12 | Word | 1 / 1 | 30:00 / 30:00 / 37:30 / 37:30 | 30:00 / 30:00 / 37:30 / 37:30 |
| 12 | Prose | 1 / 1 | 30:00 / 30:00 / 37:30 / 37:30 | 30:00 / 30:00 / 37:30 / 37:30 |
| 14 | Word | 2 / 9 | 0:00 / 63:45 / 41:15 / 41:15 | 0:00 / 63:45 / 41:15 / 41:15 |
| 14 | Prose | 2 / 9 | 0:00 / 63:45 / 41:15 / 41:15 | 0:00 / 63:45 / 41:15 / 41:15 |

| Case | Fixed + async attendance | Weekly attendance and matching study | Oct 11–24, each | Actual rows on 816 / 817 / 819 |
| --- | --- | --- | --- | --- |
| 10 | 17:55 + 15:00 | 6:35 | 13:10 | 20 / 15 / 15 |
| 12 | 22:30 + 15:00 | 8:50 for three weeks, then 5:30 twice | 14:20 | 23 / 21 / 21 |
| 14 | 26:15 + 15:00 | 8:15 | 16:30 | 25 / 20 / 20 |

Partial reports exclude September educational rows. The full calendar retains out-of-range restrictions. Editable PDF rows matched dates, course codes, clocks and formatted totals. The two study forms matched. Durations were checked in minutes before decimal formatting. Blank certifications stayed blank. No commitments were printed. No case needed an additional copy. The separate continuation regressions exercise all three templates. A second check compared populated fields to widgets and appearance streams in 27 saved PDFs. Poppler rendered both pages of each full Word and partial report for visual inspection.

## Changes and recovery

- The fixed changes gave exactly one overlap each. ACC 124 on Oct 6 and BUS 293 on Oct 17 each overlapped by 20 minutes. BUS 120 on Oct 14 overlapped by 15 minutes. The Oct 24 shift had no workshop conflict. Fixed meetings stayed intact on the generated forms.
- The individual study changes displaced the requested start on Oct 8, Oct 12 and Oct 10 respectively. The new starts were 7:30 PM, 3 PM and 10 AM on those dates. No fixed conflict resulted. All educational minutes and the other weeks were preserved. Undo restored the dated baseline after each independent change.
- The December test retained both shifts on Dec 5 and replaced both on Dec 12 with 1–5 PM. Three incomplete restrictions required decisions. They were excluded for the test. Restoring regular hours brought back both shifts. The former job and the sister’s hours created no entries.
- Mixed files, failed files, wrong-section drops, named mismatches in both section orders, manual edits, repeat selection, renamed imports and payroll versus recurring imports in either order were exercised. The 13 guide steps, narrow widths, keyboard actions, three themes, CSS zoom to 200%, overnight shifts and adjacent dates were checked in Chrome. Requests were restricted to loopback GETs during the browser runs.
- A short native PDF avoided recognition. A typed scan and rotated synthetic JPEG each produced Tuesday 2–5 PM as Other before correction. Both required verification. A blank PNG produced no clocks. Re-reading a typed correction supplied a 6 PM end in all three image cases. No genuine handwritten samples were available. Handwriting accuracy, physical camera capture, screen-reader speech and physical phones remain unverified. The local checks do not establish hosted-site or cross-browser behavior.
