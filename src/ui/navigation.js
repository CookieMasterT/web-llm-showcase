import { VIEW_NAVS } from "../config/constants.js";
import { logger } from "../utils/logger.js";

const MODEL_REQUIRED_TOOLTIP = "Please download the required model first.";

export function initNavigation() {
  allowNavigation(false);

  const sidebar = document.querySelector(".sidebar");
  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebar && sidebarToggle) {
    setSidebarCollapsed(sidebar, sidebarToggle, true);

    sidebarToggle.addEventListener("click", () => {
      setSidebarCollapsed(
        sidebar,
        sidebarToggle,
        !sidebar.classList.contains("is-collapsed"),
      );
    });
  }

  document.querySelectorAll("[data-view-target]").forEach((element) => {
    element.addEventListener("click", () => {
      const { viewTarget } = element.dataset;
      const navElement = document.getElementById(`nav-${viewTarget}`);
      if (navElement?.getAttribute("aria-disabled") === "true") return;

      logger.debug(`Navigating to view: "${viewTarget}".`);
      VIEW_NAVS.forEach((v) => {
        document.getElementById(`${v}-view`).classList.add("hidden");
        const navButton = document.getElementById(`nav-${v}`);
        navButton.classList.remove("active");
        navButton.removeAttribute("aria-current");
      });
      document.getElementById(`${viewTarget}-view`).classList.remove("hidden");
      document
        .querySelector(".workspace")
        ?.classList.toggle("chat-active", viewTarget === "chat");
      const activeNavButton = document.getElementById(`nav-${viewTarget}`);
      activeNavButton.classList.add("active");
      activeNavButton.setAttribute("aria-current", "page");
    });
  });
}

function setSidebarCollapsed(sidebar, toggle, collapsed) {
  sidebar.classList.toggle("is-collapsed", collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.setAttribute(
    "aria-label",
    `${collapsed ? "Expand" : "Collapse"} navigation`,
  );
  const brand = sidebar.querySelector("#app-brand");
  if (brand) brand.disabled = collapsed;

  sidebar.querySelectorAll(".nav-btn").forEach((button) => {
    if (button.getAttribute("aria-disabled") === "true") {
      button.setAttribute("data-tooltip", MODEL_REQUIRED_TOOLTIP);
    } else if (collapsed) {
      button.setAttribute("data-tooltip", button.getAttribute("aria-label"));
    } else {
      button.removeAttribute("data-tooltip");
    }
  });
}

export function allowNavigation(allow) {
  const blockedViews = ["chat", "insights"];
  const sidebar = document.querySelector(".sidebar");
  const collapsed = sidebar?.classList.contains("is-collapsed");
  blockedViews.forEach((view) => {
    const navElement = document.getElementById(`nav-${view}`);
    if (!navElement) return;

    navElement.setAttribute("aria-disabled", String(!allow));
    if (!allow) {
      navElement.setAttribute("data-tooltip", MODEL_REQUIRED_TOOLTIP);
    } else if (collapsed) {
      navElement.setAttribute(
        "data-tooltip",
        navElement.getAttribute("aria-label"),
      );
    } else {
      navElement.removeAttribute("data-tooltip");
    }
  });
}
