# Float Suite — 5.x architecture and migration plan

Status: proposed and partially implemented in 5.4.1.
This document records the audit, the target seams and what remains for the
post-5.x adaptive UX.

## 1. Audit of the 4.x line that became 5.x

The four apps started as single-file pages. Growth was incremental, so the
5.x working tree still shows the 4.x shape:

- **One giant HTML file per app.** Logic, markup and CSS live together
  (`paint.html` 2.7k lines, `inkling.html` 2.2k, `thesis.html` 1.9k,
  `notes.html` 1.5k). A change to a panel touches the same file as the
  document engine.
- **Domain and UI are mixed.** App objects own canvas/document state and
  also build menus, panels and toasts. There is no boundary to test or to
  re-skin independently.
- **Duplicated presentation code.** Each app repeats the menu spec, the
  shortcut list, the export modal and toast calls. The HUD rebuild also
  re-registers shortcuts (`Float.clearShortcuts()` then re-add), which made
  suite-wide shortcuts easy to lose.
- **Two command paths.** A shortcut runs a function directly, while the
  same feature has a separate `registerCommand` entry. Labels, keys and
  behaviour can drift apart.
- **Tokens and components share one file.** `float.css` held both the token
  set and the component styles, so theme/density work mixed with component
  work.
- **Version drift.** `package.json` said 5.3.3, the portal said 5.4.1, the
  Thesis badge said 5.3.3.
- **Navigation between apps** needed a page reload through a plain link.
  There was no shared app registry.
- **No workspace preference entry.** Theme, language and density were only
  reachable from ad-hoc buttons.
- **Accessibility gaps.** Modals moved focus in but never trapped or
  restored it; there was no skip link; menu buttons had no `aria-expanded`.
- **Performance.** The main cost is per-app startup and repeated full HUD
  rebuilds on language change. Rendering in the canvas apps uses
  `willReadFrequently` where needed, but layer thumbnails and full-list
  renders are still done eagerly. No bundler is present, so there is no
  build-time cost; the price is repeated code and large files.

## 2. Target 5.x structure

```
shared/
  tokens.css            design tokens only (colour, spacing, type, z-index, density)
  float.css             components + HUD + dialogs, consumes tokens
  float.js              presentation runtime: HUD, theme, shortcuts, modals
  core/
    core.js             action bus + command registry + safe storage (no DOM)
    prefs.js            workspace preferences (density, layout) + dialog
    layout.js           declarative layout presets
    suite.js            app registry, suite version, cross-app navigation
  i18n.js               strings
  exporters.js          export helpers
```

Rules:

1. `core.js` has no DOM and no i18n. It is the domain-agnostic seam.
2. Apps register **commands**. Shortcuts, menus, the palette and future
   panels execute commands. A key is never the only way to reach a feature.
3. Presentation settings change **tokens and attributes**, never app code.
4. `shared/tokens.css` is the only place that defines a colour, spacing or
   z-index value.

## 3. Phases

### Phase 1 — Foundation and tokens (done in 5.4.1)

- Extracted `shared/tokens.css`; `float.css` no longer defines tokens.
- Added spacing, control-size and z-index scales.
- Added `data-density` variants (`comfortable`, `compact`).
- Added one suite version source (`FloatSuite.version`) and version stamps.
- Fixed `package.json` version to 5.4.1.

### Phase 2 — State/command decoupling (done in 5.4.1)

- `FloatCore.bus`: `on/off/once/emit` with error isolation.
- `FloatCore.commands`: register, find, list, clear, execute, error events.
- `Float` delegates its old registry API, so every existing app keeps
  working without edits.
- `Float.executeCommand` and `Float.addCommandShortcut` added.
- Global commands: app search, shortcuts, theme, preferences, app switch.
- Shortcuts marked `persistent` survive app HUD rebuilds.
- App switcher in the HUD; suite apps come from one registry.
- Portal no longer registers duplicate app and theme commands.

### Phase 3 — UX, preferences and performance (done in 5.4.1)

- Workspace preferences dialog: theme, density, layout preset, reset.
  Entry points: HUD gear button, `Ctrl+,`, portal footer link.
- Skip link on every page and focusable main region.
- Modal focus trap and focus restore.
- `aria-expanded` on HUD menus; app switcher marks the current app.
- Density affects only tokens and a small set of component paddings.
- Removed duplicate command registrations in the portal.

### Phase 4 — Adaptive workspace profiles (done in 5.4.1)

