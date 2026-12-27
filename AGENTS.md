# AGENTS.md

## Project Overview

- Web app (Vite + Vanilla JS) showcasing WebLLM for running small LLMs in the browser.
- Supports 3 navigation views: setup (model installation), chat (the showcase), and insights (placeholder, will contain an explanation as to what is happening).
- Includes chat messaging, token/prompt visualizations, and model download/configuration.
- UI controls are built with Carbon Design System web components (`<cds-*>` elements from `@carbon/web-components`); custom composite UI (sidebar, model cards, chat messages, modals, notifications, tooltips) is styled with Carbon design tokens.
- Supports light / dark mode via a toggle at the bottom of the sidebar (see `src/ui/theme.js`).
- Meant for educational purposes, not as a chatbot, therefore AI inteligence itself, or usage convenience are not important, this project is meant to showcase how Generative AI works, and showcase the Inference, all self-contained in a static site, for accessibility.

## Development & Build Commands

- `npm install`: Installs dependencies.
- `npm start`: Starts the local Vite development server.
- `npm run build`: Builds the project for production.
- `npm run test`: Runs test suite.
- `npm run lint`: Runs the linter.

## Codebase Architecture & Key Directories

- `src/`: Application source code, you will do 99% of the work in here.
- `tests/`: Test files and test configurations.

### File Catalog

- `vite.config.js`: Contains Vite configuration, entry points, CSS imports, and other build/serve settings.
- `eslint.config.js`: ESLint configuration defining linting rules and target files; JavaScript files use LF line endings.
- `package.json`: Contains project metadata, dependencies, and npm script commands.
- `tests/markdownFormatter.test.js`: Regression tests for Markdown rendering, code whitespace, keyboard-focusable code blocks, HTML escaping, and remote image suppression.
- `tests/uiOverlays.test.js`: Unit tests for tooltip viewport positioning, notification option normalization, and modal state helpers.
- `tests/webgpuData.test.js`: Tests the WebGPU data snapshot for unloaded and loaded model memory estimates.
- `public/`: Contains local model-series logos and the shared external-link icon.
- `public/icons/`: Contains local Lucide interface icons and their ISC license for home navigation, search, model status, and device indicators. Icon strokes use the theme-neutral `#8d8d8d` so they stay visible in both light and dark mode; `sun.svg` / `moon.svg` are the theme-toggle icons.

