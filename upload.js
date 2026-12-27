// Shared picker and drop behavior. Each section owns its review and cleanup.
(function () {
  "use strict";
  const isFile = e => Array.from(e.dataTransfer?.types || []).includes("Files");
  for (const name of ["dragover", "drop"]) {
    document.addEventListener(name, e => { if (isFile(e)) e.preventDefault(); });
  }

  window.BTHUpload = function (input, button, status, start, guard = () => true) {
    let busy = false, depth = 0;
    function reset() {
      button.classList.remove("dragging");
      depth = 0;
    }
    function finish(message) {
      if (!busy) return;
      busy = false;
      button.disabled = false;
      button.removeAttribute("aria-busy");
      if (message) status.textContent = message;
      button.focus();
    }
    function submit(files) {
      reset();
      if (busy || !guard()) return;
      if (!files.length) { button.focus(); return; }
      busy = true;
      button.disabled = true;
      button.setAttribute("aria-busy","true");
      status.textContent = "Reading on this device…";
      start(files, finish);
    }
    button.onclick = () => { if (!busy && guard()) input.click(); };
    input.oncancel = () => button.focus();
    input.onchange = () => {
      const files = Array.from(input.files);
      input.value = "";
      submit(files);
    };
    button.ondragenter = e => {
      if (!isFile(e) || busy) return;
      e.preventDefault();
      depth++;
      button.classList.add("dragging");
    };
    button.ondragover = e => {
      if (!isFile(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = busy ? "none" : "copy";
    };
    button.ondragleave = () => { if (--depth <= 0) reset(); };
    button.ondrop = e => {
      e.preventDefault();
      submit(Array.from(e.dataTransfer.files));
    };
    document.addEventListener("drop",reset);
    document.addEventListener("dragend",reset);
    return submit;
  };
})();
