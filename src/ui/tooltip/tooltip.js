const TOOLTIP_ID = "ui-tooltip";
const CURSOR_OFFSET = 12;
const VIEWPORT_MARGIN = 8;

let tooltipEl = null;
let activeTarget = null;
let isInitialized = false;
let lastPointerX = 0;
let lastPointerY = 0;
let positionMode = "pointer"; // "pointer" (cursor-following) or "focus" (near element)
let attributeObserver = null;

/**
 * Computes a viewport-clamped position for the tooltip near the given coordinates.
 *
 * @param {number} cursorX
 * @param {number} cursorY
 * @param {number} tooltipWidth
 * @param {number} tooltipHeight
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @param {number} [offset=12]
 * @param {number} [margin=8]
 * @returns {{ x: number, y: number }}
 */
export function computeTooltipPosition(
  cursorX,
  cursorY,
  tooltipWidth,
  tooltipHeight,
  viewportWidth,
  viewportHeight,
  offset = CURSOR_OFFSET,
  margin = VIEWPORT_MARGIN,
) {
  const maxX = Math.max(margin, viewportWidth - tooltipWidth - margin);
  const maxY = Math.max(margin, viewportHeight - tooltipHeight - margin);

  let x = cursorX + offset;
  if (x + tooltipWidth + margin > viewportWidth) {
    x = cursorX - tooltipWidth - offset;
  }
  x = Math.min(Math.max(margin, x), maxX);

  let y = cursorY + offset + 4;
  if (y + tooltipHeight + margin > viewportHeight) {
    y = cursorY - tooltipHeight - offset;
  }
  y = Math.min(Math.max(margin, y), maxY);

  return { x, y };
}

function ensureTooltipElement() {
  // A native dialog is rendered in the browser's top layer. Keep its tooltip
  // inside that same layer instead of relying on z-index against the dialog.
  const layer = activeTarget?.closest?.("dialog[open]") ?? document.body;
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.id = TOOLTIP_ID;
    tooltipEl.className = "ui-tooltip hidden";
    tooltipEl.setAttribute("role", "tooltip");
    tooltipEl.setAttribute("aria-hidden", "true");
  }
  if (tooltipEl.parentElement !== layer) {
    layer.appendChild(tooltipEl);
  }
  return tooltipEl;
}

function positionTooltipAt(x, y) {
  const el = ensureTooltipElement();
  const rect = el.getBoundingClientRect();
  const { x: clampedX, y: clampedY } = computeTooltipPosition(
    x,
    y,
    rect.width,
    rect.height,
    window.innerWidth,
    window.innerHeight,
  );
  el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;
}

function positionTooltipNearElement(target) {
  const rect = target.getBoundingClientRect();
  positionTooltipAt(rect.left, rect.bottom);
}

/**
 * Displays the tooltip with the given text at the specified viewport coordinates.
 *
 * @param {string} text
 * @param {number} x
 * @param {number} y
 */
export function showTooltip(text, x, y) {
  if (typeof document === "undefined") return;
  const trimmed = typeof text === "string" ? text.trim() : "";
  if (!trimmed) {
    hideTooltip();
    return;
  }

  const el = ensureTooltipElement();
  el.textContent = trimmed;
  el.classList.remove("hidden");
  el.setAttribute("aria-hidden", "false");
  positionTooltipAt(x, y);
}

/**
 * Hides the tooltip and clears any active target association.
 */
export function hideTooltip() {
  if (activeTarget) {
    if (activeTarget.getAttribute("aria-describedby") === TOOLTIP_ID) {
      activeTarget.removeAttribute("aria-describedby");
    }
    activeTarget = null;
  }

  if (!tooltipEl) return;
  tooltipEl.classList.add("hidden");
  tooltipEl.setAttribute("aria-hidden", "true");
  tooltipEl.textContent = "";
  if (tooltipEl.parentElement !== document.body) {
    document.body.appendChild(tooltipEl);
  }
}

function handlePointerOver(event) {
  lastPointerX = event.clientX;
  lastPointerY = event.clientY;
  positionMode = "pointer";

  const target = event.target?.closest?.("[data-tooltip]");
  if (!target) return;

  const text = target.getAttribute("data-tooltip");
  if (!text?.trim()) return;

  activeTarget = target;
  if (!target.hasAttribute("aria-describedby")) {
    target.setAttribute("aria-describedby", TOOLTIP_ID);
  }
  showTooltip(text, event.clientX, event.clientY);
}

function handlePointerMove(event) {
  lastPointerX = event.clientX;
  lastPointerY = event.clientY;
  if (!activeTarget || !tooltipEl || tooltipEl.classList.contains("hidden")) {
    return;
  }
  positionTooltipAt(event.clientX, event.clientY);
}

function handlePointerOut(event) {
  if (!activeTarget) return;
  const related = event.relatedTarget;
  if (related && activeTarget.contains(related)) {
    return;
  }
  hideTooltip();
}

