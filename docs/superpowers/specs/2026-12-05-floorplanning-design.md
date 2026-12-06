# Floorplanning: v1 design

- **Date:** 2026-12-05
- **Status:** Approved in brainstorming, pending implementation plan
- **Scope:** Milestones M1–M3 (version 1). Later work is listed at the end.

## 1. Summary

Floorplanning is a browser-based floor planning tool for people who are not
architects. A user uploads a scanned blueprint, sets its scale, traces the
existing walls, doors, and windows over it, and then lays out one or more
proposed plans on top: rooms, apartments, and furniture. Room and apartment
areas are calculated automatically. Plans can be compared side by side and
exported as an image or PDF.

The app is a static single-page application. There is no backend and no
account. Plans stay in the user's browser and in files the user saves.

## 2. Goals and non-goals

### Goals

- **Low effort.** Someone used to sketching boxes in presentation software can
  produce a to-scale plan without training.
- **Scan first.** The workflow starts from an uploaded blueprint (image or
  PDF), calibrated against a known dimension.
- **Compare plans.** One shared record of the building as it stands today,
  with any number of proposed variants built on top of it.
- **Private by construction.** No account, no server-side storage, and no
  runtime network requests to anything other than the app's own origin.
- **Finnish and English** user interface from the start.

### Non-goals for v1

- 3D views (the data model stores heights so a 3D view can be added later).
- Automatic wall detection from scans.
- CAD import or export (DXF/DWG). DXF export is an open question; see §15.
- Touch and tablet editing. Desktop browsers with mouse or trackpad are the
  target; tablets may view plans.
- Real-time collaboration, accounts, or cloud storage.
- Multi-storey buildings. A project holds a single floor.

## 3. Context

The first user is a commissioning client planning changes to an existing
building. They currently sketch layouts as shapes drawn over a scanned
blueprint in presentation software. The tool is built for this client first
and is meant to grow into a general tool later.

The repository is public under the MIT license. No client data, personal
information, or details of real buildings may ever be committed (see §13).

## 4. Key decisions

| Topic | Decision |
|---|---|
| Rendering | SVG, drawn from a millimetre-based model (React components) |
| Stack | TypeScript, React, Vite, npm, current Node LTS |
| Hosting | Vercel, static build; preview deployments per pull request |
| Views | 2D only in v1; walls and openings store heights for a future 3D view |
| Layouts | Shared base (existing building) plus named variants |
| Wall input | Manual tracing with strong snapping; auto-detection deferred |
| Uploads | PNG, JPEG, and PDF (one page, rendered in the browser) |
| Furniture | Built-in library of about 25 real-size items plus a generic box |
| Output | PNG and PDF exports, plus an editable `.floorplan` project file |
| Language | Finnish and English via i18next |
| Devices | Desktop browsers: latest two versions of Chrome, Edge, Firefox, Safari |

## 5. Architecture

### Modules

| Module | Responsibility | Depends on |
|---|---|---|
| `geometry/` | Vector math, snapping, polygon area, wall-joint shapes, hit tests, room-fill detection | none |
| `model/` | Plan types and pure edit operations, for example `addWall(project, …) → project`; variant resolution; schema and migrations | `geometry/` |
| `store/` | Open project, editor state (tool, selection, viewport, active tab), undo/redo history | `model/` |
| `tools/` | One state machine per tool, turning pointer and keyboard input into model operations | `model/`, `geometry/` |
| `render/` | React components drawing the resolved plan as SVG layers | `model/` |
| `io/` | Uploads, autosave, project files, PNG/PDF export | `model/` |
| `catalog/` | Furniture definitions: default sizes and top-down SVG symbols | none |
| `i18n/` | Finnish and English strings, number formatting | none |
| `ui/` | Toolbar, tab bar, properties panel, apartment summary, dialogs, hint bar | all of the above |

`geometry/` and `model/` contain no React or browser APIs. They hold the hard
logic and are tested directly.

### Data flow

Input event → active tool → model operation → store (records history) →
React re-renders the SVG from the resolved model. Rendering never mutates the
model.

### Main dependencies

