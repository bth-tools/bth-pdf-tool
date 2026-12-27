/* Optional Quick Reference Guide. This module only reads the form's section
 * markers. The document remains the scroll container in every layout. */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const guide = byId("guide");
  const toggle = byId("howToBtn");
  const form = document.querySelector(".wrap");
  const classes = byId("classList");
  const details = byId("guideDetails");
  const signing = byId("guideSigning");
  const picker = byId("guideSelect");
  const more = byId("guideMore");
  const prev = byId("guidePrev");
  const next = byId("guideNext");
  const panels = guide.querySelectorAll(".guide-panel");
  const steps = Array.from(byId("guideContent").content.querySelectorAll("li"));
  const hint = document.createElement("p");
  hint.className = "guide-hint";
  picker.add(new Option("All steps", ""));
  let current = 1, recentClass, detailStep, target, session;
  let flashTimer, scrollTimer, frame, navigating, anchor, interactionY;

  // Reserve space for the longest summary so tracking a different step
  // never moves the controls, even when a heading wraps.
  const rows = steps.map((step, index) => {
    const number = index + 1;
    const { title, brief } = step.dataset;
    const row = document.createElement("li");
    row.innerHTML = '<button type="button" class="guide-jump">' +
      '<span class="guide-number"></span><span></span><span class="guide-brief"></span></button>' +
      '<button type="button" class="guide-info" aria-controls="guideDetails" aria-expanded="false"></button>';
    const jump = row.firstElementChild;
    const info = row.lastElementChild;
    jump.children[0].textContent = number;
    jump.children[1].textContent = title;
    jump.children[2].textContent = brief;
    info.title = "More details about step " + number + ": " + title;
    info.setAttribute("aria-label", info.title);
    jump.onclick = () => navigate(number);
    info.onclick = () => disclose(number);
    panels[number <= 6 ? 0 : 1].querySelector("ol").append(row);
    picker.add(new Option(number + ". " + title, number));
    const summaries = Array.from(guide.querySelectorAll(".guide-summary"), host => {
      const text = document.createElement("span");
      text.textContent = brief;
      host.append(text);
      return text;
    });
    return { row, jump, info, summaries };
  });
  signing.querySelector("h2").textContent = steps[12].dataset.title;
  signing.querySelector("p").textContent = steps[12].dataset.brief;

  function showStep(number) {
    const old = rows[current - 1];
    old.row.classList.remove("current");
    old.jump.removeAttribute("aria-current");
    old.summaries.forEach(span => span.classList.remove("current"));
    current = number;
    const active = rows[number - 1];
    active.row.classList.add("current");
    active.jump.setAttribute("aria-current", "step");
    active.summaries.forEach(span => span.classList.add("current"));
    byId("guideCount").textContent = number + " of " + steps.length;
    byId("guideTitle").textContent = steps[number - 1].dataset.title;
    picker.value = "";
    prev.disabled = number === 1;
    next.disabled = number === steps.length;
    more.setAttribute("aria-expanded", detailStep === number);
  }

  function guideFocus() {
    return guide.dataset.mode === "compact" ? byId("guideJump") : rows[current - 1].jump;
  }

  function clearFlash() {
    clearTimeout(flashTimer);
    if (target) target.classList.remove("guide-target");
    target = null;
  }

  function collapse() {
    if (!detailStep) return;
    rows[detailStep - 1].info.setAttribute("aria-expanded", "false");
    more.setAttribute("aria-expanded", "false");
    detailStep = null;
    details.hidden = true;
    delete details.dataset.step;
    form.append(details);
  }

  function disclose(number) {
    if (detailStep === number) {
      collapse();
      return;
    }
    collapse();
    detailStep = number;
    rows[number - 1].info.setAttribute("aria-expanded", "true");
    byId("detailTitle").textContent = number + ". " + steps[number - 1].dataset.title;
    const copy = steps[number - 1].cloneNode(true);
    details.querySelector("p").replaceChildren(...copy.childNodes);
    details.dataset.step = number;
    details.hidden = false;
    navigate(number, true);
  }

  // Re-resolve on every jump. Imports can change the class list, and
  // deleting a class or changing attendance can invalidate a previous target.
  function destination(number) {
    const section = form.querySelector('section[data-step="' + number + '"]');
    if (number === 1) return form.querySelector(".theme-picker");
    if (number < 7 || number > 10) return section;
    const item = classes.contains(recentClass) ? recentClass : classes.querySelector(".class-item");
    if (!item) {
      hint.textContent = "Use + Add class or import a STAR schedule to enter class information.";
      byId("addClass").before(hint);
      return byId("addClass");
    }
    if (number === 7) return item.querySelector(".class-row");
    if (number === 10) return item.querySelector(".c-custom-study").closest("label");
    const mode = item.querySelector(".c-meets").closest("label");
    if (number === 8) return mode;
    if (item.classList.contains("scheduled")) return item.querySelector(".meetings");
    hint.textContent = "For a class with fixed meetings, check the scheduled times box below to enter them. Leave it off for an async class.";
    mode.before(hint);
    return mode;
  }

  function focusHere(node) {
    if (!node.matches("button, input, select, [tabindex]")) {
      node.tabIndex = -1;
      node.addEventListener("blur", () => node.removeAttribute("tabindex"), { once: true });
    }
    node.focus({ preventScroll: true });
  }

  function navigate(number, expand = false) {
    clearFlash();
    hint.remove();
    showStep(number);
    const place = destination(number);
    hint.dataset.step = number;
    if (expand) {
      if (place.matches("section")) place.querySelector("h2").after(details);
      else (hint.isConnected ? hint : place).before(details);
    }
    target = expand ? details : place;
    target.classList.add("guide-target");
    flashTimer = setTimeout(clearFlash, 1900);
    // Selecting a jump places the next Tab at the relevant fields. Keep
    // previous/next operable in sequence without needing to tab back.
    const start = expand ? details : hint.isConnected ? hint : place;
    if (expand || ![prev, next].includes(document.activeElement)) focusHere(start);
    navigating = true;
    settle();
    const top = start.getBoundingClientRect().top - guide.offsetHeight - 18;
    window.scrollBy({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  function settle() {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { navigating = false; }, 160);
  }

  function stepAt(node) {
    return Number(node?.closest("[data-step]")?.dataset.step);
  }

  function editing() {
    const field = document.activeElement;
    if (!form.contains(field) || !field.matches("input, select, textarea")) return 0;
    const box = field.getBoundingClientRect();
    return box.bottom > guide.offsetHeight && box.top < innerHeight ? stepAt(field) : 0;
  }

  function interact(event) {
    const field = event.target;
    if (event.type === "pointermove") {
      if (event.pointerType === "touch" || navigating || (!event.movementX && !event.movementY)) return;
      if (editing()) return;
    } else {
      const item = field.closest(".class-item");
      if (item) recentClass = item;
      if (event.type === "focusin") rememberPosition();
    }
    const number = stepAt(field);
    // The scroll event for this same position may still be queued.
    interactionY = number ? scrollY : null;
    if (number && number !== current) showStep(number);
  }

  // Sample one point in the reading area instead of measuring every class
  // or caching a list of controls that can be replaced during import.
  function readingPoint() {
    const box = form.getBoundingClientRect();
    const y = guide.offsetHeight + (innerHeight - guide.offsetHeight) * .32;
    return document.elementFromPoint(box.left + box.width / 2, y);
  }

  function rememberPosition() {
    const node = editing() ? document.activeElement :
      readingPoint()?.closest("label, details, p, h2, [data-step], header, footer");
    anchor = node && form.contains(node) ? { node, top: node.getBoundingClientRect().top } : null;
  }

  function restorePosition() {
    if (anchor?.node.isConnected && (scrollY || anchor.node === document.activeElement)) {
      const rect = anchor.node.getBoundingClientRect();
      const top = anchor.node === document.activeElement ?
        Math.max(guide.offsetHeight + 12, Math.min(anchor.top, innerHeight - rect.height - 12)) : anchor.top;
      window.scrollBy(0, rect.top - top);
    }
  }

  function trackScroll() {
    if (navigating) settle();
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      rememberPosition();
      if (navigating || scrollY === interactionY) return;
      interactionY = null;
      const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const number = editing() || (bottom ? 13 : scrollY < 12 ? 1 : stepAt(readingPoint()));
      if (number && number !== current) showStep(number);
    });
  }

  function panelsFit() {
    const mode = guide.dataset.mode;
    const fits = node => node.getBoundingClientRect().bottom <= innerHeight - 12 &&
      node.scrollWidth <= node.clientWidth;
    if (mode === "wide") return Array.from(panels).every(fits);
    return mode !== "side" || fits(guide.querySelector(".guide-panels"));
  }

  function fit() {
    const focused = document.activeElement;
    const mode = getComputedStyle(guide).getPropertyValue("--layout").trim();
    guide.dataset.mode = mode;
    if (mode === "wide" && !panelsFit()) guide.dataset.mode = "side";
    if (!panelsFit()) guide.dataset.mode = "compact";
    if (guide.contains(focused) && !focused.getClientRects().length) guideFocus().focus({ preventScroll: true });
    updateBar();
    navigating = true;
    settle();
    restorePosition();
    rememberPosition();
  }

  function updateBar() {
    const viewport = window.visualViewport;
    const keyboard = (innerHeight < 300 || (viewport && viewport.scale === 1 &&
      viewport.height < innerHeight * .75)) &&
      document.activeElement.matches("input:not([type=checkbox]), textarea");
    guide.classList.toggle("minimal", guide.dataset.mode === "compact" && !!keyboard);
    document.documentElement.style.setProperty("--guide-height", (guide.offsetHeight + 10) + "px");
  }

  function close() {
    const returnFocus = guide.contains(document.activeElement) || details.contains(document.activeElement);
    rememberPosition();
    session.abort();
    clearTimeout(scrollTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    clearFlash();
    hint.remove();
    collapse();
    signing.hidden = true;
    guide.hidden = true;
    delete guide.dataset.mode;
    guide.classList.remove("minimal");
    document.documentElement.style.removeProperty("--guide-height");
    toggle.textContent = "How to use";
    toggle.setAttribute("aria-expanded", "false");
    restorePosition();
    if (returnFocus) {
      const visible = toggle.getBoundingClientRect().bottom > 0;
      focusHere(visible ? toggle : readingPoint()?.closest("section, header, footer") || form);
    }
    recentClass = anchor = interactionY = null;
  }

  function open() {
    session = new AbortController();
    const { signal } = session;
    rememberPosition();
    toggle.textContent = "Hide guide";
    toggle.setAttribute("aria-expanded", "true");
    guide.hidden = signing.hidden = false;
    showStep(1);
    fit();
    if (toggle.matches(":focus-visible")) guideFocus().focus({ preventScroll: true });
    for (const type of ["pointerdown", "pointermove", "focusin", "input", "change"]) {
      form.addEventListener(type, interact, { signal });
    }
    form.addEventListener("change", () => hint.remove(), { signal });
    form.addEventListener("focusin", updateBar, { signal });
    form.addEventListener("focusout", () => {
      // A hardware keyboard or landscape rotation can leave very little height.
      if (guide.classList.contains("minimal")) updateBar();
    }, { signal });
    byId("status").addEventListener("formsready", () => showStep(13), { signal });
    window.addEventListener("scroll", trackScroll, { signal, passive: true });
    window.addEventListener("resize", fit, { signal });
    window.visualViewport?.addEventListener("resize", updateBar, { signal });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]") && !event.defaultPrevented && !event.isComposing &&
          !event.target.matches('select, input[type="date"], input[type="time"], input[type="file"]')) close();
    }, { signal });
    // Font enlargement may change the rendered heights without a window resize.
    const bar = new ResizeObserver(() => {
      if (!panelsFit()) fit();
      else updateBar();
    });
    bar.observe(guide);
    panels.forEach(panel => bar.observe(panel));
    const edits = new MutationObserver(() => {
      if (!details.isConnected) collapse();
      if (recentClass && !recentClass.isConnected) recentClass = null;
      if (classes.querySelector(".class-item")) hint.remove();
    });
    edits.observe(classes, { childList: true });
    signal.addEventListener("abort", () => { bar.disconnect(); edits.disconnect(); });
  }

  toggle.onclick = () => guide.hidden ? open() : close();
  guide.querySelectorAll(".guide-close").forEach(button => { button.onclick = close; });
  byId("guideJump").onclick = () => navigate(current);
  picker.onchange = () => { if (picker.value) navigate(Number(picker.value)); };
  prev.onclick = () => navigate(current - 1);
  next.onclick = () => navigate(current + 1);
  more.onclick = () => disclose(current);
  byId("guideCollapse").onclick = () => {
    const control = guide.dataset.mode === "compact" ? more : rows[detailStep - 1].info;
    collapse();
    control.focus({ preventScroll: true });
  };
})();
