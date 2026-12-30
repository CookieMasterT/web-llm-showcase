import { VIEW_NAVS } from "../config/constants.js";
import { logger } from "../utils/logger.js";
import { showDashboard } from "./modelSetup/dashboard.js";

export function initNavigation() {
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

      // When navigating to the Models view, always land on the dashboard
      // sub-view (not the model select screen).
      if (viewTarget === "setup") {
        showDashboard();
      }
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
    if (collapsed) {
      button.setAttribute("data-tooltip", button.getAttribute("aria-label"));
    } else {
      button.removeAttribute("data-tooltip");
    }
  });
}
