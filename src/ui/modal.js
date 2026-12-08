const SVG_NS = "http://www.w3.org/2000/svg";

let dialogEl = null;
let headerEl = null;
let titleEl = null;
let bodyEl = null;
let currentOptions = null;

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

function ensureDialogElement() {
  if (dialogEl && document.body.contains(dialogEl)) {
    return dialogEl;
  }

  dialogEl = document.createElement("dialog");
  dialogEl.id = "ui-modal";
  dialogEl.className = "ui-modal";
  dialogEl.setAttribute("aria-modal", "true");

  const surface = document.createElement("div");
  surface.className = "ui-modal-surface";

  headerEl = document.createElement("header");
  headerEl.className = "ui-modal-header";

  titleEl = document.createElement("h2");
  titleEl.id = "ui-modal-title";
  titleEl.className = "ui-modal-title";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "ui-modal-close";
  closeBtn.setAttribute("aria-label", "Close dialog");
  closeBtn.appendChild(createCloseIcon());
  closeBtn.addEventListener("click", () => {
    closeModal();
  });

  bodyEl = document.createElement("div");
  bodyEl.className = "ui-modal-body";

  headerEl.append(titleEl, closeBtn);
  surface.append(headerEl, bodyEl);
  dialogEl.appendChild(surface);

  dialogEl.addEventListener("click", (event) => {
    if (
      event.target === dialogEl &&
      currentOptions?.closeOnBackdrop !== false
    ) {
      closeModal();
    }
  });

  dialogEl.addEventListener("close", () => {
    const onClose = currentOptions?.onClose;
    currentOptions = null;
    if (typeof onClose === "function") {
      onClose();
    }
  });

  document.body.appendChild(dialogEl);
  return dialogEl;
}

/**
 * Initializes the shared modal dialog container.
 */
export function initModal() {
  if (typeof document === "undefined") return;
  ensureDialogElement();
}

/**
 * Opens the modal dialog with the given title and content.
 *
 * @param {object} options
 * @param {string} [options.title] - Optional heading text for the dialog.
 * @param {string|Node} options.content - Plain text or a DOM Node to render inside the dialog.
 * @param {boolean} [options.closeOnBackdrop=true] - Whether clicking the dimmed backdrop closes the dialog.
 * @param {() => void} [options.onClose] - Callback invoked after the dialog closes.
 * @returns {{ close: () => void }}
 */
export function openModal(options = {}) {
  const dialog = ensureDialogElement();
  const { title = "", content = "", closeOnBackdrop = true, onClose } = options;

  if (dialog.open) {
    dialog.close();
  }

  currentOptions = { closeOnBackdrop, onClose };

  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  if (trimmedTitle) {
    titleEl.textContent = trimmedTitle;
    titleEl.hidden = false;
    headerEl.classList.remove("ui-modal-header--untitled");
    dialog.setAttribute("aria-labelledby", titleEl.id);
    dialog.removeAttribute("aria-label");
  } else {
    titleEl.textContent = "";
    titleEl.hidden = true;
    headerEl.classList.add("ui-modal-header--untitled");
    dialog.removeAttribute("aria-labelledby");
    dialog.setAttribute("aria-label", "Information dialog");
  }

  bodyEl.replaceChildren();
  if (typeof Node !== "undefined" && content instanceof Node) {
    bodyEl.appendChild(content);
  } else {
    const paragraph = document.createElement("p");
    paragraph.className = "ui-modal-text";
    paragraph.textContent = content == null ? "" : String(content);
    bodyEl.appendChild(paragraph);
  }

  dialog.showModal();

  return { close: closeModal };
}

/**
 * Closes the modal dialog if it is currently open.
 */
export function closeModal() {
  if (dialogEl?.open) {
    dialogEl.close();
  }
}

/**
 * Returns whether the modal dialog is currently open.
 *
 * @returns {boolean}
 */
export function isModalOpen() {
  return Boolean(dialogEl?.open);
}