- `shared/core/profiles.js` adds per-app profiles. A profile changes
  density, design tokens, visible panels and command keys. It never touches
  app logic or documents.
- HUD button, `Ctrl+Shift+P`, the command palette and `app.profiles` all
  open the profile dialog. The choice is saved per app.
- Built-in profiles:
  - Paint: **Photoshop / Photopea**, **Paint.NET**.
  - Inkling: **Illustrator**, **Inkscape**.
  - Thesis: **Word**, **Google Docs**, **LibreOffice Writer**.
  - Notebase: **Notion**, **Obsidian**.
  - **Float (default)** is always available.
- Panel toggles (tools, inspector, bottom bar, sidebar, formatting bar) are
  saved with the profile. They use `html[data-panel-*]` and CSS only.
- Profile shortcuts use `Float.addCommandShortcut`, so they run the same
  commands as menus and the palette. The shortcuts overlay shows them in
  the new **Workspace** group.
- Each profile sets `--c-primary` to the accent of the app it copies, so a
  switch is visible at once, not only in the shape of the buttons.
  `tokensDark` gives a second accent for the dark theme; a MutationObserver
  on `data-theme` swaps it without a reload, so primary buttons stay
  readable in both themes.
- The same tokens set panel widths (`--sidebar-w`, `--right-w`, `--toolbar-w`,
  `--notes-sidebar`) and `panels` hides the ones the copied app does not have
  (Docs and Writer have no left pane, Paint.NET has no bottom bar).
- `defaults` holds the starts that save a click: `export` picks the export
  format in Thesis (DOCX for Word and Docs, ODT for Writer) and
  `notesView` picks the first Notebase view (edit for Notion, split for
  Obsidian). Apps read it from the `float:profile` event.
- The profile dialog lists the keys, the defaults and the hidden panels of
  the chosen profile, so the user sees the trade before working.

## 4. How to extend

### Add a command

```js
Float.registerCommand({
  id: 'layer.duplicate',
  i18n: 'common.duplicate_layer',
  group: 'layer',
  run: () => App.duplicateLayer()
});
```

Add a menu item `{i18n:'common.duplicate_layer', cmd:'layer.duplicate'}` and,
if needed, `Float.addCommandShortcut('layer.duplicate', {mod:['Ctrl'], key:'J'})`.

### Add a workspace profile

```js
FloatProfiles.define({
  id: 'studio-dark',
  app: 'paint',
  i18n: 'profile.studio_dark',
  density: 'compact',
  tokens: {'--ui-gap':'4px', '--radius':'2px'},
  panels: {bottom:false},
  shortcuts: {'layer.add': {mod:['Ctrl','Shift'], key:'N'}}
});
```

It appears in the dialog and the palette for that app. No app edit needed.

### Add a layout preset

```js
FloatLayout.define({
  id: 'studio-dark',
  label: 'Studio Dark',
  density: 'compact',
  tokens: {'--ui-gap':'4px'},
  shortcuts: {'view.zoomReset': {mod:['Ctrl'], key:'0'}}
});
```

Layout presets are suite-wide. Workspace profiles are per app and are the
right place for UX families such as Photoshop-like or Notion-like.

### Add an app

Add one entry to `shared/core/suite.js`. The HUD switcher, the app card and
the command palette pick it up. Add its panels to `PANEL_DEFS` in
`profiles.js` if it has hideable regions.

## 5. Pending work and known limits

- **Region reordering.** Profiles can hide panels, change density and
  tokens. Moving a panel to another edge (for example an inspector on the
  left) needs per-app region declarations and is not done yet.
- **App-level shortcut migration.** Shortcuts that call app methods
  directly still work, but only commands bound with `addCommandShortcut`
  can be remapped by a profile. Moving the rest is mechanical and is the
  next step.
- **No domain layer split yet.** `App` objects in each HTML file still hold
  state and UI together. Extracting `apps/<id>/state.js` and `view.js` is
  the largest remaining task; it needs per-app tests first.
- **HUD rebuild on language change** recreates DOM. It works, but a diffing
  update would be cheaper on low-end machines.
- **Layer thumbnails** render eagerly. Deferring them with
  `IntersectionObserver` is the next measured performance win.
- **Translations.** New profile strings exist in `en`, `pt-BR` and `pt-PT`;
  other languages fall back to English.
- **No automated tests.** Checks are syntax checks plus a browser smoke
  test driven through the DevTools protocol.