`react`, `zustand` (state and history), `pdfjs-dist` (PDF pages, loaded only
when a PDF is opened), `fflate` (project file zip), `idb` (IndexedDB),
`jspdf` with `svg2pdf.js` (PDF export), `zod` (file validation), `i18next`
with `react-i18next`, `nanoid` (IDs), and a polygon boolean library such as
`polygon-clipping` (room-fill detection). Model updates are plain immutable
object updates, so no Immer. Each milestone's implementation plan confirms the
choices it needs.

## 6. Data model

### Types

```ts
type Mm = number;                 // integer millimetres
type Point = { x: Mm; y: Mm };    // x to the right, y downward (SVG convention)

interface Project {
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: string;              // ISO 8601
  updatedAt: string;
  northAngle: number;             // degrees clockwise from "up" on screen
  defaultWallHeight: Mm;          // used for new walls
  backdrop?: Backdrop;
  base: Structure;                // the building as it stands today
  variants: Variant[];            // at least one; the first is created as "Current"
}

interface Backdrop {
  imageId: string;                // blob stored beside the project
  widthPx: number;
  heightPx: number;
  source: { kind: 'image' } | { kind: 'pdf'; page: number };
  mmPerPx: number;                // from calibration
  rotationDeg: number;            // from straightening
  offset: Point;                  // image origin in model space
  opacity: number;                // 0–1
  visible: boolean;
  calibrated: boolean;            // false until the user sets the scale
}

interface Structure {
  walls: Wall[];
  openings: Opening[];
}

interface Wall {
  id: string;
  a: Point;
  b: Point;
  thickness: Mm;
  height: Mm;
  kind: 'exterior' | 'loadBearing' | 'partition';
}

interface Opening {
  id: string;
  wallId: string;
  kind: 'door' | 'window' | 'passage';
  offset: Mm;                     // from wall point a to the opening's near edge
  width: Mm;
  height: Mm;
  sill: Mm;                       // 0 for doors and passages
  hinge: 'a' | 'b';               // doors only
  swing: 'left' | 'right';        // side the door opens toward, looking from a to b
}

interface Variant {
  id: string;
  name: string;
  demolishedBaseWallIds: string[];
  demolishedBaseOpeningIds: string[];
  walls: Wall[];                  // new construction
  openings: Opening[];            // may reference base walls or variant walls
  units: Unit[];
  rooms: Room[];
  furniture: FurnitureItem[];
}

interface Unit {                  // an apartment
  id: string;
  name: string;
  color: string;                  // from a fixed accessible palette
  entranceOpeningId?: string;
}

interface Room {
  id: string;
  name: string;
  polygon: Point[];               // inner outline, at least 3 points, not self-crossing
  unitId?: string;
}

interface FurnitureItem {
  id: string;
  catalogId: string;
  position: Point;                // centre
  rotationDeg: number;
  width: Mm;
  depth: Mm;
  label?: string;
}
```

### Defaults

| Item | Default |
|---|---|
| Exterior wall thickness | 300 mm |
| Load-bearing wall thickness | 200 mm |
| Partition thickness | 100 mm |
| Wall height | 2600 mm (initial value of `defaultWallHeight`) |
| Door | 900 × 2100 mm (presets 800, 900, 1000 mm) |
| Window | 1200 × 1200 mm, sill 900 mm |

### Variant resolution

The plan shown for a variant is resolved as follows:

- **Walls:** base walls, minus `demolishedBaseWallIds`, plus the variant's
  walls.
- **Openings:** base openings whose wall survives and whose ID is not in
  `demolishedBaseOpeningIds`, plus the variant's openings whose wall exists in
  the resolved set.
- Demolished base walls and openings are still drawn, as dashed red outlines.
  New variant walls are drawn in an accent color. This follows the usual
  notation of renovation drawings.

Editing the base updates every variant. Deleting a base wall prunes its ID from
every variant's demolition list and removes openings that referenced it.

Demolishing a wall of kind `loadBearing` is allowed, but shows a warning.

### Areas

- Room area is the polygon area (shoelace formula) in mm², shown in m² with
  one decimal.