- `src/index.html`: The main HTML entry point for the application, containing raw HTML, Carbon `<cds-*>` components, and import maps. The active color theme lives on `<html data-carbon-theme>` (`"g100"` dark default, `"g10"` light).
- `src/index.js`: The primary JavaScript entry point; imports `src/carbon.js` first, then initializes application modules, shared UI overlays, the theme toggle, and global error handlers.
- `src/carbon.js`: Carbon Design System bootstrap. Side-effect imports that register every `<cds-*>` component used by the app, emit the theme tokens (`src/styles/carbon-theme.scss`), and load the IBM Plex fonts. Import it once, before any UI module. Keep its gotchas comment up to date when adding components.
- `src/styles/carbon-theme.scss`: Emits the Carbon `g100` (dark) theme tokens on `:root` and the `g10` (light) tokens on `:root[data-carbon-theme='g10']`, plus the button/tag/content-switcher component tokens and typography custom properties. Compiled by Vite (sass); do not hand-edit the emitted `--cds-*` values.
- `src/style.css`: Global styles and CSS rules, fully token-based (no hardcoded colors). The design tokens in `:root` (`--gray-*`, `--accent-*`, `--success-*`, `--warning-*`, `--error-*`) map onto Carbon `--cds-*` variables so all custom UI follows the active theme; `:root[data-carbon-theme='g10']` darkens the support text/border colors (`--success-11`, `--warning-9`, `--warning-11`) for light-mode contrast. Spacing/radius/font-size tokens are theme-independent. Contains the global `.hidden { display: none !important }` utility (the `!important` beats ID-specificity component display rules) and the preserved token-diagnostics pane styles.
- `src/ui/carbon-components.css`: Carbon integration stylesheet, linked last in `index.html`. Resets legacy host-level styling that would wrap `<cds-*>` components in a second box, and lays the component hosts out in the app's layouts (including responsive topbar placement for `#settings-toggle`).
- `src/config/constants.js`: Application constants and default configuration values, contains the default model, system prompt and available navigation ids.
- `src/models/model_data.json`: Catalog metadata for the model series and models (names, short per-model descriptions, tasks, variants, model card URLs), plus the recommended models, the variant legend, and `blacklisted_models`, a list of model ids (or variant ids) that are hidden from the catalog, currently the embedding and vision models. Per-model descriptions are 1-3 short lines (75 characters per line), avoid mentioning on-device use, and spell out name keywords (e.g. IT = instruction-tuned, 4K = 4096-token context) so they are web-searchable for non-technical users.
- `src/services/chatService.js`: A service for chatView.js, handles the async loop for streaming tokens from the model, including usage-only chunks requested with `stream_options.include_usage`.
- `src/services/webllmEngine.js`: A service for modelSetup.js and chatService.js, handles initializing and reloading the WebLLM backend, unloading models, listing available models, and forwarding model-load progress reports.
- `src/state/appState.js`: Contains the application state, including the current messages, the currently selected model, the currently loaded model, model download/loading state, whether inference is stopped, paused, generating (inference), the active `completion` iterator (null when idle), the placeholder chat view selection, and live probability visibility.
- `src/state/storageData.js`: Exposes origin storage estimates, downloaded WebLLM model counts and cache size measurements through module exports and `window.storageData`.
- `src/state/webgpuData.js`: Exposes WebGPU availability, adapter capabilities, device memory information, and the loaded model's WebLLM VRAM requirement estimate through module exports and `window.webgpuData`.
- `src/ui/chatView.js`: Renders the full-height conversation, right-aligned user frames, unboxed Markdown assistant responses, the message composer, real WebLLM usage totals, model metadata, and inference error/status handling. Reset clears messages and token usage while preserving the customized system prompt.
- `src/ui/chatSettings.js`: Controls the accessible generation-settings drawer, sampling inputs (`cds-number-input`), system-prompt editing/locking (`cds-textarea`, note the lowercase `readonly` property), placeholder chat/text/token selection (`cds-content-switcher`), and optional live probability panel visibility (`cds-checkbox`).
- `src/ui/chat.css`: Contains the dedicated responsive styles for the chat workspace, reading column, toolbar, settings drawer, composer, and probability panel. Works in both light and dark mode through the design tokens.
- `src/ui/controls.js`: Binds pause, stop, reset (`cds-button`; the paused state swaps `kind` to `primary`), and the token-delay slider (`cds-slider`, listening to `cds-slider-changed`; the slider value IS the per-token delay in ms, 0 = no delay, left = faster; labels its inner thumb "Token delay" for screen readers and formats `aria-valuetext` as a delay via `formatLabel`); synchronizes button, sampling-input, send-button, and generation-status states with the streaming service.
- `src/ui/theme.js`: Light/dark mode toggle. Switches `<html data-carbon-theme>` between `"g100"` and `"g10"`, persists the choice in localStorage, and updates the sidebar toggle button (label, icon, aria-label, collapsed-tooltip).
- `src/ui/modelSetup.js`: Preserves the model setup module entry point and re-exports its initializer.
- `src/ui/modelSetup/index.js`: Orchestrates the searchable model catalog and refreshes the selected-model details.
- `src/ui/modelSetup/modelCatalog.js`: Renders all available models and handles search (`cds-search`, `cds-search-input` event), family, task, and size filters (`cds-select` with `cds-select-item` children, `cds-select-selected` event). The task filter has separate groups for chat, code, math, reasoning, vision, embeddings, and text generation.
- `src/ui/modelSetup/downloadStep.js`: Handles selected-model formats (`cds-select` populated with `cds-select-item` children), download/loading, cache checks, segmented progress, and download button state (`cds-button`). Renders the selected model's details, including the technical model IDs as a `cds-accordion`/`cds-accordion-item`, and calls `syncSelectedCard()` so the catalog highlight follows the displayed model.
- `src/ui/modelSetup/webgpuCapability.js`: Displays WebGPU availability, explains requirements in the shared modal, blocks model actions when WebGPU is unavailable, and shows a warning modal (with a warning icon and a stacked "More info" link) on each page load when WebGPU is unavailable.
- `src/ui/modelSetup/shared.js`: Provides shared model catalog state and reusable setup UI helpers used across steps. Hides the models blacklisted in `model_data.json` (matched by model id or variant id) and gives undocumented (uncatalogued) models no model card link. Model status badges are `cds-tag` elements (pointer-events: none so clicks/hover reach the card button) and model card links are `cds-link` elements. `makeModelCard` builds each card as a grid of select button& footer link (the link must stay OUT of the button: nested interactive content and it starves the title of width on narrow screens); `syncSelectedCard()` moves the `selected-model-card` highlight to the model shown in the details panel.
- `src/ui/navigation.js`: Handles the collapsible navigation sidebar, view switching, the full-height chat workspace class, and whether navigation to chat / insights is allowed. Exposes a function for blocking / allowing navigation from chat / insights; navigating to chat while a model does not exist shouldn't be allowed as usage will always fail and confuse the user. The sidebar overlays the workspace, so `.workspace`'s `margin-left` follows the sidebar state (64px collapsed / 224px expanded, via `:has(.sidebar:not(.is-collapsed))` in `src/style.css`) — content must never slide under the expanded sidebar.
- `src/ui/modal/`: Provides the reusable accessible native `<dialog>` component (`openModal`, `closeModal`, `isModalOpen`, `getModalStackDepth`, `initModal`) with a dimmed backdrop, optional title, HTML content, and an X close button. Modals stack: opening a new modal while one is open places it on top, and closing it returns to the previous modal; only the bottom-most modal dims the backdrop (stacked modals get a transparent `::backdrop` via the `ui-modal--stacked` class). `openModal` accepts an optional `variant` (e.g. `"warning"`) applied as a `ui-modal--<variant>` class.
- `src/ui/tooltip/`: Provides the instant cursor-following tooltip (`initTooltip`, `attachTooltip`, `detachTooltip`, `showTooltip`, `hideTooltip`, `computeTooltipPosition`) to supersede native HTML `title` attributes, with viewport clamping, keyboard focus support for `[data-tooltip]` elements, and reparenting into open native dialogs so tooltips remain visible in the browser's top layer. A `MutationObserver` on `data-tooltip` keeps a visible tooltip in sync when its target's tooltip text changes (e.g. the theme toggle relabeling itself) without requiring a new hover event, hides it when the attribute is removed, and shows it when a tooltip is added to the element under the cursor.
- `src/ui/notification/`: Provides the bottom-right overlay notification system (`showNotification`, `dismissNotification`, `clearNotifications`, `initNotifications`) supporting `info`, `success`, `warning`, and `error` types, per-notification customizable `autoDismiss` / `duration`, pause-on-hover/focus, and an X dismiss button.
- `src/ui/overlays.css`: Styles for the shared modal dialog, cursor-following tooltip, and bottom-right notification overlay components using the project's CSS design tokens.
- `src/ui/tokenDiagnosticsView.js`: Contains token formatting, chosen/special-token registration, probability-chart rendering, and diagnostics reset helpers. Chosen and special tokens are preserved in the hidden `#legacy-token-diagnostics` markup for future text/token views; only the optional live probability panel is visible in the current chat UI.
- `src/ui/specialTokens/`: JSON catalogs for visible formatting marks and technical/special token descriptions.
- `src/utils/probabilityMath.js`: Contains the probability math, which is used to convert the token odds given by the backend into real probabilities (accounting for temperature, and accounting for top-p to show the real probabilities of the tokens).
- `src/utils/errorHandler.js`: Captures uncaught browser errors and promise rejections, classifies known failures into user-facing guidance (including browser-specific site-data cleanup instructions for storage errors), and displays persistent error notifications via `src/ui/notification/notification.js`. Unknown errors are passed through as text when available.
- `src/utils/markdownFormatter.js`: Renders assistant responses as safe Markdown for chat display, including keyboard-focusable code blocks for horizontal scrolling.
- `src/utils/logger.js`: Contains the logic for checking whether debug is enabled and passing logged information to the console.
- `src/utils/debug.js`: Exposes a `window.query` namespace in the browser DevTools console for querying live application state. Add new queries to the `QUERIES` map inside this file. Current commands: `query.help()`, `query.appState()`, `query.completionStatus()`.

