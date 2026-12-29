# MetroLab — Technical Specification

> Status: Initial product and architecture specification  
> Repository: `olivertlcheung/metrolab`  
> Last updated: 2026-12-28

## 1. Product Vision

MetroLab is a professional-grade, browser-based schematic railway network design tool. It combines the precision and structured workflows of desktop engineering software with the accessibility and interaction patterns of a modern web application.

Users should be able to create, edit, style, and manage fictional or conceptual metro and railway networks on an unconstrained canvas.

### Core capabilities

- Create and edit stations.
- Connect stations with railway track segments.
- Organize segments into named, colored railway lines.
- Design schematic rather than geographically scaled networks.
- Assign infrastructure styles to track segments: underground, at-grade, or elevated.
- Save projects locally and exchange them as JSON files.

### Design principles

1. **Vector-first** — use scalable vector geometry as the source of truth.
2. **Object-oriented project model** — stations, lines, and track segments are explicit domain objects.
3. **Separation of concerns** — geometry, rendering, interaction, state, and persistence remain independently maintainable.
4. **Local-first** — projects remain usable without a backend service.
5. **Extensible** — the data model and rendering pipeline should support future infrastructure types and editing tools.
6. **Non-destructive editing** — user operations should be reversible and preserve project data wherever possible.

## 2. Confirmed Technical Decisions

The following decisions have been explicitly selected for the initial architecture.

| Area | Decision |
| --- | --- |
| Rendering technology | SVG |
| Front-end framework | React |
| Language | TypeScript |
| Project persistence | Browser Local Storage |
| File exchange | JSON import/export |
| Geometry | Octilinear: horizontal, vertical, and 45-degree segments |
| Canvas | Infinite canvas |
| Layout philosophy | Schematic, not geographically proportional |
| Product form | Desktop-style professional editor delivered as a modern web app |

### Proposed technologies — not yet confirmed

These are recommendations, not locked decisions:

- **Build tool:** Vite
- **State management:** Zustand
- **Testing:** Vitest

The implementation should keep these choices replaceable until they are confirmed.

## 3. Canvas and Coordinate System

### 3.1 Coordinate spaces

The editor should distinguish three coordinate spaces:

- **World space:** persistent project geometry. Station positions and track waypoints are stored here.
- **Canvas space:** coordinates within the SVG drawing surface.
- **Screen space:** browser viewport coordinates, including CSS pixels.

A basic viewport transform is:

```text
screenPoint = scale * worldPoint + translation
worldPoint  = (screenPoint - translation) / scale
```

The viewport is responsible for zoom and pan. Project geometry must not be rewritten when the user changes the viewport.

### 3.2 Infinite canvas

The canvas should support:

- Panning across a large or effectively unbounded workspace.
- Zooming in and out around the pointer position.
- Optional grid display and grid snapping.
- A configurable minimum and maximum zoom.
- Stable interaction at different zoom levels.

The initial implementation may use a large SVG viewBox with a transformed world group. The architecture should not depend on a fixed canvas size.

### 3.3 Octilinear geometry

Track geometry is constrained to eight directions:

- 0° / 180° — horizontal
- 90° / 270° — vertical
- 45° / 225° — diagonal
- 135° / 315° — diagonal

When drawing or moving a track endpoint, the geometry engine should be able to quantize a direction to the nearest valid 45-degree increment.

## 4. SVG Rendering Architecture

Use SVG as the primary rendering surface. Keep the visual layers separate and ordered.

Suggested layer stack:

1. **Background** — canvas background.
2. **Grid** — optional grid and guides.
3. **Infrastructure** — track beds, elevated structures, and other infrastructure decoration.
4. **Track** — colored railway line paths.
5. **Station** — station symbols and interchange symbols.
6. **Label** — station and line labels.
7. **Interaction** — selection outlines, handles, previews, and hit targets.

The interaction layer should remain visually above the project artwork. Decorative layers should not intercept pointer events unless intentionally configured.

## 5. Core Domain Model

Use stable unique identifiers to reference project objects. Avoid relying on array positions as persistent identity.

### 5.1 Station

A station is a node in the railway network.

Suggested fields:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable unique identifier |
| `name` | string | Display name |
| `position` | Point | World-space position |
| `type` | `normal` | `interchange` | Station category |

