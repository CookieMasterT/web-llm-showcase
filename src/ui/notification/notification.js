const SVG_NS = "http://www.w3.org/2000/svg";
const CONTAINER_ID = "notification-container";
const DEFAULT_DURATION_MS = 5000;
const VALID_TYPES = new Set(["info", "success", "warning", "error"]);

let containerEl = null;
let nextId = 1;
const activeNotifications = new Map();

/**
 * Normalizes notification options with safe defaults.
 *
 * @param {object} [options]
 * @returns {{ title: string, message: string, type: string, autoDismiss: boolean, duration: number }}
 */
export function normalizeNotificationOptions(options = {}) {
  const {
    title = "",
    message = "",
    type = "info",
    autoDismiss = true,
    duration = DEFAULT_DURATION_MS,
  } = options;

  const normalizedType = VALID_TYPES.has(type) ? type : "info";
  const normalizedAutoDismiss = Boolean(autoDismiss);
  const normalizedDuration =
    typeof duration === "number" && Number.isFinite(duration) && duration > 0
      ? duration
      : DEFAULT_DURATION_MS;

  return {
    title: typeof title === "string" ? title.trim() : "",
    message: message == null ? "" : String(message),
    type: normalizedType,
    autoDismiss: normalizedAutoDismiss,
    duration: normalizedDuration,
  };
}

function createSvgElement(paths) {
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

  for (const attrs of paths) {
    const el = document.createElementNS(SVG_NS, attrs.tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key !== "tag") {
        el.setAttribute(key, value);
      }
    }
    svg.appendChild(el);
  }
  return svg;
}

function createStatusIcon(type) {
  if (type === "success") {
    return createSvgElement([
      { tag: "circle", cx: "12", cy: "12", r: "10" },
      { tag: "path", d: "m9 12 2 2 4-4" },
    ]);
  }
  if (type === "warning") {
    return createSvgElement([
      {
        tag: "path",
        d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      },
      { tag: "path", d: "M12 9v4" },
      { tag: "path", d: "M12 17h.01" },
    ]);
  }
  if (type === "error") {
    return createSvgElement([
      { tag: "circle", cx: "12", cy: "12", r: "10" },
      { tag: "path", d: "m15 9-6 6" },
      { tag: "path", d: "m9 9 6 6" },
    ]);
  }
  return createSvgElement([
    { tag: "circle", cx: "12", cy: "12", r: "10" },
    { tag: "path", d: "M12 16v-4" },
    { tag: "path", d: "M12 8h.01" },
  ]);
}

function createCloseIcon() {
  return createSvgElement([
    { tag: "path", d: "M18 6 6 18" },
    { tag: "path", d: "m6 6 12 12" },
  ]);
}

function ensureContainer() {
  if (containerEl && document.body.contains(containerEl)) {
    return containerEl;
  }

  containerEl = document.getElementById(CONTAINER_ID);
  if (!containerEl) {
    containerEl = document.createElement("section");
    containerEl.id = CONTAINER_ID;
    containerEl.className = "ui-notification-container";
    containerEl.setAttribute("aria-label", "Notifications");
    document.body.appendChild(containerEl);
  }
  return containerEl;
}

/**
 * Initializes the bottom-right notification overlay container.
 */
export function initNotifications() {
  if (typeof document === "undefined") return;
  ensureContainer();
}

/**
 * Displays a notification in the bottom-right overlay container.
 *
 * @param {object} options
 * @param {string} [options.title] - Optional bold heading.
 * @param {string} options.message - Notification body text.
 * @param {"info"|"success"|"warning"|"error"} [options.type="info"] - Visual and semantic severity.
 * @param {boolean} [options.autoDismiss=true] - Whether the notification automatically disappears.
 * @param {number} [options.duration=5000] - Auto-dismiss delay in milliseconds when `autoDismiss` is true.
 * @returns {string|null} Notification ID that can be passed to `dismissNotification`.
 */
export function showNotification(options = {}) {
  if (typeof document === "undefined") return null;

  const { title, message, type, autoDismiss, duration } =
    normalizeNotificationOptions(options);

  const container = ensureContainer();
  const id = `notification-${nextId++}`;

  const item = document.createElement("article");
  item.className = `ui-notification ui-notification--${type}`;
  item.dataset.notificationId = id;
  item.setAttribute("role", type === "error" ? "alert" : "status");
  item.setAttribute("aria-live", type === "error" ? "assertive" : "polite");

  const iconWrapper = document.createElement("span");
  iconWrapper.className = "ui-notification-icon";
  iconWrapper.setAttribute("aria-hidden", "true");
  iconWrapper.appendChild(createStatusIcon(type));

  const contentWrapper = document.createElement("div");
  contentWrapper.className = "ui-notification-content";

  if (title) {
    const titleEl = document.createElement("strong");
    titleEl.className = "ui-notification-title";
    titleEl.textContent = title;
    contentWrapper.appendChild(titleEl);
  }

  const messageEl = document.createElement("p");
  messageEl.className = "ui-notification-message";
  messageEl.textContent = message;
  contentWrapper.appendChild(messageEl);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "ui-notification-close";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.appendChild(createCloseIcon());
  closeBtn.addEventListener("click", () => {
    dismissNotification(id);
  });

  item.append(iconWrapper, contentWrapper, closeBtn);
  container.appendChild(item);

  const entry = {
    element: item,
    timerId: null,
    autoDismiss,
    remainingMs: duration,
    startedAt: 0,
  };
  activeNotifications.set(id, entry);

  const startTimer = () => {
    if (!entry.autoDismiss || entry.timerId !== null) return;
    entry.startedAt = Date.now();
    entry.timerId = window.setTimeout(() => {
      dismissNotification(id);
    }, entry.remainingMs);
  };

  const pauseTimer = () => {
    if (entry.timerId === null) return;
    window.clearTimeout(entry.timerId);
    entry.timerId = null;
    const elapsed = Date.now() - entry.startedAt;
    entry.remainingMs = Math.max(0, entry.remainingMs - elapsed);
  };

  if (autoDismiss) {
    item.addEventListener("pointerenter", pauseTimer);
    item.addEventListener("pointerleave", startTimer);
    item.addEventListener("focusin", pauseTimer);
    item.addEventListener("focusout", startTimer);
    startTimer();
  }

  return id;
}

/**
 * Dismisses an active notification by ID.
 *
 * @param {string} id
 */
export function dismissNotification(id) {
  const entry = activeNotifications.get(id);
  if (!entry) return;

  if (entry.timerId !== null) {
    window.clearTimeout(entry.timerId);
  }
  entry.element.remove();
  activeNotifications.delete(id);
}

/**
 * Dismisses all currently active notifications.
 */
export function clearNotifications() {
  for (const id of [...activeNotifications.keys()]) {
    dismissNotification(id);
  }
}