function handleFocusIn(event) {
  const target = event.target?.closest?.("[data-tooltip]");
  if (!target) return;

  const text = target.getAttribute("data-tooltip");
  if (!text?.trim()) return;

  // Only show the tooltip on focus for keyboard users (`:focus-visible`).
  // Pointer-initiated focus (click) fires focusin between pointerdown and
  // pointerup; repositioning here would shift the tooltip from its
  // cursor-based position to an element-based position. On a fast first
  // click, focusin can fire before pointerover has set activeTarget, so
  // checking visibility alone is not sufficient.
  if (!target.matches(":focus-visible")) {
    // Ensure activeTarget is set so pointermove keeps the tooltip positioned
    // correctly once pointerover fires.
    if (activeTarget !== target && target.matches(":hover")) {
      activeTarget = target;
      if (!target.hasAttribute("aria-describedby")) {
        target.setAttribute("aria-describedby", TOOLTIP_ID);
      }
    }
    return;
  }

  // If the tooltip is already visible for this target (shown via pointer
  // hover), don't reposition it.
  if (
    target === activeTarget &&
    tooltipEl &&
    !tooltipEl.classList.contains("hidden")
  ) {
    return;
  }

  activeTarget = target;
  if (!target.hasAttribute("aria-describedby")) {
    target.setAttribute("aria-describedby", TOOLTIP_ID);
  }
  const el = ensureTooltipElement();
  el.textContent = text.trim();
  el.classList.remove("hidden");
  el.setAttribute("aria-hidden", "false");
  positionMode = "focus";
  positionTooltipNearElement(target);
}

function handleFocusOut() {
  if (activeTarget) {
    hideTooltip();
  }
}

function handleKeyDown(event) {
  if (event.key === "Escape") {
    hideTooltip();
  }
}

/**
 * Keeps the tooltip in sync when a `data-tooltip` attribute changes without a
 * fresh hover/focus event (e.g. the theme toggle relabels itself while the
 * cursor rests on it). A visible tooltip updates its text and position (the
 * size may change) or hides when the attribute is removed; a tooltip added to
 * the element currently under the cursor is shown immediately.
 *
 * @param {MutationRecord[]} mutations
 */
function handleDataTooltipChange(mutations) {
  for (const mutation of mutations) {
    const target = mutation.target;
    if (typeof target.getAttribute !== "function") continue;

    const text = target.getAttribute("data-tooltip");
    const trimmed = typeof text === "string" ? text.trim() : "";

    if (
      target === activeTarget &&
      tooltipEl &&
      !tooltipEl.classList.contains("hidden")
    ) {
      if (!trimmed) {
        hideTooltip();
        return;
      }
      tooltipEl.textContent = trimmed;
      if (positionMode === "focus") {
        positionTooltipNearElement(target);
      } else {
        positionTooltipAt(lastPointerX, lastPointerY);
      }
      return;
    }

    // No tooltip is active: show one if the attribute appeared on the element
    // the cursor is resting on (pointerover already fired while it had none).
    if (!activeTarget && trimmed && target.matches?.(":hover")) {
      activeTarget = target;
      if (!target.hasAttribute("aria-describedby")) {
        target.setAttribute("aria-describedby", TOOLTIP_ID);
      }
      showTooltip(trimmed, lastPointerX, lastPointerY);
      return;
    }
  }
}

/**
 * Initializes global delegated tooltip listeners for elements with `[data-tooltip]`.
 */
export function initTooltip() {
  if (typeof document === "undefined" || isInitialized) return;
  ensureTooltipElement();

  document.addEventListener("pointerover", handlePointerOver);
  document.addEventListener("pointermove", handlePointerMove);
  document.addEventListener("pointerout", handlePointerOut);
  document.addEventListener("focusin", handleFocusIn);
  document.addEventListener("focusout", handleFocusOut);
  document.addEventListener("keydown", handleKeyDown);
  window.addEventListener("scroll", hideTooltip, true);
  window.addEventListener("blur", hideTooltip);

  if (typeof MutationObserver !== "undefined") {
    attributeObserver = new MutationObserver(handleDataTooltipChange);
    attributeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-tooltip"],
      subtree: true,
    });
  }

  isInitialized = true;
}

/**
 * Attaches a custom tooltip to an element and removes any native `title` attribute.
 *
 * @param {Element} element
 * @param {string} text
 */
export function attachTooltip(element, text) {
  if (!element) return;
  if (element.hasAttribute("title")) {
    element.removeAttribute("title");
  }
  element.setAttribute("data-tooltip", text);
}

/**
 * Removes the custom tooltip from an element.
 *
 * @param {Element} element
 */
export function detachTooltip(element) {
  if (!element) return;
  if (activeTarget === element) {
    hideTooltip();
  }
  element.removeAttribute("data-tooltip");
}