- Apartment area is the sum of its rooms' areas.
- The variant summary also shows the total of rooms that belong to no
  apartment.
- Areas are always computed, never stored.

### Versioning

`schemaVersion` starts at 1. Each version bump adds a migration function from
the previous version. Files with a newer `schemaVersion` than the app supports
are refused with a message to update the app.

## 7. Editor and workflow

### Layout

```
┌──────────────────────────────────────────────────────────────┐
│ Project ▾  [Structure][Current][Plan A][+]  ⟲ ⟳  Compare Export│
├──────┬────────────────────────────────────────┬──────────────┤
│Tools │                                        │ Properties   │
│      │     scan backdrop + SVG plan           │ ──────────── │
│      │                                        │ Apartments   │
│      │                                        │ ■ A  84,5 m² │
├──────┴────────────────────────────────────────┴──────────────┤
│ Hint: Click to start a wall. Type a length + Enter.   1:100 ▾│
└──────────────────────────────────────────────────────────────┘
```

The tab bar has a fixed **Structure** tab for editing the base, followed by one
tab per variant. In the Structure tab, wall and opening tools edit the base. In
a variant tab, they add new construction to that variant, and the demolish,
room, apartment, and furniture tools become available.

A **Rotate 90°** button in the top bar turns the whole drawing (scan, walls,
and rooms in every plan) 90° clockwise as one undoable step.

### Guided workflow

A new project walks the user through these steps. Afterwards, each step is a
tool they can return to.

1. **Upload.** Drag in an image or PDF, or pick one. For a PDF, choose the page.
2. **Calibrate.** Click both ends of a known dimension and type its length in
   millimetres. Optionally straighten: click two points that should be level.
3. **Trace the structure.**
   - *Wall tool:* click to place points of a wall chain. Double-click or Esc
     ends the chain. The wall kind, and with it the default thickness, is
     chosen in the toolbar.
   - *Wall properties:* the properties panel edits a selected wall's kind,
     thickness, and height. With several walls selected, a change applies to
     all of them. Openings likewise have editable width, height, and sill.
   - *Wall height:* new walls get the project's default height, set in project
     settings. **Apply to all walls** sets every wall in the project (base and
     all variants) to that height in one undoable step.
   - *Rectangle tool:* drag to create four walls at once.
   - *Moving inner walls:* drag an inner wall sideways with the Select tool;
     attached walls stretch and rooms follow (see
     `2026-12-06-drag-inner-walls-design.md`).
   - *Door and window tools:* click a wall to place an opening, drag to slide
     it along the wall.
4. **Create variants.** The first variant, "Current", is created with the
   project. "+" creates a new variant, either blank or as a copy of an existing
   one. The demolish tool marks base walls and openings for removal.
5. **Rooms.** Click inside an enclosed space and the room fills to the inner
   wall faces. Alternatively, click corners to draw the outline. Names come
   from a preset list (bedroom, living room, kitchen, bathroom, WC, sauna,
   hallway, walk-in closet, storage, utility room) or are typed freely.
6. **Apartments.** Create an apartment with a name and color, then click rooms
   to assign them. Pick a door as the apartment's entrance.
7. **Furniture.** Drag items from the library panel onto the plan. A selected
   item has a rotation handle and side handles for resizing.
8. **Export or compare.**

### Furniture library

About 25 items, each with a default real-world size and a top-down symbol:

- **Bedroom:** single bed, double bed, wardrobe, bedside table
- **Living:** sofa, armchair, coffee table, TV unit, bookshelf
- **Dining and work:** dining table, chair, desk
- **Kitchen:** base cabinet, sink unit, stove, refrigerator, dishwasher,
  kitchen island
- **Bathroom and sauna:** toilet, washbasin, shower, bathtub, washing machine,
  sauna stove, sauna bench
- **Generic:** labeled box

The implementation plan for M3 fixes the default sizes.

### Snapping and input

- Angle snapping to multiples of 45°.
- Snapping to wall end points, wall lines, and extensions of wall lines,
  within 8 screen pixels.
- Furniture snaps its back edge flush against the nearest wall face.
- Holding Alt turns snapping off.
- While drawing a wall, typing a number and pressing Enter fixes the current
  segment's length in millimetres.
