const SVG_NS = "http://www.w3.org/2000/svg";

const modalStack = [];
let titleIdCounter = 0;

function createCloseIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const line1 = document.createElementNS(SVG_NS, "path");
  line1.setAttribute("d", "M18 6 6 18");
  const line2 = document.createElementNS(SVG_NS, "path");
  line2.setAttribute("d", "m6 6 12 12");

  svg.append(line1, line2);
  return svg;
}

function createDialogElement() {
  const dialogEl = document.createElement("dialog");
  dialogEl.className = "ui-modal";

  const surface = document.createElement("div");
  surface.className = "ui-modal-surface";

  const headerEl = document.createElement("header");
  headerEl.className = "ui-modal-header";

  const titleEl = document.createElement("h2");
  titleEl.id = `ui-modal-title-${++titleIdCounter}`;
  titleEl.className = "ui-modal-title";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "ui-modal-close";
  closeBtn.setAttribute("aria-label", "Close dialog");
  closeBtn.appendChild(createCloseIcon());

  const bodyEl = document.createElement("div");
  bodyEl.className = "ui-modal-body";

  headerEl.append(titleEl, closeBtn);
  surface.append(headerEl, bodyEl);
  dialogEl.appendChild(surface);

  return { dialogEl, headerEl, titleEl, bodyEl, closeBtn };
}

/**
 * Initializes the modal system.
 * Dialogs are created on demand; this is a no-op retained for API compatibility.
 */
export function initModal() {
  if (typeof document === "undefined") return;
}

/**
 * Marks every modal except the bottom-most one as stacked, so only the
 * first modal dims the backdrop instead of each stacked modal darkening
 * the background further.
 */
function updateStackedStates() {
  modalStack.forEach((entry, index) => {
    entry.dialogEl.classList.toggle("ui-modal--stacked", index > 0);
  });
}

/**
 * Opens a modal dialog with the given title and HTML markup.
 * Modals stack: opening a new modal while one is already open places it
 * on top, and closing it returns to the previous modal. Only the
 * bottom-most modal dims the backdrop.
 *
 * @param {object} options
 * @param {string} [options.title] - Optional heading text for the dialog.
 * @param {string} [options.html=""] - HTML markup to render inside the dialog.
 * @param {boolean} [options.closeOnBackdrop=true] - Whether clicking the dimmed backdrop closes the dialog.
 * @param {() => void} [options.onClose] - Callback invoked after the dialog closes.
 * @param {string} [options.variant] - Optional style variant, applied as a `ui-modal--<variant>` class (e.g. "warning").
 * @returns {{ close: () => void }}
 */
export function openModal(options = {}) {
  const {
    title = "",
    html = "",
    closeOnBackdrop = true,
    onClose,
    variant,
  } = options;

  const { dialogEl, headerEl, titleEl, bodyEl, closeBtn } =
    createDialogElement();

  if (variant) {
    dialogEl.classList.add(`ui-modal--${variant}`);
  }

  const entry = {
    dialogEl,
    options: { closeOnBackdrop, onClose },
  };

  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (trimmedTitle) {
    titleEl.textContent = trimmedTitle;
    titleEl.hidden = false;
    headerEl.classList.remove("ui-modal-header--untitled");
    dialogEl.setAttribute("aria-labelledby", titleEl.id);
    dialogEl.removeAttribute("aria-label");
  } else {
    titleEl.textContent = "";
    titleEl.hidden = true;
    headerEl.classList.add("ui-modal-header--untitled");
    dialogEl.removeAttribute("aria-labelledby");
    dialogEl.setAttribute("aria-label", "Information dialog");
  }

  bodyEl.innerHTML = html;

  // Use native closedby for light-dismiss where supported; fall back to
  // pointer-position detection for browsers without closedby support.
  if (closeOnBackdrop !== false) {
    dialogEl.setAttribute("closedby", "any");
  }

  closeBtn.addEventListener("click", () => {
    entry.dialogEl.close();
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (event, dialog) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    dialogEl.addEventListener("pointerdown", (event) => {
      pressedOutside = isOutside(event, dialogEl);
    });
    dialogEl.addEventListener("pointerup", (event) => {
      if (
        pressedOutside &&
        isOutside(event, dialogEl) &&
        entry.options?.closeOnBackdrop !== false
      ) {
        entry.dialogEl.close();
      }
    });
  }

  dialogEl.addEventListener("close", () => {
    const index = modalStack.indexOf(entry);
    if (index !== -1) {
      modalStack.splice(index, 1);
    }
    updateStackedStates();
    const onCloseCallback = entry.options?.onClose;
    entry.options = null;
    if (typeof onCloseCallback === "function") {
      onCloseCallback();
    }
    dialogEl.remove();
  });

  document.body.appendChild(dialogEl);
  modalStack.push(entry);
  updateStackedStates();
  dialogEl.showModal();

  return {
    close: () => {
      if (entry.dialogEl.open) {
        entry.dialogEl.close();
      }
    },
  };
}

/**
 * Closes the top-most modal dialog if any is open.
 */
export function closeModal() {
  const topEntry = modalStack[modalStack.length - 1];
  if (topEntry?.dialogEl?.open) {
    topEntry.dialogEl.close();
  }
}

/**
 * Returns whether any modal dialog is currently open.
 *
 * @returns {boolean}
 */
export function isModalOpen() {
  return modalStack.length > 0;
}

/**
 * Returns the number of modals currently in the stack.
 *
 * @returns {number}
 */
export function getModalStackDepth() {
  return modalStack.length;
}
