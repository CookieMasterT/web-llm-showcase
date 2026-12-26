// Carbon Design System bootstrap for the WebLLM Showcase.
//
// Importing this module registers every Carbon web component used by the app
// (side-effect imports: each module self-registers its <cds-*> element) and
// emits the Carbon theme tokens (src/styles/carbon-theme.scss). Import it
// once, before any UI module, from src/index.js.
//
// Gotchas when working with these components:
// - Styling goes through Carbon's --cds-* CSS custom properties or ::part
//   selectors; plain CSS selectors cannot reach shadow DOM internals.
// - Only strings/numbers map to attributes; complex values are JS properties.
// - Components emit their own events (e.g. cds-select-selected,
//   cds-search-input, cds-checkbox-changed) instead of native change/input.

// Theme tokens (dark "g100" default, light "g10" via data-carbon-theme).
import "./styles/carbon-theme.scss";

// IBM Plex fonts, the typeface Carbon components are styled with.
import "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular.css";
import "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold.css";
import "@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Bold.css";
import "@ibm/plex-mono/fonts/split/woff2/IBMPlexMono-Regular.css";
import "@ibm/plex-mono/fonts/split/woff2/IBMPlexMono-Bold.css";

// Components.
import "@carbon/web-components/es/components/button/button.js";
import "@carbon/web-components/es/components/search/search.js";
import "@carbon/web-components/es/components/select/select.js";
import "@carbon/web-components/es/components/select/select-item.js";
import "@carbon/web-components/es/components/number-input/number-input.js";
import "@carbon/web-components/es/components/textarea/textarea.js";
import "@carbon/web-components/es/components/checkbox/checkbox.js";
import "@carbon/web-components/es/components/content-switcher/content-switcher.js";
import "@carbon/web-components/es/components/content-switcher/content-switcher-item.js";
import "@carbon/web-components/es/components/slider/slider.js";
import "@carbon/web-components/es/components/tag/tag.js";
import "@carbon/web-components/es/components/link/link.js";
import "@carbon/web-components/es/components/accordion/accordion.js";
import "@carbon/web-components/es/components/accordion/accordion-item.js";
