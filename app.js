/*
 * app.js — THE PAGE ITSELF.
 *
 * Connects what a person types on the page to the two other files:
 *   schedule.js — works out the timetable (the only place that decides times)
 *   pdffill.js  — types the result into the real blank DHS forms
 *
 * Nothing is uploaded and nothing is saved. Everything happens in the browser
 * and disappears when the page is closed or refreshed.
 *
 * The page is laid out top to bottom as: which forms to make, the student,
 * the month, the class list, a live hours summary, and the Generate button.
 */
(function () {
  "use strict";

  var Sched = window.BTHSchedule;
  var Fill = window.BTHFill;

  /*
   * The three forms this tool can produce. One entry each, so adding or
   * changing a form is a single edit here rather than three matching edits
   * further down.
   *   checkbox — the tick box on the page
   *   blank    — the official empty PDF, filename exactly as delivered
   *   rows     — which set of rows it gets: attendance days, or study days
   *   prefix   — the start of the downloaded filename
   * The DHS 817 deliberately gets the same study rows as the DHS 819; only its
   * monitor certification block differs, and that is left blank to be signed.
   */
  var FORMS = [
    { key: "816", checkbox: "form816", blank: "ClassAttend_DHS 816.pdf",
      rows: "attendanceRows", prefix: "DHS816_Attendance_" },
    { key: "819", checkbox: "form819", blank: "StudyTimesheet_DHS 819.pdf",
      rows: "studyRows", prefix: "DHS819_StudyTime_" },
    { key: "817", checkbox: "form817", blank: "MonitoredStudy_DHS 817.pdf",
      rows: "studyRows", prefix: "DHS817_MonitoredStudy_" }
  ];

  // How long one online class block runs, in minutes (1.5 hours).
  var BLOCK_MINUTES = 90;

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    form816: $("form816"), form819: $("form819"), form817: $("form817"),
    name: $("name"), institution: $("institution"),
    month: $("month"), year: $("year"),
    startDate: $("startDate"), endDate: $("endDate"),
    periodHint: $("periodHint"), dateError: $("dateError"),
    dayStart: $("dayStart"), classList: $("classList"), addClass: $("addClass"),
    classError: $("classError"),
    generate: $("generate"), status: $("status"),
    hoursPanel: $("hoursPanel"), hpNote: $("hpNote"),
    hpPeriodVal: $("hpPeriodVal"),
    hpClassRow: $("hpClassRow"), hpClassVal: $("hpClassVal"),
    hpStudyRow: $("hpStudyRow"), hpStudyVal: $("hpStudyVal"),
    hpTotalLabel: $("hpTotalLabel"), hpTotalVal: $("hpTotalVal"),
    hpWeekVal: $("hpWeekVal"), hpWeeks: $("hpWeeks"),
    howToBtn: $("howToBtn"), howToOverlay: $("howToOverlay"),
    howToClose: $("howToClose")
  };

  // Each blank PDF is downloaded once and kept, so repeat generates are quick.
  var blankBytes = {};

  /* ====================== THE REPORT PERIOD CONTROLS ========================
   * First-To-Work reports whole Sunday-to-Saturday weeks, and a week counts
   * for the month its FRIDAY falls in — so the September 2026 form runs
   * Su 8/30 to Sa 9/26. schedule.js works every span out from that one rule;
   * this only shows it.
   *
   * The month list carries each span beside its name, and the optional custom
   * clip is a pair of ordinary date boxes bounded to the chosen period. They
   * are dates rather than day numbers because a period can straddle two
   * calendar months, where a bare "30" would be ambiguous.
   */

  function reportYear() {
    // Never pass a partially typed year or a truncated decimal to Date.
    return /^\d{4}$/.test(el.year.value) && el.year.validity.valid ? el.year.valueAsNumber : NaN;
  }

  function currentPeriod() {
    var m = parseInt(el.month.value, 10);
    var y = reportYear();
    if (isNaN(m) || isNaN(y)) return null;
    return Sched.reportPeriod(y, m);
  }

  function emptyScheduleMessage(cfg) {
    var period = Sched.reportPeriod(cfg.year, cfg.month);
    var from = cfg.startDate || period.startISO, until = cfg.endDate || period.endISO;
    var outside = cfg.classes.every(function (c) {
      return (c.startDate && c.startDate > until) || (c.endDate && c.endDate < from);
    });
    var courseDates = "The course dates are outside this report period.";
    if (cfg.classes.length === 1 && cfg.classes[0].startDate && cfg.classes[0].endDate) {
      var c = cfg.classes[0];
      function dateText(iso) {
        return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      }
      courseDates = c.code + " runs " + dateText(c.startDate) + " through " + dateText(c.endDate) + ".";
    }
    return outside
      ? "No class dates fall within " + Sched.MONTHS[cfg.month] + " " + cfg.year +
        " (" + period.label + "). " + courseDates
      : "No attendance or study hours could be scheduled for these report dates. Review the scheduling notices and entered times.";
  }

  function fillMonthYear() {
    var now = new Date();
    Sched.MONTHS.forEach(function (m, i) {
      var o = document.createElement("option");
      o.value = i; o.textContent = m;
      el.month.appendChild(o);
    });
    el.month.value = now.getMonth();
    el.year.value = now.getFullYear();
    labelMonths();
  }

  /*
   * Each month option reads "September 2026 (Aug 30–Sep 26)". The spans depend
   * on the year, so the labels are rewritten whenever the year changes.
   */
  function labelMonths() {
    var y = reportYear();
    Array.prototype.slice.call(el.month.options).forEach(function (o, i) {
      o.textContent = isNaN(y)
        ? Sched.MONTHS[i]
        : Sched.MONTHS[i] + " " + y + " (" + Sched.reportPeriod(y, i).label + ")";
    });
  }

  /*
   * Point the custom date boxes at the chosen period: bounded to it, and
   * — when the period itself changed — reset to its full span, which is the
   * default. The hint underneath explains the period in the student's terms.
   */
  function syncPeriodDates(resetToFullPeriod) {
    var p = currentPeriod();
    [el.startDate, el.endDate].forEach(function (inp) {
      inp.min = p ? p.startISO : "";
      inp.max = p ? p.endISO : "";
    });
    if (p && resetToFullPeriod) {
      el.startDate.value = p.startISO;
      el.endDate.value = p.endISO;
    }
    el.periodHint.textContent = p
      ? "First-To-Work weeks run Sunday–Saturday, and a week counts for the month its " +
        "Friday falls in — so the " + Sched.MONTHS[parseInt(el.month.value, 10)] + " " +
        el.year.value + " form covers " + p.label + ". Change the dates only if you need " +
        "part of that period."
      : "Pick a month and year to see the period the form will cover.";
    checkDates();
  }

  function showDateError(message) {
    el.dateError.textContent = message || "";
    el.dateError.hidden = !message;
  }

  /*
   * The custom dates have to sit inside the report period, and start cannot
   * come after end. Browsers enforce min/max on the picker but will still take
   * a typed-in date, so it is checked here too. Returns true when they are
   * usable; Generate refuses while they are not.
   */
  function checkDates() {
    var p = currentPeriod();
    if (!p) {
      showDateError(!el.year.value && !el.year.validity.badInput ? "Pick a month and year." :
        "Enter a four-digit year from " + el.year.min + " through " + el.year.max + ".");
      return false;
    }
    var from = el.startDate.value;
    var until = el.endDate.value;
    // ISO dates sort as plain text, so these comparisons are exact.
    var outside = (from && (from < p.startISO || from > p.endISO)) ||
                  (until && (until < p.startISO || until > p.endISO));
    if (outside) {
      showDateError("That date is outside the " + Sched.MONTHS[parseInt(el.month.value, 10)] +
        " " + el.year.value + " report period (" + p.label + ") — pick a date inside it.");
      return false;
    }
    if (from && until && from > until) {
      showDateError("Start date is after end date.");
      return false;
    }
    showDateError(null);
    return true;
  }

  // "2026-09-06" -> "9/6", for the quiet note about a narrowed period.
  function shortDate(iso) {
    var parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    return parseInt(parts[1], 10) + "/" + parseInt(parts[2], 10);
  }

  /* ========================== THE CLASS LIST ================================
   * Each class is one block on the page: its code, how many credits it carries,
   * its automatic start/end times, and the "meets at set times" tick box.
   * Ticking that box opens a small day/start/end editor underneath, which can
   * hold several days, and — when the class meets for fewer hours than it
   * carries in credits — a quiet note and one switch offering to add the rest.
   * Every control here calls refreshPlaceholders() so the displayed times and
   * the hours summary update as soon as anything changes.
   */

  var DAY_OPTIONS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function clockValue(minutes) {
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  }

  function bindDateSummary(details, title, fallback) {
    var fields = details.querySelectorAll("input");
    function update() {
      var from = fields[0].value, until = fields[1].value;
      function label(iso) {
        return new Date(iso + "T12:00:00").toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"});
      }
      var range = from && from === until ? label(from)
        : from && until ? label(from) + " – " + label(until)
        : from ? "From " + label(from) : until ? "Through " + label(until) : fallback;
      details.querySelector("summary").textContent = title + " · " + range;
    }
    details.addEventListener("input", update);
    update();
  }

  function addMeetingRow(item, meeting) {
    var list = item.querySelector(".meeting-list");
    var row = document.createElement("div");
    row.className = "meeting-row";
    var dayOpts = '<option value="">Day</option>';
    DAY_OPTIONS.forEach(function (d, i) {
      dayOpts += '<option value="' + i + '">' + d + "</option>";
    });
    row.innerHTML =
      '<label class="field-day"><span class="field-caption">Day</span><select class="m-day">' + dayOpts + "</select></label>" +
      '<label class="field-start"><span class="field-caption">Starts</span><input class="m-start" type="time" /></label>' +
      '<label class="field-end"><span class="field-caption">Ends</span><input class="m-end" type="time" /></label>' +
      '<button class="del" type="button" title="Remove this meeting">×</button>';
    row.querySelector(".del").addEventListener("click", function () {
      row.remove();
      if (el.classList.contains(item)) refreshPlaceholders();
    });
    row.insertAdjacentHTML("beforeend", '<details class="meeting-dates"><summary></summary>' +
      '<p class="hint">Set dates here only if this meeting runs for part of the course. Clear both to follow the course dates.</p>' +
      '<div class="grid2"><label>Meeting starts<input class="m-from" type="date" /></label><label>Meeting ends<input class="m-until" type="date" /></label></div></details>');
    if (meeting) {
      row.querySelector(".m-day").value = meeting.day;
      row.querySelector(".m-start").value = clockValue(meeting.startMin);
      row.querySelector(".m-end").value = clockValue(meeting.endMin);
      if (!meeting.usesCourseDates) {
        row.querySelector(".m-from").value = meeting.startDate;
        row.querySelector(".m-until").value = meeting.endDate;
      }
    }
    bindDateSummary(row.querySelector(".meeting-dates"), "Meeting dates", "Uses course dates");
    list.appendChild(row);
    return row;
  }

  function addMeetingEditor(item, meetings) {
    var editor = document.createElement("div");
    editor.className = "meetings";
    editor.innerHTML =
      '<div class="meeting-list"></div>' +
      '<button class="add-meeting ghost small" type="button">+ Add another day</button>' +
      '<p class="meet-hint" hidden>Add this class’s meeting day and time.</p>';
    item.appendChild(editor);
    meetings.forEach(function (m) { addMeetingRow(editor, m); });
    editor.querySelector(".add-meeting").addEventListener("click", function () {
      addMeetingRow(editor);
      if (el.classList.contains(editor)) refreshPlaceholders();
    });
    return editor;
  }

  function showMeetings(item, scheduled) {
    var editor = item.querySelector(".meetings");
    editor.hidden = !scheduled;
    if (scheduled && !editor.querySelector(".meeting-row")) addMeetingRow(editor);
  }

  function addUnavailableTime(group) {
    var row=document.createElement("div");row.className="unavailable-time time-options";
    row.innerHTML='<label>Starts<input class="u-start" type="time" /></label>'+
      '<label>Ends<input class="u-end" type="time" /></label>'+
      '<button type="button" class="ghost remove-time">Remove time</button>';
    row.querySelector(".remove-time").addEventListener("click",function(){row.remove();refreshPlaceholders();});
    group.querySelector(".unavailable-times").appendChild(row);
  }

  function addUnavailableRow() {
    var row=document.createElement("div");row.className="unavailable-row";
    row.innerHTML='<fieldset><legend>Unavailable days</legend>'+DAY_OPTIONS.map(function(day,i){
      return '<label class="check"><input type="checkbox" value="'+i+'" />'+day+'</label>';
    }).join("")+'</fieldset><p class="hint unavailable-repeat">Repeats every week on the selected days.</p>'+
      '<div class="unavailable-times"></div>'+
      '<details class="unavailable-dates"><summary>Limit to dates (optional)</summary>'+
      '<p class="hint">For one day, enter First date only. Add Last date for a longer period. Clear both to repeat every week.</p>'+
      '<div class="grid2"><label>First date<input class="u-from" type="date" /></label>'+
      '<label><span>Last date <span class="opt">(optional)</span></span><input class="u-until" type="date" /></label></div></details>'+
      '<p class="class-error unavailable-date-error" role="alert" hidden></p><div class="unavailable-actions">'+
      '<button type="button" class="ghost small add-unavailable-time">+ Add time</button>'+
      '<button type="button" class="ghost small remove-unavailable-group">Remove these days and times</button></div>';
    row.querySelector(".remove-unavailable-group").addEventListener("click",function(){row.remove();refreshPlaceholders();});
    row.querySelector(".add-unavailable-time").addEventListener("click",function(){addUnavailableTime(row);refreshPlaceholders();});
    addUnavailableTime(row);
    row.addEventListener("input",refreshPlaceholders);row.addEventListener("change",refreshPlaceholders);
    $("unavailableList").appendChild(row);
    refreshPlaceholders();
  }
  function readUnavailable() {
    var out=[];
    $("unavailableList").querySelectorAll(".unavailable-row").forEach(function(row){
      var days=row.querySelectorAll('input[type="checkbox"]:checked');
      var times=row.querySelectorAll(".unavailable-time");
      var from=row.querySelector(".u-from").value,until=row.querySelector(".u-until").value;
      var dateError="";
      if(until&&!from)dateError="Enter First date, or clear Last date to repeat every week.";
      else if(from&&until&&from>until)dateError="Last date must be on or after First date.";
      else if(from&&days.length){
        // Native date values are ISO strings. Use local noon to retain the
        // selected calendar day in Hawaii and across daylight-saving changes.
        var first=new Date(from+"T12:00:00"),last=new Date((until||from)+"T12:00:00"),matches=false;
        for(var n=0;n<7&&first<=last;n++,first.setDate(first.getDate()+1)){
          if(Array.prototype.some.call(days,function(day){return Number(day.value)===first.getDay();})){matches=true;break;}
        }
        if(!matches)dateError="Select a weekday that falls within these dates.";
      }
      var error=row.querySelector(".unavailable-date-error");
      error.textContent=dateError;error.hidden=!dateError;
      function dateText(iso){return new Date(iso+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});}
      row.querySelector(".unavailable-repeat").textContent=dateError ? "Check the dates below." : from
        ? "Applies only "+dateText(from)+(until&&until!==from?" through "+dateText(until):"")+" on the selected days."
        : "Repeats every week on the selected days.";
      if(!times.length)out.push({day:null,startMin:null,endMin:null});
      var hasInterval=Array.prototype.some.call(times,function(t){
        return t.querySelector(".u-start").value && t.querySelector(".u-end").value;
      });
      times.forEach(function(time){
        var start=Sched.parseTime(time.querySelector(".u-start").value),end=Sched.parseTime(time.querySelector(".u-end").value);
        // A spare blank row after a completed interval is harmless.
        if(hasInterval && start==null && end==null && !time.querySelector("input:invalid"))return;
        // Native clocks represent midnight as 00:00; unavailable ends mean day's end.
        if(end===0)end=1440;
        if(!days.length)out.push({day:null,startMin:start,endMin:end});
        days.forEach(function(day){var block={day:Number(day.value),startMin:start,endMin:end};
          if(from||until){block.startDate=from;block.endDate=until||from;}
          out.push(block);});
      });
    });return out;
  }
  function addStudySlot(item) {
    var row=document.createElement("div");row.className="study-slot time-options";
    row.innerHTML='<label>Study day<select class="s-day"><option value="">Day</option>'+DAY_OPTIONS.map(function(d,i){return '<option value="'+i+'">'+d+'</option>';}).join("")+'</select></label>'+
      '<label>Starts<input class="s-start" type="time" /></label>'+
      '<label><span>Hours <span class="opt">(optional)</span></span><input class="s-hours" type="number" min="0.016666666666666666" step="any" placeholder="Automatic share" /></label>'+
      '<button type="button" class="ghost remove-time">Remove</button>'+
      '<span class="class-error study-hours-error" hidden>Enter at least one minute (0.017 hours) or leave Hours blank.</span>';
    row.querySelector(".remove-time").addEventListener("click",function(){row.remove();refreshPlaceholders();});
    item.querySelector(".study-slots").appendChild(row);
  }

  function addClassRow(code, imported) {
    var item = document.createElement("div");
    item.className = "class-item";
    var creditOpts = "";
    Sched.CREDIT_OPTIONS.forEach(function (n) {
      creditOpts += '<option value="' + n + '">' + n + "</option>";
    });
    item.innerHTML =
      '<div class="class-row">' +
        '<label class="field-code"><span class="field-caption">Class code</span><input class="c-code" type="text" placeholder="e.g. ACC 201" autocomplete="off" /></label>' +
        '<label class="field-credits"><span class="field-caption">Credits</span><select class="c-credits">' + creditOpts + "</select></label>" +
        '<button class="del" type="button" title="Remove class">×</button>' +
      "</div>" +
      '<label class="check meets-line">' +
        '<input class="c-meets" type="checkbox" /> Does this class meet in person or online at scheduled times?' +
      "</label>" +
      '<details class="async-times"><summary>Automatic attendance</summary>' +
        '<p class="hint">Leave both times blank to use credits. Setting a time replaces that schedule with a block on both Monday and Wednesday. The default block lasts 90 minutes. Times may move around conflicts.</p>' +
        '<div class="time-options"><label>Starts<input class="c-start" type="time" /></label>' +
        '<label>Ends<input class="c-end" type="time" /></label>' +
        '<button class="ghost reset-times" type="button">Use automatic times</button></div></details>';
    var meetings = imported ? imported.editor : addMeetingEditor(item, []);
    if (imported) item.appendChild(meetings);
    meetings.insertAdjacentHTML("beforeend",
        '<div class="remainder" hidden>' +
          '<p class="remainder-note"></p>' +
          '<label class="check remainder-line">' +
            '<input class="c-remainder" type="checkbox" /> Include additional approved class hours' +
          "</label>" +
          '<p class="hint">For online activities counted as class time, such as recorded lectures.</p>' +
        "</div>");
    item.querySelector(".reset-times").addEventListener("click", function () {
      item.querySelector(".c-start").value = "";
      item.querySelector(".c-end").value = "";
      refreshPlaceholders();
    });
    item.insertAdjacentHTML("beforeend", '<label class="check meets-line"><input class="c-custom-study" type="checkbox" /> Choose study times</label>'+
      '<div class="custom-study" hidden><p class="hint">Choose a day and start time; the end is calculated. One time gets the full weekly study allowance. '+
      'Enter Hours for specific durations. Blank rows split the remaining time evenly. If requests exceed attendance, earlier rows get priority. '+
      'If a preferred time cannot fit, study moves to another available opening in the same week.</p><div class="study-slots"></div>'+
      '<button type="button" class="ghost small add-study">+ Add study time</button></div>'+
      '<details class="study-preview"><summary>Scheduled study times</summary><div class="study-preview-content hint"></div></details>');
    item.querySelector(".c-custom-study").addEventListener("change",function(){
      item.querySelector(".custom-study").hidden=!this.checked;
      if(this.checked&&!item.querySelector(".study-slot"))addStudySlot(item);
      refreshPlaceholders();
    });
    item.querySelector(".add-study").addEventListener("click",function(){addStudySlot(item);refreshPlaceholders();});
    item.insertAdjacentHTML("beforeend", '<details class="course-dates"><summary>Course dates (optional)</summary><p class="hint">Retained when you switch report months. Attendance and study stay within these dates.</p><div class="grid2"><label>Course starts<input class="c-from" type="date" /></label><label>Course ends<input class="c-until" type="date" /></label></div></details>');
    item.querySelector(".c-code").value = code || "";
    item.querySelector(".c-credits").value = String(imported ? Number(imported.credits.value) : Sched.DEFAULT_CREDITS);
    if (imported) {
      item.querySelector(".c-from").value = imported.from.value;
      item.querySelector(".c-until").value = imported.until.value;
    }
    bindDateSummary(item.querySelector(".course-dates"), "Course dates", "Optional");
    item.querySelector(".class-row .del").addEventListener("click", function () {
      item.remove();
      refreshPlaceholders();
    });
    var meets = item.querySelector(".c-meets");
    function updateMode() {
      item.classList.toggle("scheduled", meets.checked);
      showMeetings(item, meets.checked);
    }
    meets.checked = !!imported && imported.mode.value === "scheduled";
    updateMode();
    meets.addEventListener("change", updateMode);
    item.addEventListener("input", refreshPlaceholders);
    item.addEventListener("change", refreshPlaceholders);
    el.classList.appendChild(item);
    return item;
  }

  /* ===================== READING THE PAGE INTO ONE OBJECT ===================
   * Gathers everything typed on the page into the single plain object that
   * schedule.js expects. A class with the tick box on becomes a list of
   * meetings; a class without it is left for the tool to time automatically.
   * Credits determine automatic async attendance and flexible allowances;
   * both study forms follow the resulting attendance.
   */

  // True once a row has at least one meeting with a day, a start and an end.
  function hasCompleteMeeting(item) {
    return Array.prototype.slice.call(item.querySelectorAll(".meeting-row")).some(function (mr) {
      return mr.querySelector(".m-day").value !== "" &&
             Sched.parseTime(mr.querySelector(".m-start").value) != null &&
             Sched.parseTime(mr.querySelector(".m-end").value) != null;
    });
  }

  function readClasses() {
    var items = Array.prototype.slice.call(el.classList.querySelectorAll(".class-item"));
    var out = [];
    items.forEach(function (item) {
      var code = item.querySelector(".c-code").value.trim();
      if (!code) return;
      var credits = parseInt(item.querySelector(".c-credits").value, 10);
      var meets = item.querySelector(".c-meets").checked;
      if (meets) {
        // Scheduled class: collect the completed meeting entries.
        var meetings = [];
        var incomplete = 0;
        Array.prototype.slice.call(item.querySelectorAll(".meeting-row")).forEach(function (mr) {
          var day = mr.querySelector(".m-day").value;
          var s = Sched.parseTime(mr.querySelector(".m-start").value);
          var e = Sched.parseTime(mr.querySelector(".m-end").value);
          if (e === 0 && s > 0) e = 1440;
          if (day !== "" && s != null && e != null) {
            meetings.push({ day: parseInt(day, 10), startMin: s, endMin: e, startDate: mr.querySelector(".m-from").value, endDate: mr.querySelector(".m-until").value });
          } else if (day !== "" || s != null || e != null) {
            incomplete++;
          }
        });
        out.push({
          code: code,
          credits: credits,
          meetsSetTimes: true,
          meetings: meetings,
          incompleteMeetings: incomplete,
          addRemainder: item.querySelector(".c-remainder").checked
        });
      } else {
        var startMin = Sched.parseTime(item.querySelector(".c-start").value);
        var endMin = Sched.parseTime(item.querySelector(".c-end").value);
        if (endMin === 0) endMin = 1440;
        out.push({
          code: code,
          credits: credits,
          startMin: startMin != null ? startMin : null,
          endMin: endMin != null ? endMin : null
        });
      }
      var cl=out[out.length-1];
      cl.startDate=item.querySelector(".c-from").value;
      cl.endDate=item.querySelector(".c-until").value;
      cl.customStudy=item.querySelector(".c-custom-study").checked;
      cl.studySlots=Array.prototype.map.call(item.querySelectorAll(".study-slot"),function(row){
        var day=row.querySelector(".s-day").value;
        var input=row.querySelector(".s-hours");
        var minutes=input.value==="" ? null : Math.round(input.valueAsNumber*60);
        var invalidHours=!input.validity.valid || (minutes!=null && !Number.isSafeInteger(minutes));
        input.setAttribute("aria-invalid", String(invalidHours && cl.customStudy));
        row.querySelector(".study-hours-error").hidden=!invalidHours || !cl.customStudy;
        return {day:day===""?null:Number(day),startMin:Sched.parseTime(row.querySelector(".s-start").value),
          minutes:minutes,invalidHours:invalidHours};
      });
    });
    return out;
  }

  function buildConfig() {
    var dayStartMin = Sched.parseTime(el.dayStart.value);
    if (dayStartMin == null) dayStartMin = 8 * 60;
    return {
      name: el.name.value.trim(),
      institution: el.institution.value.trim(),
      classes: readClasses(),
      unavailable: readUnavailable(),
      dayStartMin: dayStartMin,
      blockMinutes: BLOCK_MINUTES,
      month: parseInt(el.month.value, 10),
      year: reportYear(),
      startDate: el.startDate.value || null,
      endDate: el.endDate.value || null
    };
  }

  /* ========================= KEEPING THE PAGE FRESH =========================
   * Runs after every change anywhere in the class list. It asks schedule.js
   * for the current timetable and writes the resulting times back into each
   * class row. The hours and expanded study preview use the actual dated rows;
   * invalid entries and unplaced hours appear as notices without blocking downloads.
   */

  function showClassError(message) {
    el.classError.textContent = message || "";
    el.classError.hidden = !message;
  }

  function refreshPlaceholders() {
    markEdited();
    var cfg = buildConfig();
    var tmpl = Sched.buildWeekTemplate(cfg);
    if (tmpl.error) {
      showClassError(tmpl.error.message);
      renderHoursPanel(cfg, null);
      return;
    }
    showClassError(null);
    var items = Array.prototype.slice.call(el.classList.querySelectorAll(".class-item"));

    // A row set to "meets at set times" but with nothing entered yet gets a
    // one-line nudge, so the space that opens up under it is explained.
    items.forEach(function (item) {
      var hint = item.querySelector(".meet-hint");
      if (hint) hint.hidden = !(item.querySelector(".c-meets").checked && !hasCompleteMeeting(item));
    });

    var ci = 0; // index into cfg.classes (rows with a code)
    items.forEach(function (item) {
      var code = item.querySelector(".c-code").value.trim();
      var summary = item.querySelector(".async-times summary");
      summary.textContent = "Automatic attendance";
      if (!code) {
        showRemainderOffer(item, null);
        return;
      }
      var idx = ci++;
      showRemainderOffer(item, tmpl.classInfo[idx]);
      var ph = tmpl.asyncPlaceholders[idx];
      var custom = cfg.classes[idx].startMin != null || cfg.classes[idx].endMin != null;
      if (custom) summary.textContent = "Custom attendance";
      if (!ph) return; // scheduled class or no available attendance slot
      summary.textContent +=
        " · First block " + Sched.formatTime(ph.startMin) + "–" + Sched.formatTime(ph.endMin) +
        " · " + Sched.formatTotal(tmpl.classInfo[idx].attendanceMin) + " hrs/week";
    });
    renderHoursPanel(cfg, tmpl);
  }

  /*
   * The quiet note and the one switch on a scheduled class row. It appears only
   * when the class meets for fewer hours than it carries in credits, which is
   * the only time there is anything to add. The switch stays off unless the
   * student turns it on; with it off the class documents its real meetings and
   * nothing else. The numbers come straight from the engine, so the note can
   * never disagree with the forms.
   */
  function showRemainderOffer(item, info) {
    var box = item.querySelector(".remainder");
    if (!box) return;
    var offer = !!info && info.scheduled && info.meetingMin > 0 && info.shortfallMin > 0;
    box.hidden = !offer;
    if (!offer) return;
    box.querySelector(".remainder-note").textContent =
      "Scheduled meetings total " + Sched.formatTotal(info.meetingMin) + " hrs/week. " +
      "Select the option below to add " + Sched.formatTotal(info.shortfallMin) +
      " hrs/week before holiday adjustments.";
  }

  /* ========================== THE HOURS SUMMARY =============================
   * The panel under the class list. Its numbers come from the same timetable
   * the PDFs are built from, so it can never quietly disagree with them.
   * With no forms ticked it greys out and previews what all of them would
   * document. It is informational only — required hours vary by situation.
   */
  // Include empty weeks in the report and count study just once, even with
  // both study forms selected. Use local calendar dates across DST changes.
  function renderWeeks(period, rows) {
    el.hpWeeks.replaceChildren();
    el.hpWeeks.parentElement.hidden = !period || !rows;
    if (!period || !rows) return;
    function label(d) { return (d.getMonth() + 1) + "/" + d.getDate(); }
    var start = new Date(period.start);
    while (start <= period.end) {
      var end = new Date(start);
      end.setDate(end.getDate() + 6);
      var minutes = rows.reduce(function (sum, row) {
        return sum + (row.dateObj >= start && row.dateObj <= end ? Math.round(row.hours * 60) : 0);
      }, 0);
      var line = document.createElement("div");
      line.className = "hours-line";
      var value = document.createElement("span");
      value.className = "hp-val";
      value.textContent = Sched.formatTotal(minutes) + " hrs";
      line.append(label(start) + "–" + label(end), value);
      el.hpWeeks.appendChild(line);
      start.setDate(start.getDate() + 7);
    }
  }

  function renderHoursPanel(cfg, tmpl) {
    if (!cfg) cfg = buildConfig();
    if (tmpl === undefined) tmpl = Sched.buildWeekTemplate(cfg);
    var dated = tmpl && !tmpl.error && Number.isInteger(cfg.year) ? Sched.compute(cfg) : null;
    var broken = !dated || dated.error;
    var notices=dated&&!dated.error ? (dated.warnings || []).slice() : [];
    if(dated&&!dated.error)(dated.shortfalls || []).forEach(function(s){
      notices.push("Week of "+s.week+": "+s.code+" — "+Sched.formatTotal(s.minutes)+" "+s.kind+" hours could not fit. These hours are not on the forms.");
    });
    if (dated && !dated.error && cfg.classes.length && !dated.attendanceRows.length && !dated.studyRows.length) {
      notices.unshift(emptyScheduleMessage(cfg));
    }
    $("scheduleNotices").replaceChildren();
    notices.forEach(function(message){var p=document.createElement("p");p.textContent=message;$("scheduleNotices").appendChild(p);});
    $("scheduleNotices").hidden=!notices.length;
    var previewIndex=0;
    Array.prototype.forEach.call(el.classList.querySelectorAll(".class-item"),function(item){
      var code=item.querySelector(".c-code").value.trim();
      var host=item.querySelector(".study-preview-content");host.replaceChildren();
      if(!code||broken)return;
      var ix=previewIndex++;
      var rows=dated.studyRows.filter(function(r){return r.classIndex===ix;});
      if(!rows.length){host.textContent="No study time is scheduled for these dates.";return;}
      rows.forEach(function(r){var line=document.createElement("div");line.textContent=r.dateFull+": "+r.start+"–"+r.end+" ("+r.total+" hrs)";host.appendChild(line);});
    });
    var classMin = broken ? 0 : dated.attendanceRows.reduce(function (sum, row) { return sum + row.hours * 60; }, 0);
    var studyMin = broken ? 0 : dated.studyRows.reduce(function (sum, row) { return sum + row.hours * 60; }, 0);

    /*
     * One plain line of context: how many FTW weeks the chosen month covers
     * and the dates they run between. It states what the form spans and
     * nothing more — whether that is enough hours is between the student and
     * their case manager. If the dates below have been narrowed, that is noted
     * quietly on the end rather than changing the period itself.
     */
    var period = (!isNaN(cfg.month) && !isNaN(cfg.year))
      ? Sched.reportPeriod(cfg.year, cfg.month) : null;
    if (!period) {
      el.hpPeriodVal.textContent = "\u2014";
    } else {
      var line = period.weeks + " FTW week" + (period.weeks === 1 ? "" : "s") +
        " (" + period.label + ")";
      var from = cfg.startDate || period.startISO;
      var until = cfg.endDate || period.endISO;
      if (from !== period.startISO || until !== period.endISO) {
        line += " \u00b7 using " + shortDate(from) + "\u2013" + shortDate(until);
      }
      el.hpPeriodVal.textContent = line;
    }

    var want816 = el.form816.checked;
    var wantStudy = el.form819.checked || el.form817.checked;
    var anyForm = want816 || wantStudy;

    // With no forms checked, preview what all categories would document.
    var showClass = anyForm ? want816 : true;
    var showStudy = anyForm ? wantStudy : true;
    var totalMin = (showClass ? classMin : 0) + (showStudy ? studyMin : 0);

    el.hpClassRow.hidden = !showClass;
    el.hpStudyRow.hidden = !showStudy;
    el.hpClassVal.textContent = broken ? "—" : Sched.formatTotal(classMin) + " hrs/period";
    el.hpStudyVal.textContent = broken ? "—" : Sched.formatTotal(studyMin) + " hrs/period";
    el.hpTotalVal.textContent = broken ? "—" : Sched.formatTotal(totalMin) + " hrs/period";
    var typical = broken ? 0 : (showClass ? tmpl.classWeekMin : 0) + (showStudy ? tmpl.studyWeekMin : 0);
    el.hpWeekVal.textContent = broken ? "—" : Sched.formatTotal(typical) + " hrs/week";
    renderWeeks(period, broken || !cfg.classes.length ? null :
      (showClass ? dated.attendanceRows : []).concat(showStudy ? dated.studyRows : []));
    el.hpTotalLabel.textContent = anyForm ? "Total documented" : "Total they would document";
    el.hpNote.hidden = anyForm;
    el.hoursPanel.classList.toggle("preview", !anyForm);
  }

  /* ====================== FETCHING AND SAVING THE PDFS ======================
   * The blank forms sit next to this page and are fetched once each. Finished
   * files are handed to the browser as ordinary downloads.
   */

  async function getBlank(form) {
    if (blankBytes[form.key]) return blankBytes[form.key];
    var resp = await fetch(encodeURI(form.blank));
    if (!resp.ok) throw new Error("Could not load " + form.blank + " (" + resp.status + ")");
    var buf = await resp.arrayBuffer();
    blankBytes[form.key] = new Uint8Array(buf);
    return blankBytes[form.key];
  }

  function download(bytes, filename) {
    var blob = new Blob([bytes], { type: "application/pdf" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function lastName(name) {
    var parts = name.trim().split(/\s+/);
    var last = parts.length ? parts[parts.length - 1] : "Student";
    return last.replace(/[^A-Za-z0-9]/g, "") || "Student";
  }

  function setStatus(msg, kind) {
    el.status.textContent = msg;
    el.status.className = "status" + (kind ? " " + kind : "");
  }

  var editRevision = 0;
  function markEdited() {
    editRevision++;
    if (!el.generate.disabled && el.status.textContent) setStatus("");
  }

  function showInstitutionPrint() {
    var entered = el.institution.value.trim();
    var printed = Fill.printableInstitution(entered);
    var note = $("institutionPrint");
    note.hidden = printed === entered;
    note.textContent = note.hidden ? "" : "With the PDF font, the institution will appear as “" + printed + "”.";
  }

  /*
   * A month too big for one copy of a form continues into a second file.
   * pdffill.js does the cutting (it is the one that knows each form's row
   * capacity); this only names the files. The first copy keeps the plain
   * filename, each later one is marked "_continued".
   */
  function partSuffix(index) {
    if (index === 0) return "";
    return index === 1 ? "_continued" : "_continued" + index;
  }

  /* ============================ MAKING THE PDFS =============================
   * Checks the entries first and refuses with a plain message if something is
   * required identifying information is missing. Then it works out the timetable
   * once and fills every ticked form from it. Downloads are spaced slightly
   * apart because browsers drop files that arrive all at once.
   */

  async function generate() {
    var wanted = FORMS.filter(function (f) { return $(f.checkbox).checked; });
    if (!wanted.length) {
      setStatus("Select at least one form to generate.", "err"); return;
    }

    var cfg = buildConfig();
    if (!cfg.classes.length) { setStatus("Add at least one class.", "err"); return; }
    if (!cfg.name) { setStatus("Enter the student name first.", "err"); return; }
    if (!checkDates()) { setStatus(el.dateError.textContent, "err"); return; }
    var invalidStudy=cfg.classes.find(function(c) {
      return c.customStudy && c.studySlots.some(function(slot){return slot.invalidHours;});
    });
    if (invalidStudy && (el.form819.checked || el.form817.checked)) {
      setStatus(invalidStudy.code + ": correct the highlighted study Hours or clear them for an automatic share.", "err");
      return;
    }
    var unavailableDateError=$("unavailableList").querySelector(".unavailable-date-error:not([hidden])");
    if(unavailableDateError){setStatus(unavailableDateError.textContent,"err");return;}
    var generatedRevision = editRevision;
    el.generate.disabled = true;
    setStatus("Generating…");
    try {
      var res = Sched.compute(cfg);
      if (res.error) {
        showClassError(res.error.message);
        setStatus(res.error.message, "err");
        return;
      }
      // An empty form is not a successful report. Still generate every selected
      // form that has rows when only part of the requested hours can fit.
      var populated = wanted.filter(function (form) { return res[form.rows].length; });
      if (!populated.length) {
        setStatus((!res.attendanceRows.length && !res.studyRows.length
          ? emptyScheduleMessage(cfg) : "No hours are available for the selected forms.") +
          " No empty forms were downloaded.", "err");
        return;
      }
      var skippedEmpty = populated.length !== wanted.length;
      wanted = populated;
      var header = {
        name: cfg.name,
        institution: cfg.institution,
        monthYear: res.monthYearLabel
      };

      // Fill each ticked form from the same computed rows. Filenames are
      // <form>_<last name>_<Mon><year>.pdf, e.g. DHS816_Attendance_Lee_Aug2026.pdf
      // A month too big for one copy of a form continues into a second file
      // with "_continued" on the end rather than losing the extra rows.
      var ln = lastName(cfg.name);
      var tag = res.monAbbr + cfg.year;
      var jobs = [];      // { bytes, filename }
      var continued = 0;  // extra copies needed beyond the first of each form
      for (var fi = 0; fi < wanted.length; fi++) {
        var form = wanted[fi];
        var blank = await getBlank(form);
        var parts = Fill.splitIntoForms(res[form.rows], form.key);
        continued += parts.length - 1;
        for (var pi = 0; pi < parts.length; pi++) {
          var out = await Fill.fill(window.PDFLib, blank, form.key, header, parts[pi]);
          jobs.push({
            bytes: out.bytes,
            filename: form.prefix + ln + "_" + tag + partSuffix(pi) + ".pdf"
          });
        }
      }

      // Stagger the downloads so browsers don't drop the later files.
      jobs.forEach(function (job, i) {
        setTimeout(function () { download(job.bytes, job.filename); }, i * 350);
      });

      if (generatedRevision !== editRevision) {
        setStatus("You made changes while the PDFs were being prepared. Generate again to include those changes.", "warn");
        return;
      }

      var schedulingNote = (res.shortfalls.length || res.warnings.length)
        ? " Review the scheduling notices above; the PDFs contain the hours that could be recorded." : "";
      if (skippedEmpty) schedulingNote += " Empty forms were not downloaded.";
      var noun = jobs.length === 1 ? "PDF" : jobs.length + " PDFs";
      if (continued > 0) {
        setStatus("Done. " + noun + " downloaded. " + res.monthYearLabel + " needs more rows " +
          "than one copy of the form holds, so the rest are in the file" +
          (continued === 1 ? "" : "s") + " ending “_continued” — sign and submit " +
          (continued === 1 ? "it" : "them") + " too." + schedulingNote, "warn");
      } else {
        setStatus("Done. " + noun + " downloaded. Sign them in Adobe after opening." + schedulingNote, schedulingNote ? "warn" : "ok");
      }
    } catch (e) {
      console.error(e);
      setStatus("Error: " + e.message, "err");
    } finally {
      el.generate.disabled = false;
    }
  }

  /* ========================= THE "HOW TO USE" WINDOW ========================
   * The pop-up behind the "How to use" button. Closes on Escape or on a click
   * outside it, and keeps keyboard focus inside while it is open so it can be
   * used without a mouse.
   */

  function setupHowTo() {
    var overlay = el.howToOverlay;
    var dialog = overlay.querySelector(".modal");

    function focusable() {
      return Array.prototype.slice.call(
        dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
    }

    function onKeydown(e) {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab") return;
      // Focus trap.
      var items = focusable();
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    }

    function open() {
      overlay.hidden = false;
      document.addEventListener("keydown", onKeydown);
      el.howToClose.focus();
    }

    function close() {
      overlay.hidden = true;
      document.removeEventListener("keydown", onKeydown);
      el.howToBtn.focus();
    }

    el.howToBtn.addEventListener("click", open);
    el.howToClose.addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close(); // click outside the dialog
    });
  }

  function setupImport() {
    var fileInput=$("scheduleFile"),status=$("importStatus"),review=$("importReview"),originalUrl;
    function field(host,label,value,type) {
      var wrap=document.createElement("label");wrap.textContent=label;
      var input=document.createElement("input");input.type=type || "text";input.value=value == null ? "" : value;
      wrap.appendChild(input);host.appendChild(wrap);return input;
    }
    fileInput.addEventListener("change",async function(){
      var file=fileInput.files[0];if(!file)return;
      review.replaceChildren();review.hidden=true;fileInput.disabled=true;
      try {
        var reader=await import("./import-reader.mjs?v=7.3.7");
        var result=await reader.readSchedule(file,function(message){status.textContent=message;});
        if(!result.courses.length)throw new Error("No supported course entries were found. Try the STAR print view, or enter your classes manually.");
        status.textContent="Found "+result.courses.length+" courses across "+result.pages+" pages."+(result.ocr?" Scanned text was recognized: check every field against the original.":" Review before using this information.");
        if(originalUrl)URL.revokeObjectURL(originalUrl);originalUrl=URL.createObjectURL(file);
        var source=document.createElement("a");source.href=originalUrl;source.target="_blank";source.rel="noopener";source.textContent="Open original schedule for comparison";review.appendChild(source);
        var info=document.createElement("div");info.className="grid2";review.appendChild(info);
        var name=field(info,"Student name",result.name || el.name.value);
        var institution=field(info,"Institution",result.institution || el.institution.value);
        if(result.institutions.length>1){
          var campusNote=document.createElement("p");
          campusNote.className="hint";
          campusNote.textContent="STAR lists "+result.institutions.length+" schools. Check which names should appear on all forms and edit the Institution field above if needed.";
          review.appendChild(campusNote);
        }
        var entries=result.courses.map(function(c){
          var box=document.createElement("div");box.className="import-course";review.appendChild(box);
          var grid=document.createElement("div");grid.className="grid2";box.appendChild(grid);
          var code=field(grid,"Course code",c.code),credits=field(grid,"Credits",c.credits,"number");credits.min=1;credits.max=4;
          var from=field(grid,"Course starts",c.startDate,"date"),until=field(grid,"Course ends",c.endDate,"date");
          var label=document.createElement("label");label.textContent="Attendance type";
          var mode=document.createElement("select");
          [["async","Async — no scheduled meetings"],["scheduled","Meets at scheduled times"]].forEach(function(pair){var o=document.createElement("option");o.value=pair[0];o.textContent=pair[1];mode.appendChild(o);});
          mode.value=c.mode;label.appendChild(mode);box.appendChild(label);
          var editor=addMeetingEditor(box,c.meetings);
          function updateMode(){showMeetings(box,mode.value==="scheduled");}
          mode.addEventListener("change",updateMode);
          updateMode();
          c.notes.forEach(function(note){var n=document.createElement("p");n.className="class-error";n.textContent=note;box.appendChild(n);});
          var details=document.createElement("details"),summary=document.createElement("summary"),text=document.createElement("pre");summary.textContent="Extracted source text";text.textContent=c.source;details.append(summary,text);box.appendChild(details);
          return {editor:editor,code:code,credits:credits,from:from,until:until,mode:mode};
        });
        var check=document.createElement("label");check.className="check import-confirm";var confirmed=document.createElement("input");confirmed.type="checkbox";check.append(confirmed,document.createTextNode("I checked the extracted information against my schedule."));review.appendChild(check);
        var apply=document.createElement("button");apply.type="button";apply.className="primary";apply.textContent="Use these classes";review.appendChild(apply);
        var note=document.createElement("p");note.className="hint";note.textContent="Replaces the current class list. Unavailable times, report month and form selection are kept. You can edit all imported information before generating.";review.appendChild(note);
        var issue=document.createElement("p");issue.className="class-error";issue.hidden=true;issue.setAttribute("role","alert");review.appendChild(issue);
        apply.addEventListener("click",function(){
          var error=!confirmed.checked?"Check the review box after comparing with your schedule.":"";
          entries.forEach(function(e){if(!e.code.value.trim()||![1,2,3,4].includes(Number(e.credits.value)))error="Each course needs a code and 1–4 credits.";
            if(e.from.value&&e.until.value&&e.from.value>e.until.value)error="A course start date is after its end date.";});
          if(error){issue.textContent=error;issue.hidden=false;return;}
          el.classList.replaceChildren();el.name.value=name.value.trim();el.institution.value=institution.value.trim();
          showInstitutionPrint();
          entries.forEach(function(e){addClassRow(e.code.value.trim(),e);});
          refreshPlaceholders();
          review.hidden=true;
          review.replaceChildren();
          fileInput.value="";
          status.textContent="Imported "+entries.length+" "+(entries.length===1?"course":"courses")+". Edit the student and classes below. Additional approved hours are off. ";
          var jump=document.createElement("a");
          jump.href="#classList";jump.textContent="Edit classes";
          status.appendChild(jump);
        });
        review.hidden=false;
      }catch(error){status.textContent="Import could not finish: "+error.message+" Your existing entries have not changed.";}
      finally{fileInput.disabled=false;}
    });
  }

  /* ============================== STARTUP ===================================
   * Runs once when the page loads: builds the dropdowns, adds the first empty
   * class row, wires up the buttons, and pre-fetches the blank PDFs.
   */

  function init() {
    fillMonthYear();
    syncPeriodDates(true);
    addClassRow(""); // start empty: one placeholder row reading "e.g. ACC 201"
    refreshPlaceholders();

    $("addUnavailable").addEventListener("click",addUnavailableRow);
    el.addClass.addEventListener("click", function () { addClassRow(""); refreshPlaceholders(); });
    el.dayStart.addEventListener("input", refreshPlaceholders);

    // Changing the month or year moves the whole report period, so the date
    // boxes are re-bounded and reset to the new full span.
    el.month.addEventListener("change", function () {
      syncPeriodDates(true); refreshPlaceholders();
    });
    el.year.addEventListener("input", function () {
      labelMonths(); syncPeriodDates(true); refreshPlaceholders();
    });
    [el.startDate, el.endDate].forEach(function (n) {
      n.addEventListener("change", function () { checkDates(); refreshPlaceholders(); });
      n.addEventListener("input", function () { checkDates(); refreshPlaceholders(); });
    });
    [el.name, el.institution].forEach(function (n) {
      n.addEventListener("input", markEdited);
    });
    el.institution.addEventListener("input", showInstitutionPrint);
    showInstitutionPrint();
    [el.form816, el.form819, el.form817].forEach(function (n) {
      n.addEventListener("change", function () { markEdited(); renderHoursPanel(); });
    });
    el.generate.addEventListener("click", generate);
    setupHowTo();
    setupImport();

    // Fetch the blank PDFs now so the first Generate is instant, and so a
    // missing file shows up straight away rather than at download time.
    FORMS.forEach(function (f) { getBlank(f).catch(function () {}); });
  }

  /*
   * If a script failed to load (stale cache, interrupted sync, bad deploy) the page
   * would otherwise sit there looking normal but completely inert. Surface it instead.
   */
  function fatal(msg) {
    var box = document.createElement("p");
    box.className = "class-error";
    box.setAttribute("role", "alert");
    box.textContent = "This page didn’t load correctly — " + msg +
      " Please refresh the page (Ctrl+Shift+R, or Cmd+Shift+R on a Mac).";
    var host = $("classList") || document.body;
    host.parentNode.insertBefore(box, host);
  }

  function boot() {
    if (!Sched || !Fill) {
      fatal("some of its files are missing or out of date.");
      return;
    }
    try {
      init();
    } catch (e) {
      console.error(e);
      fatal("it hit an error while starting up (" + e.message + ").");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