## Agent Guidelines & Conventions

- This project uses Vanilla JS, so no React, or other frontend frameworks. All UI components are built using Vanilla JS and HTML.
- Don't use TailwindCSS, you can use the existing CSS, but don't add new Tailwind classes.
- This project does not contain chat history, please do not hallucinate it containing chat history.
- When adding new files, be sure to document what they do and what they are for in this file `AGENTS.md`, try to keep the style similair to the rest of this file.

### Carbon Design System

- Standard controls are Carbon web components (`<cds-button>`, `<cds-search>`, `<cds-select>`/`<cds-select-item>`, `<cds-number-input>`, `<cds-textarea>`, `<cds-checkbox>`, `<cds-content-switcher>`, `<cds-slider>`, `<cds-tag>`, `<cds-link>`, `<cds-accordion>`/`<cds-accordion-item>`). Register a new component with a side-effect import in `src/carbon.js` (e.g. `import "@carbon/web-components/es/components/tooltip/tooltip.js"`); importing a class file alone does not register the element. Icon-only buttons are `cds-button kind="ghost"` with only a `slot="icon"` child (auto-detected as icon-only) — do NOT use `cds-icon-button`, which always renders an empty Carbon tooltip popover and sets the inner button's aria-label to "undefined".
- Never style shadow DOM internals with plain CSS selectors. Theme through the `--cds-*` custom properties (emitted by `src/styles/carbon-theme.scss`) or `::part()` selectors (e.g. `cds-button::part(button)`). Host-level background/border/padding paint a box *around* the component — reset them in `src/ui/carbon-components.css` instead.
- Carbon components emit their own events instead of native ones: `cds-search-input`, `cds-select-selected`, `cds-number-input`, `cds-checkbox-changed`, `cds-content-switcher-selected` (detail: `{ item }`), `cds-slider-changed`. Read values from the element's JS property (`el.value`, `el.checked`), not attributes.
- Complex values (event detail, `formatLabel`) are JS properties; only strings/numbers/booleans map to attributes.
- Slotted button icons (`slot="icon"`) must set `fill="none"` on their paths, or Carbon's `fill: currentColor` icon rule corrupts stroke-based icons.
- Carbon buttons are not form-associated: a `cds-button` with `type="submit"` does not submit an outer form; wire its `click` event instead.
- Light/dark mode: switch `<html data-carbon-theme>` between `"g100"` and `"g10"` (see `src/ui/theme.js`). Custom UI must use the design tokens in `src/style.css :root`, never hardcoded hex colors, so it follows the theme. Support colors (`--success-11`, `--warning-9`, `--warning-11`) have darkened light-mode values for contrast.
- Do not import `@carbon/web-components` from `src/ui/modal/modal.js`, `src/ui/tooltip/tooltip.js`, or `src/ui/notification/notification.js`: the Node test suite imports those modules directly, and Carbon requires browser globals. Style those overlays through CSS tokens only.
- Known component quirks (already handled in `src/ui/carbon-components.css`, keep them in mind when adding components): `cds-search` visually hides its label by default (restored via `::part(label-text)`; because the visible label makes the host taller than the input, the magnifier icon — which Carbon centers on the host — must be re-anchored via `::part(search-icon)`); slotted link content (icon + label) is laid out inside the shadow anchor, so icon-text gaps go on `cds-link::part(link)`, not the host; `cds-button` reserves asymmetric padding for its icon slot, so full-width icon-less buttons (`#download`) need `padding-inline` overridden to center their label; `cds-button` labels inherit `white-space: normal`, so a layout that gives a label *just barely* enough room wraps it in some browser versions (Firefox Nightly) but not others — keep `white-space: nowrap` on `cds-button` (host + `::part(button)`) so action labels never wrap; the same wrapping quirk affects the `cds-textarea` label (`#system-prompt-input`), which exposes no `::part` — keep `white-space: nowrap` on the host (it inherits into the shadow label; the inner `<textarea>` keeps its UA `white-space: pre-wrap`, so typed text still wraps); the unnumbered `--cds-field`/`--cds-field-hover` aliases resolve at `:root` and inherit as fixed values, so per-surface field theming must override the unnumbered alias directly; an outer `display` rule on a component host beats its `:host` shadow rule (broke `cds-content-switcher`'s flex row).

### Token Diagnostics

- Special tokens must be highlighted in green so they are visually distinct from ordinary tokens. In `src/style.css`, use the existing `.chosen-token-span.end-token` style for a special token in the chosen-token stream and `.special-tokens-list li.model-end-token` for its entry in the special-token list.
- In `src/ui/tokenDiagnosticsView.js`, pass `true` as the second argument to `appendChosenTokenVisual(tokenText, true)` to apply the green chosen-token style. Use `highlightModelEndToken(tokenText)` to find or add the corresponding special-token list entry and apply its green highlight. Follow this pattern for other special tokens rather than introducing a different highlight color.
  The most notable special tokens are <|im_end|> and markdown ``` start and end.
- The current chat intentionally hides `#legacy-token-diagnostics`; do not delete its chosen-token and special-token markup or the corresponding functions in `tokenDiagnosticsView.js`. They remain live during streaming so the future text/token views can reuse them. The separate `#probabilities-panel` is optional and controlled by `chatSettings.js`.

### Logging

- The project supports logging functionality, you can enable it by running `setDebug(true)` in the console, and disable it by running `setDebug(false)`. You can also just (temporarily) edit `src/config/constants.js` to change the default debug mode.
- In order to add logging to any file you need to import the logger from `src/utils/logger.js` usually via `import { logger } from "../utils/logger.js";`.
- Don't add logging to files that are not relevant to the feature you are working on. Use:
  - `logger.debug` for debugging information, such as backend calls and how the app reacts to events.
  - `logger.info` for informational messages, such as application flow.
  - `logger.warn` for warnings, things that might cause issues in the future, or you aren't sure about.
  - `logger.error` for errors, things that are clearly wrong or break the application.
- Very important: logs are never saved to a file, since this is a static site.