A station may be served by multiple railway lines.

### 5.2 RailwayLine

A railway line is a named and styled collection of track segments.

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable unique identifier |
| `name` | string | Line name |
| `color` | string | Display color |
| `segmentIds` | string[] | Ordered or associated segment identifiers |

The data model should allow a segment to be associated with more than one line in a future iteration if shared-track support is introduced. The exact topology rules remain an open design decision.

### 5.3 TrackSegment

A track segment connects two stations and contains its route geometry.

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable unique identifier |
| `fromStationId` | string | Start station reference |
| `toStationId` | string | End station reference |
| `infrastructure` | `underground` | `at-grade` | `elevated` | Infrastructure style |
| `waypoints` | Point[] | Optional intermediate world-space points |

A segment should reference stations by ID rather than duplicating station coordinates. Its rendered path is derived from the endpoint positions and waypoint data.

### 5.4 MetroProject

The project is the root persistence object.

Suggested structure:

```ts
interface Point {
  x: number;
  y: number;
}

type InfrastructureType = "underground" | "at-grade" | "elevated";

interface Station {
  id: string;
  name: string;
  position: Point;
  type: "normal" | "interchange";
}

interface RailwayLine {
  id: string;
  name: string;
  color: string;
  segmentIds: string[];
}

interface TrackSegment {
  id: string;
  fromStationId: string;
  toStationId: string;
  infrastructure: InfrastructureType;
  waypoints: Point[];
}

interface MetroProject {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  settings: Record<string, unknown>;
  stations: Station[];
  lines: RailwayLine[];
  segments: TrackSegment[];
}
```

This is an initial conceptual schema. Runtime validation, stricter settings types, and migration rules should be added as the implementation matures.

## 6. Infrastructure Rendering

Infrastructure is a property of each track segment and should be rendered independently of the line's color identity.

### 6.1 Underground

- Render the ordinary colored railway path.
- Do not add a separate track-bed treatment in the initial visual language.

### 6.2 At-grade / Ground

- Render the colored railway path.
- Add a track-bed or subtle shadow treatment along both sides of the path.
- The treatment should remain legible against the dark canvas without overpowering the line color.

### 6.3 Elevated

- Render the colored railway path.
- Add two white parallel lines, one on each side of the main path, to communicate elevated infrastructure.
- Keep the parallel offsets consistent in screen-space or define clearly how they scale with zoom.

Exact widths, spacing, opacity, joins, and corner treatment are visual-design decisions to be calibrated during implementation.

## 7. Geometry Engine

Geometry calculations should live outside React UI components.

Suggested responsibilities:

- Quantize a direction to the nearest 45-degree increment.
- Generate octilinear paths between points.
- Apply grid snapping.
- Convert geometry into SVG path data.
- Calculate path bounds.
- Perform hit testing for stations and track segments.
- Support corner rounding while preserving octilinear direction constraints.
- Calculate parallel offsets for infrastructure decorations.

Potential module boundaries:

```text
engine/geometry/
  angles.ts
  octilinear.ts
  snapping.ts
  path.ts
  bounds.ts
  hitTest.ts
  offset.ts
```

Prefer pure functions for geometry operations so they can be tested independently.

## 8. Editor Interaction Model

The editor should use explicit tools and predictable selection behavior.

### Initial tools

- **Select:** select stations or track segments and expose editable properties.
- **Pan:** move the viewport without changing project geometry.
- **Add Station:** place a new station on the canvas.
- **Draw Track:** connect existing stations with an octilinear track path.

### Inspector

The Inspector should display properties for the current selection.

Examples:

- Station: name and station type.
- Track segment: infrastructure type and relevant geometry options.
- Railway line: name and color.

The Inspector should adapt to the selected object type and provide a clear empty state when nothing is selected.

### Interaction requirements

- Selection should be visually distinguishable.
- Pointer hit targets should remain usable at different zoom levels.
- Drawing previews should not mutate the saved project until the operation is committed.
- Invalid references or incomplete drawing operations must not corrupt the project.

## 9. State Management and History

### 9.1 State domains

Keep project data separate from transient editor state.

Suggested state domains:

- **Project state:** stations, lines, segments, metadata, and project settings.
- **Canvas state:** zoom, pan, grid visibility, and active tool.
- **Selection state:** selected object identifiers and selection mode.

