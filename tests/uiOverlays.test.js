import assert from "node:assert/strict";
import test from "node:test";
import { computeTooltipPosition } from "../src/ui/tooltip/tooltip.js";
import { normalizeNotificationOptions } from "../src/ui/notification/notification.js";
import {
  isModalOpen,
  closeModal,
  getModalStackDepth,
} from "../src/ui/modal/modal.js";

test("computeTooltipPosition places tooltip below and right of cursor when space allows", () => {
  const pos = computeTooltipPosition(100, 100, 120, 32, 1024, 768);
  assert.deepEqual(pos, { x: 112, y: 116 });
});

test("computeTooltipPosition flips left and up near right/bottom viewport edges", () => {
  const pos = computeTooltipPosition(990, 740, 120, 32, 1024, 768);
  assert.deepEqual(pos, { x: 858, y: 696 });
});

test("computeTooltipPosition clamps within margin on narrow 375px viewports", () => {
  const pos = computeTooltipPosition(5, 5, 280, 40, 375, 667);
  assert.equal(pos.x >= 8, true);
  assert.equal(pos.y >= 8, true);
  assert.equal(pos.x + 280 <= 375 - 8, true);
});

test("normalizeNotificationOptions applies defaults and preserves per-notification autoDismiss", () => {
  const defaults = normalizeNotificationOptions({ message: "Saved" });
  assert.deepEqual(defaults, {
    title: "",
    message: "Saved",
    type: "info",
    autoDismiss: true,
    duration: 5000,
  });

  const persistentError = normalizeNotificationOptions({
    title: "Error",
    message: "Failed",
    type: "error",
    autoDismiss: false,
    duration: 8000,
  });
  assert.deepEqual(persistentError, {
    title: "Error",
    message: "Failed",
    type: "error",
    autoDismiss: false,
    duration: 8000,
  });

  const invalidType = normalizeNotificationOptions({
    message: "Hello",
    type: "unknown",
    duration: -10,
  });
  assert.equal(invalidType.type, "info");
  assert.equal(invalidType.duration, 5000);
});

test("isModalOpen returns false when no modal has been opened", () => {
  assert.equal(isModalOpen(), false);
});

test("getModalStackDepth returns 0 when no modal has been opened", () => {
  assert.equal(getModalStackDepth(), 0);
});

test("closeModal does not throw when no modal is open", () => {
  assert.doesNotThrow(() => closeModal());
});