- Lengths are shown in millimetres, areas in m² with one decimal, formatted
  for the current language (84,5 in Finnish, 84.5 in English).

### Room-fill detection

1. Build the footprint of every resolved wall, including joints.
   **Openings do not cut the footprint**, so rooms do not leak through
   doorways.
2. Union the footprints and subtract the union from a bounding box around the
   plan.
3. The room is the resulting region that contains the click point.
4. If that region touches the bounding box, the space is not enclosed. The
   hint bar says so and suggests drawing corners instead.

A room's polygon is stored when it is created. It does not follow later wall
edits. The user can drag its corners, or use **Refit to walls**, which reruns
detection from a point inside the room.

### Hint bar

The bottom bar always describes what the active tool expects next, for example
"Click the second end of the known dimension".

### Shortcuts

| Keys | Action |
|---|---|
| Ctrl+Z / Ctrl+Y (Cmd on macOS) | Undo / redo |
| Shift+click | Add to or remove from the selection |
| Drag on empty canvas (select tool) | Box-select |
| Delete, Backspace | Delete selection |
| Esc | Cancel the current action, or end a wall chain |
| R | Rotate the selected furniture by 90° |
| H | Hand tool: a left-drag moves the view |
| Space + drag, middle-drag | Pan |
| Wheel | Zoom around the cursor |

### Undo and redo

The history holds project snapshots (immutable updates share unchanged parts), up to
200 steps. Editor state such as selection and zoom is not part of the history.
History lasts for the session only.

## 8. Saving and project files

### Autosave

- The project is written to IndexedDB about 1 second after the last change.
- The backdrop image is stored as a separate blob.
- On first save, the app calls `navigator.storage.persist()` to reduce the
  risk of eviction.
- The start screen lists projects saved in this browser.
- The UI states: *"Saved in this browser only. Save a project file to keep a
  copy or share it."*

### `.floorplan` project file

- A zip archive (fflate) containing `project.json` and `backdrop.png` or
  `backdrop.jpg`.
- **Save:** in Chrome and Edge, the File System Access API writes back to the
  same file. Other browsers download a new copy.
- **Open:** via file picker, or by dropping the file onto the window.
- `.floorplan` files are git-ignored everywhere except `tests/fixtures/`.

### Uploads

- Images are kept as uploaded unless the long edge exceeds 6000 px. In that
  case they are scaled down to 6000 px and the user is told.
- A PDF page is rendered with pdf.js at a resolution giving a long edge of
  6000 px. **Only the rendered page is kept, never the PDF itself.** Other
  pages of a document, which may contain unrelated private information, never
  enter the project or a shared file.

## 9. Export

- **PNG:** the active variant at 1×, 2×, or 4× resolution.
- **PDF:** vector output on A4 or A3, portrait or landscape. Scale 1:50,
  1:100, or fit to page. Each PDF contains:
  - a title block with project name, variant name, and date;
  - the apartment legend: color, name, and m² for each apartment, plus the
    total;
  - a scale bar and a north arrow (from `northAngle`).
- The scan backdrop is off by default and can be turned on.
- **Compare** shows two variants side by side, in the app and in exports, each
  with its own apartment legend.
- PDFs embed the app's bundled font so that characters such as ä, ö, å, and ²
  render correctly.

## 10. Privacy and security

- The app makes no network requests at runtime beyond loading its own files:
  no analytics, no external fonts, and the pdf.js worker is bundled. Vercel
  Analytics and Speed Insights stay disabled.
- `vercel.json` sets a strict Content Security Policy so the browser blocks any
  attempt to reach another origin. Starting point:

  ```
  default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self';
  img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:;
  worker-src 'self' blob:; object-src 'none'; base-uri 'none';
  form-action 'none'; frame-ancestors 'none'
  ```

  `'wasm-unsafe-eval'` allows WebAssembly only, not JavaScript `eval`. pdf.js
  needs it for the JPEG 2000 and JBIG2 decoders common in scanned PDFs. Its
  WebAssembly files, character maps, and standard fonts are served from the
  app's own origin.

  The implementation verifies this policy against the production build and
  adjusts it only where the build demonstrably requires it.