A state library such as Zustand may be considered, but it has not yet been selected.

### 9.2 Undo and redo

Use a command-based history model or an equivalent transaction model.

Examples of reversible operations:

- Add or delete a station.
- Move a station.
- Add or delete a track segment.
- Change infrastructure type.
- Change line name or color.

Undo and redo should operate on project edits, not ordinary viewport navigation unless that behavior is explicitly chosen.

## 10. Persistence and Project Files

### 10.1 Local Storage

- Automatically persist the current project in browser Local Storage.
- Debounce frequent updates to avoid excessive writes.
- Handle malformed or outdated stored data safely.
- Provide a recovery-friendly behavior if loading fails.

### 10.2 JSON import/export

- Export a project as a readable JSON file.
- Import a JSON project with validation before replacing the current project.
- Include a schema version.
- Reject or clearly report unsupported or malformed data.
- Keep migration logic separate from UI components.

### 10.3 Versioning

The project-level `version` field should support future schema migrations. A migration should transform older project data into the current schema without silently discarding user content.

## 11. Suggested Project Structure

The following is a proposed structure. Create files incrementally as features are implemented; do not create large numbers of empty placeholder files.

```text
metrolab/
├── public/
│   └── assets/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── AppLayout.tsx
│   ├── components/
│   │   ├── Topbar/
│   │   ├── Toolbar/
│   │   ├── Inspector/
│   │   ├── Statusbar/
│   │   └── ContextMenu/
│   ├── canvas/
│   │   ├── Canvas.tsx
│   │   ├── Viewport.ts
│   │   ├── CoordinateSystem.ts
│   │   ├── Grid.tsx
│   │   └── InteractionController.ts
│   ├── engine/
│   │   ├── geometry/
│   │   ├── renderer/
│   │   ├── station/
│   │   └── railway/
│   ├── store/
│   ├── types/
│   ├── services/
│   │   ├── persistence/
│   │   └── project/
│   ├── history/
│   ├── styles/
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

## 12. Development Milestones

Build the product in small, verifiable increments.

1. **Foundation** — initialize the React + TypeScript application, establish the build setup, and add baseline styling.
2. **Editor Interface** — implement the application shell, Topbar, Toolbar, Inspector, and Statusbar.
3. **Infinite Canvas** — implement the SVG surface, coordinate transforms, zoom, and pan.
4. **Station System** — create, select, move, rename, and delete stations.
5. **Railway and Geometry** — draw octilinear segments, edit waypoints, and establish network relationships.
6. **Infrastructure Rendering** — implement underground, at-grade, and elevated segment styles.
7. **Project Management** — implement Local Storage, JSON import/export, and undo/redo.
8. **Polish and Testing** — refine interaction, accessibility, error handling, and automated tests.

## 13. Initial MVP Acceptance Criteria

The MVP is ready for evaluation when a user can:

- Open MetroLab in a browser and see the editor interface.
- Pan and zoom around an infinite-style SVG workspace.
- Add, select, move, rename, and delete stations.
- Connect stations using horizontal, vertical, and 45-degree track geometry.
- Assign different colors to railway lines.
- Set individual track segments to underground, at-grade, or elevated.
- Save and restore a project locally.
- Export a project to JSON and import it again without losing supported data.
- Undo and redo core project-editing operations.

## 14. Open Design Decisions

The following items require further product discussion and should not be treated as finalized:

- Exact visual design of normal and interchange station symbols.
- Default theme details, typography, and color palette.
- Track widths, corner radii, and junction rendering rules.
- Whether grid snapping is enabled by default and how it is configured.
- Whether line membership and shared-track topology allow multiple lines per segment.
- Whether viewport state is persisted with the project.
- Whether Zustand will be used for state management.
- Whether Vitest will be used for testing.
- Exact behavior for deleting a station that is referenced by track segments.
- Label placement, collision handling, and editing behavior.

## 15. Implementation Guidance

- Keep domain types independent from React components.
- Keep geometry functions deterministic and unit-testable.
- Treat SVG rendering as a projection of project state, not as the data store itself.
- Store persistent geometry in world coordinates.
- Validate imported project data before applying it.
- Prefer small commits that correspond to working milestones.
- Document architectural changes when a confirmed decision changes this specification.