- Also sent: `Referrer-Policy: no-referrer` and a `Permissions-Policy` that
  disables camera, microphone, and geolocation.

## 11. Error handling

| Situation | Behavior |
|---|---|
| Unsupported, corrupted, or password-protected upload | Clear message in the UI language; nothing changes |
| Opening a project file | Fully validated with zod before it replaces the open project; never half-loaded |
| Older project file | Migrated on open |
| Newer project file | Refused, with a message to update the app |
| Autosave fails (quota, private browsing) | Persistent banner says work is not being saved, with a button to save a project file |
| Invalid geometry (zero-length wall, room under 3 points, self-crossing outline) | Rejected while drawing, explained in the hint bar |
| Unexpected crash | Error screen with **Download project file**, built from the last autosave |

## 12. Internationalization

- i18next with Finnish and English resource files.
- The default language follows the browser (Finnish if the browser prefers
  Finnish, otherwise English). It can be switched in the UI.
- Numbers and dates use `Intl` formatting for the current language.
- Preset room names insert the localized text. Stored names are plain text
  and do not change when the language changes.
- A test fails if the Finnish and English key sets differ.

## 13. Testing and repository safeguards

### Testing

- **Unit tests (Vitest), written test-first** for `geometry/` and `model/`:
  snapping, wall joints, polygon area, room-fill detection, variant resolution,
  migrations, schema validation, and project file round trips.
- **Property-based tests (fast-check):** room area is unchanged by rotating or
  translating the plan; saving and loading returns an identical project.
- **Component tests (Testing Library)** for UI with logic, such as the
  apartment summary.
- **End-to-end tests (Playwright; Chromium, Firefox, WebKit)** for the core
  flow on a synthetic plan: upload, calibrate, draw walls, fill a room, assign
  it to an apartment, check the area shown, save and reopen, export a PDF.
- **Privacy test:** an end-to-end test fails if the app sends any request to
  another origin during a full session.
- **Performance target:** panning and zooming stay smooth with 500 walls and
  300 furniture items.

### Safeguards for the public repository

- Test fixtures and demo plans are synthetic and generated by script. Real
  floor plans are never committed.
- A CI check fails if any tracked `.pdf`, `.doc`, `.docx`, `.dwg`, `.dxf`,
  `.floorplan`, or raster image file lies outside `tests/fixtures/` or
  `public/`.
- Documentation describes use cases generically.

### CI and deployment

- GitHub Actions run typecheck, lint (oxlint, as shipped with the current Vite
  template), format check (Prettier), unit
  and component tests, end-to-end tests, the file check, and the production
  build.
- Vercel builds a preview for every pull request and deploys production from
  `main`.

## 14. Milestones

Each milestone ends with a deployable app.

| | Milestone | Contents | The client can |
|---|---|---|---|
| M1 | Trace | Project setup, CI, Vercel, CSP, i18n, upload, calibrate and straighten, Structure tab with wall, rectangle, door, and window tools, snapping, selection and properties panel (including wall height), undo/redo, autosave, `.floorplan` files | Trace their building as it stands today |
| M2 | Plan | Variants, demolish tool, rooms (fill and corners), apartments with live areas and summary | Lay out apartments and compare sizes |
| M3 | Furnish and share | Furniture library, PNG and PDF export with legend, side-by-side compare | Furnish rooms and send plans out |

Implementation plans are written one milestone at a time, so client feedback
on each milestone can shape the next.

## 15. Open questions

- **DXF export.** Does the client need a CAD-friendly export for
  professionals? If yes, it becomes a milestone after M3.
- **Area definition.** Should apartment areas follow an official definition
  (for example the Finnish *huoneistoala* in SFS 5139) instead of the sum of
  room areas? The area calculation is isolated in `model/` so it can change
  without affecting the rest of the app.

## 16. Later

- 3D view built from the same model.
- Automatic wall detection from scans, as a separate experiment.
- DXF export, if requested.
- Tablet and pen editing.
- Multi-storey projects.
