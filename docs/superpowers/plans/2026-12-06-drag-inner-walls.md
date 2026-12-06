# Dragging Inner Walls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every inner wall can be dragged sideways with the Select tool; walls attached to it stretch (or extend past a free end), doors and windows stay in place, and rooms follow live.

**Architecture:** A new pure model module, `src/model/dragWall.ts`, replaces `src/model/slideWall.ts`. For a shift `s` (mm along the dragged wall's unit normal) it finds the straight **run** of walls being dragged, each run end (**node**) with the walls attached there and the direction it travels in, and the **dependents** (walls ending on the run's middle). Every moving point travels on a straight line in proportion to `s`, so a drag is always computed from the original project and checked afterwards: wall lengths, corners and T's (`wallsHold`), openings (`shiftOpenings`), and rooms (`followRooms`). `furthestShift` binary-searches the last shift that works, so the Select tool waits at a limit instead of jumping back. In the Structure tab, plans' own walls attached to the run stretch too (`followInPlan`).

**Tech Stack:** As in M3: TypeScript 7, React 19, Vite 8, Vitest 5 with Testing Library, Playwright 1.65, zustand, i18next. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-06-drag-inner-walls-design.md` (this feature; replaces M3 decision 16), within `docs/superpowers/specs/2026-12-05-floorplanning-design.md` §7. Read the first before starting.

## Global Constraints

- **Branch:** all work on branch `drag-inner-walls` in the main checkout (it exists; the spec is committed on it). No git worktree. Never commit to `main` directly.
- **Node:** 22.x (≥ 22.13), npm. **TypeScript:** `typescript@7.0.2`, `strict`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`.
- **Imports:** relative, without file extensions inside `src/`; `import type` for type-only imports.
- **Formatting:** Prettier (no semicolons, single quotes, trailing commas, width 100). **Linting:** oxlint, 0 warnings. Run `npm run format && npm run lint && npm run typecheck && npm test` before every commit.
- **Units:** model lengths are integer millimetres; positions are rounded with `roundPoint` before storing. Areas are shown in m² with one decimal.
- **Schema:** no change (version 2 stays).
- **Text:** every user-visible string goes through i18next and exists in both `src/i18n/en.ts` and `src/i18n/fi.ts` (key-parity test and the `Messages` type enforce this).
- **Privacy and CSP:** no runtime requests to other origins; `vercel.json` unchanged; no inline `style` attributes.
- **Repository safety:** never commit real floor plans or the client brief (`local/`, `docs/questions-for-client.md`); fixtures are synthetic. Stage files by explicit path; never `git add -A` or `git add .`.
- **Commits:** imperative summary line; trailer paragraph with `Co-Authored-By: <the model that wrote the commit> <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_012GMZeZkgK1vSUKeAj32Sfd`.
- **Out of scope:** dragging exterior walls; rooms following a wall's end handle; snapping a dragged wall.

## Terms

- **Attached:** a wall end within `ATTACH_TOLERANCE` (1 mm) of another wall's end (**corner**) or of its centre line between its ends (**T**). Demolished walls are not standing and never count.
- **Movable / stretchable:** an inner wall (kind `partition` or `loadBearing`) that the open tab owns (`resolvePlan(...).ownWallIds`).
- **Run:** the dragged wall plus movable walls on the same line, joined end to end.
- **Node:** a distinct end point of a run wall. Its **partners** are other walls with an end there; its **hosts** are walls whose middle it rests on. All their lines must be one line, along which the node travels at `direction / (normal · direction)` per mm of shift; with no attachments it travels along the normal.
- **Dependent:** a wall outside the run with an end on a run wall's middle; that end travels along the dependent's own line.

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `src/model/dragWall.ts` | Create (Task 1) | `wallDrag`, `dragWall`, `furthestShift`; all drag geometry and checks |
| `src/model/dragWall.test.ts` | Create (Task 1) | Worked examples of the spec's §3.3 |
| `src/model/result.ts` | Modify (Task 1) | New `ModelError` `'wallBlocked'` |
| `src/i18n/en.ts`, `src/i18n/fi.ts` | Modify (Tasks 1, 2) | `errors.wallBlocked`; `hints.slideWall` → `hints.dragWall` |
| `src/tools/selectTool.ts`, `src/tools/selectTool.test.ts` | Modify (Task 2) | Drag mode instead of slide mode |
| `src/model/slideWall.ts`, `src/model/slideWall.test.ts` | Delete (Task 2) | Replaced by `dragWall.ts` |
| `tests/e2e/walls.spec.ts` | Create (Task 3) | Drag a structure partition; a plan's rooms follow |
| `docs/superpowers/specs/2026-12-05-floorplanning-design.md` | Modify (Task 3) | One bullet in §7 pointing to the new design |

## Interfaces

```ts
// src/model/dragWall.ts (Task 1)
export const ATTACH_TOLERANCE = 1 // mm
export const MIN_WALL_LENGTH = 10 // mm
/** The unit left normal the wall drags along, or null when it cannot be dragged at all. */
export function wallDrag(project: Project, layer: LayerRef, wallId: string): { normal: Point } | null
/** The project after dragging the wall's run `shift` mm (rounded) along the normal. Errors:
 *  'unknownElement' (cannot be dragged), 'wallBlocked' (a wall would be too short, turned around,
 *  or detached), 'openingDoesNotFit', 'invalidRoom'. */
export function dragWall(project: Project, layer: LayerRef, wallId: string, shift: number): ModelResult
/** The whole-mm shift nearest `to`, between `from` (which works) and `to`, that works. */
export function furthestShift(project: Project, layer: LayerRef, wallId: string, from: number, to: number): number

// src/model/result.ts (Task 1): ModelError gains 'wallBlocked'.
// i18n (Task 1): errors.wallBlocked. (Task 2): hints.dragWall replaces hints.slideWall.
// src/tools/selectTool.ts (Task 2): SelectState mode 'slideWall' becomes
//   { mode: 'dragWall'; wallId: string; normal: Point; from: Point; shift: number; moved: boolean }
```

| Key | English | Finnish |
|---|---|---|
| `errors.wallBlocked` | The wall cannot move that far. | Seinää ei voi siirtää niin pitkälle. |
| `hints.dragWall` | Drag to move the wall sideways. Walls attached to it stretch, and the rooms beside it follow. | Siirrä seinää sivusuunnassa vetämällä. Siihen liittyvät seinät venyvät, ja viereiset huoneet seuraavat. |

---

### Task 1: The drag model

Adds `src/model/dragWall.ts` beside the old `slideWall.ts` (the Select tool still uses that until Task 2).

**Files:**
- Create: `src/model/dragWall.ts`, `src/model/dragWall.test.ts`
- Modify: `src/model/result.ts`, `src/i18n/en.ts`, `src/i18n/fi.ts`

**Interfaces:**
- Consumes: `resolvePlan`, `findStandingWall`, `findVariant`, `replaceVariant` (`src/model/layers.ts`); `setRoomPolygon` (`src/model/rooms.ts`); `wallDirection`, `wallLength` (`src/model/wallMath.ts`); geometry from `src/geometry/vec.ts` and `src/geometry/segment.ts`; test helpers `makeProject`, `makeWall`, `makeOpening`, `makeRoom`, `withPlan`, `unwrap`, `PLAN_ID` (`src/model/testing.ts`), `addVariant`, `sequentialIds`, `polygonArea`.
- Produces: `wallDrag`, `dragWall`, `furthestShift`, `ATTACH_TOLERANCE`, `MIN_WALL_LENGTH`; `ModelError` `'wallBlocked'`; `errors.wallBlocked`.

Worked examples used by the tests (centre lines, mm; walls 100 mm thick; inner walls are partitions unless stated):

- **Box:** exterior walls `w1` (0,0)→(4000,0), `w2` (4000,0)→(4000,3000), `w3` (4000,3000)→(0,3000), `w4` (0,3000)→(0,0).
- **Divided:** box + `p1` (2000,0)→(2000,3000) with door `o1` (offset 1000); a plan with rooms `r1` x 50–1950 and `r2` x 2050–3950, y 50–2950. `p1`'s normal is (1, 0).
- **Branched:** box + `p1` + `q1` (2000,1500)→(4000,1500) with door `o2` (offset 500, width 900, so x 2500–3400); rooms `r1` (x 50–1950), `r2` (x 2050–3950, y 50–1450), `r3` (x 2050–3950, y 1550–2950). Dragging `p1` +500 moves `q1`'s start to (2500,1500) and `o2`'s offset to 0; +501 leaves no room for `o2`.
- **Rectangle:** `k1` (1000,1000)→(3000,1000), `k2` (3000,1000)→(3000,2000), `k3` (3000,2000)→(1000,2000), `k4` (1000,2000)→(1000,1000). `k1`'s normal is (0, −1) (up); `k4`'s is (−1, 0).

- [ ] **Step 1: Add the error code and its texts**

In `src/model/result.ts`, add `| 'wallBlocked'` as the last member of `ModelError` (after `| 'notADoor'`).

In `src/i18n/en.ts`, in `errors`, after `notADoor: 'Only a door can be an entrance.',` add:

```ts
    wallBlocked: 'The wall cannot move that far.',
```

In `src/i18n/fi.ts`, in `errors`, after `notADoor: 'Vain ovi voi olla sisäänkäynti.',` add:

```ts
    wallBlocked: 'Seinää ei voi siirtää niin pitkälle.',
```

- [ ] **Step 2: Write the failing tests**

Create `src/model/dragWall.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { polygonArea } from '../geometry/polygon'
import { dragWall, furthestShift, wallDrag } from './dragWall'
import { sequentialIds } from './ids'
import { BASE_LAYER, variantLayer } from './layers'
import { makeOpening, makeProject, makeRoom, makeWall, PLAN_ID, unwrap, withPlan } from './testing'
import type { Project, Wall } from './types'
import { addVariant } from './variants'

// Worked examples in millimetres, on wall centre lines. Walls are 100 mm thick; inner walls are
// partitions unless the test says otherwise.
const exterior = { kind: 'exterior' as const }
/** Outer walls of a 4000 × 3000 box. */
const box = [
  makeWall('w1', [0, 0], [4000, 0], exterior),
  makeWall('w2', [4000, 0], [4000, 3000], exterior),
  makeWall('w3', [4000, 3000], [0, 3000], exterior),
  makeWall('w4', [0, 3000], [0, 0], exterior),
]
const rect = (x1: number, x2: number, y1 = 50, y2 = 2950): [number, number][] => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
]

/** The box divided by partition p1 at x = 2000 with a door, and a plan with a room each side. */
function divided(): Project {
  return withPlan(
    makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])],
      openings: [makeOpening('o1', 'p1', { offset: 1000 })],
    }),
    { rooms: [makeRoom('r1', rect(50, 1950)), makeRoom('r2', rect(2050, 3950))] },
  )
}

/** The divided box with q1 branching off p1 to the right wall, and three rooms. */
function branched(): Project {
  return withPlan(
    makeProject({
      walls: [
        ...box,
        makeWall('p1', [2000, 0], [2000, 3000]),
        makeWall('q1', [2000, 1500], [4000, 1500]),
      ],
      openings: [makeOpening('o2', 'q1', { offset: 500 })],
    }),
    {
      rooms: [
        makeRoom('r1', rect(50, 1950)),
        makeRoom('r2', rect(2050, 3950, 50, 1450)),
        makeRoom('r3', rect(2050, 3950, 1550, 2950)),
      ],
    },
  )
}

/** A rectangle of partitions k1–k4 inside the box, from (1000, 1000) to (3000, 2000). */
const rectangle = [
  makeWall('k1', [1000, 1000], [3000, 1000]),
  makeWall('k2', [3000, 1000], [3000, 2000]),
  makeWall('k3', [3000, 2000], [1000, 2000]),
  makeWall('k4', [1000, 2000], [1000, 1000]),
]

const allWalls = (project: Project): Wall[] => [
  ...project.base.walls,
  ...project.variants.flatMap((v) => v.walls),
]
const ends = (project: Project, id: string) => {
  const w = allWalls(project).find((x) => x.id === id)
  return (
    w && [
      [w.a.x, w.a.y],
      [w.b.x, w.b.y],
    ]
  )
}
const rooms = (project: Project, variant = 0) =>
  project.variants[variant].rooms.map((r) => r.polygon.map((p) => [p.x, p.y]))
const offsetOf = (project: Project, id: string) =>
  [...project.base.openings, ...project.variants.flatMap((v) => v.openings)].find(
    (o) => o.id === id,
  )?.offset

describe('wallDrag', () => {
  it('drags inner walls, partitions and load-bearing ones, along their normal', () => {
    expect(wallDrag(divided(), BASE_LAYER, 'p1')).toEqual({ normal: { x: 1, y: 0 } })
    const bearing = makeProject({
      walls: [...box, makeWall('p1', [2000, 0], [2000, 3000], { kind: 'loadBearing' })],
    })
    expect(wallDrag(bearing, BASE_LAYER, 'p1')).toEqual({ normal: { x: 1, y: 0 } })
  })

  it("drags neither outer walls nor, in a plan's tab, the structure's walls", () => {
    expect(wallDrag(divided(), BASE_LAYER, 'w1')).toBe(null)
    expect(wallDrag(divided(), variantLayer(PLAN_ID), 'p1')).toBe(null)
    expect(dragWall(divided(), BASE_LAYER, 'w1', 100)).toEqual({
      ok: false,
      error: 'unknownElement',
    })
  })

  it('does not drag a wall held by walls pulling different ways, or by an outer wall', () => {
    const forked = makeProject({
      walls: [
        ...box,
        makeWall('p', [2000, 0], [2000, 1500]),
        makeWall('q1', [2000, 1500], [3000, 1500]),
        makeWall('q2', [2000, 1500], [3000, 2500]),
      ],
    })
    expect(wallDrag(forked, BASE_LAYER, 'p')).toBe(null)
    const cornered = makeProject({
      walls: [
        ...box,
        makeWall('p', [2000, 0], [2000, 1500]),
        makeWall('e1', [2000, 1500], [4000, 1500], exterior),
      ],
    })
    expect(wallDrag(cornered, BASE_LAYER, 'p')).toBe(null)
  })
})

describe('dragWall', () => {
  it('slides a dividing wall along the walls at its ends, and the rooms on both sides follow', () => {
    const moved = unwrap(dragWall(divided(), BASE_LAYER, 'p1', 500))
    expect(ends(moved, 'p1')).toEqual([
      [2500, 0],
      [2500, 3000],
    ])
    expect(offsetOf(moved, 'o1')).toBe(1000)
    expect(rooms(moved)).toEqual([rect(50, 2450), rect(2550, 3950)])
    expect(polygonArea(moved.variants[0].rooms[0].polygon)).toBe(2400 * 2900)
    expect(moved.base.walls.filter((w) => w.id !== 'p1')).toEqual(box)
  })

  it('slides an end along a slanted wall', () => {
    // t1 rises 1 mm for every 4 mm to the right; p rests on it at (2000, 500).
    const project = makeProject({
      walls: [
        makeWall('t1', [0, 0], [4000, 1000], exterior),
        makeWall('w3', [4000, 3000], [0, 3000], exterior),
        makeWall('p', [2000, 500], [2000, 3000]),
      ],
    })
    expect(ends(unwrap(dragWall(project, BASE_LAYER, 'p', 400)), 'p')).toEqual([
      [2400, 600],
      [2400, 3000],
    ])
  })

  it('slides along outer walls but stops at their ends', () => {
    const bare = makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] })
    expect(dragWall(bare, BASE_LAYER, 'p1', -2001)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(bare, BASE_LAYER, 'p1', 0, -5000)).toBe(-2000)
    expect(ends(unwrap(dragWall(bare, BASE_LAYER, 'p1', -2000)), 'p1')).toEqual([
      [0, 0],
      [0, 3000],
    ])
  })

  it('stops before a room is squeezed to nothing', () => {
    expect(dragWall(divided(), BASE_LAYER, 'p1', 1900)).toEqual({
      ok: false,
      error: 'invalidRoom',
    })
    expect(furthestShift(divided(), BASE_LAYER, 'p1', 0, 5000)).toBe(1899)
  })

  it('stretches a wall that ends on the dragged wall, and the rooms beside it follow', () => {
    const right = unwrap(dragWall(branched(), BASE_LAYER, 'p1', 500))
    expect(ends(right, 'q1')).toEqual([
      [2500, 1500],
      [4000, 1500],
    ])
    expect(rooms(right)).toEqual([
      rect(50, 2450),
      rect(2550, 3950, 50, 1450),
      rect(2550, 3950, 1550, 2950),
    ])
    const left = unwrap(dragWall(branched(), BASE_LAYER, 'p1', -500))
    expect(ends(left, 'q1')).toEqual([
      [1500, 1500],
      [4000, 1500],
    ])
  })

  it('keeps doors in a stretched wall in place, and stops before one no longer fits', () => {
    // o2 starts 500 mm from q1's start, at x = 2500.
    expect(offsetOf(unwrap(dragWall(branched(), BASE_LAYER, 'p1', -300)), 'o2')).toBe(800)
    expect(offsetOf(unwrap(dragWall(branched(), BASE_LAYER, 'p1', 500)), 'o2')).toBe(0)
    expect(dragWall(branched(), BASE_LAYER, 'p1', 501)).toEqual({
      ok: false,
      error: 'openingDoesNotFit',
    })
  })

  it('resizes a rectangle by one side: its neighbours stretch and the rooms follow', () => {
    const project = withPlan(
      makeProject({
        walls: [...box, ...rectangle],
        // o3 starts 400 mm from k3's start at (3000, 2000), so at x = 2600.
        openings: [makeOpening('o3', 'k3', { offset: 400 })],
      }),
      {
        rooms: [
          makeRoom('inside', rect(1050, 2950, 1050, 1950)),
          // A room right of the rectangle, wrapping its outer corners.
          makeRoom('right', rect(3050, 3950, 950, 2050)),
        ],
      },
    )
    const moved = unwrap(dragWall(project, BASE_LAYER, 'k2', 500))
    expect(ends(moved, 'k2')).toEqual([
      [3500, 1000],
      [3500, 2000],
    ])
    expect(ends(moved, 'k1')).toEqual([
      [1000, 1000],
      [3500, 1000],
    ])
    expect(ends(moved, 'k3')).toEqual([
      [3500, 2000],
      [1000, 2000],
    ])
    expect(offsetOf(moved, 'o3')).toBe(900)
    expect(rooms(moved)).toEqual([rect(1050, 3450, 1050, 1950), rect(3550, 3950, 950, 2050)])

    // k1 runs left to right, so its normal points up (y decreases).
    const raised = unwrap(
      dragWall(makeProject({ walls: [...box, ...rectangle] }), BASE_LAYER, 'k1', 200),
    )
    expect(ends(raised, 'k1')).toEqual([
      [1000, 800],
      [3000, 800],
    ])
    expect(ends(raised, 'k2')).toEqual([
      [3000, 800],
      [3000, 2000],
    ])
    expect(ends(raised, 'k4')).toEqual([
      [1000, 2000],
      [1000, 800],
    ])
  })

  it('extends a free-ended wall that the dragged wall rests on', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('h1', [0, 1500], [2000, 1500]),
        makeWall('p', [1000, 1500], [1000, 3000]),
      ],
    })
    const within = unwrap(dragWall(project, BASE_LAYER, 'p', 500))
    expect(ends(within, 'h1')).toEqual([
      [0, 1500],
      [2000, 1500],
    ])
    const beyond = unwrap(dragWall(project, BASE_LAYER, 'p', 1500))
    expect(ends(beyond, 'p')).toEqual([
      [2500, 1500],
      [2500, 3000],
    ])
    expect(ends(beyond, 'h1')).toEqual([
      [0, 1500],
      [2500, 1500],
    ])
  })

  it('stops at the end of a wall it rests on when another wall is attached there', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('h1', [0, 1500], [2000, 1500]),
        makeWall('j1', [2000, 1500], [2000, 0]),
        makeWall('p', [1000, 1500], [1000, 3000]),
      ],
    })
    expect(dragWall(project, BASE_LAYER, 'p', 1001)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(project, BASE_LAYER, 'p', 0, 1500)).toBe(1000)
  })

  it('drags a straight run of walls together', () => {
    const project = makeProject({
      walls: [
        ...box,
        makeWall('s1', [2000, 0], [2000, 1500]),
        makeWall('s2', [2000, 1500], [2000, 3000]),
        makeWall('q1', [2000, 1500], [4000, 1500]),
      ],
    })
    const moved = unwrap(dragWall(project, BASE_LAYER, 's1', 500))
    expect(ends(moved, 's1')).toEqual([
      [2500, 0],
      [2500, 1500],
    ])
    expect(ends(moved, 's2')).toEqual([
      [2500, 1500],
      [2500, 3000],
    ])
    expect(ends(moved, 'q1')).toEqual([
      [2500, 1500],
      [4000, 1500],
    ])
  })

  it('stops before a stretched wall gets too short, or leaves a wall attached to it behind', () => {
    const stub = makeProject({
      walls: [
        ...box,
        makeWall('p1', [2000, 0], [2000, 3000]),
        makeWall('q1', [2000, 1500], [2100, 1500]),
      ],
    })
    expect(furthestShift(stub, BASE_LAYER, 'p1', 0, 500)).toBe(90)

    // m1 hangs from the middle of k1; moving k4 right shortens k1 from its start.
    const hung = makeProject({
      walls: [...box, ...rectangle, makeWall('m1', [2000, 1000], [2000, 0])],
    })
    expect(wallDrag(hung, BASE_LAYER, 'k4')).toEqual({ normal: { x: -1, y: 0 } })
    expect(dragWall(hung, BASE_LAYER, 'k4', -1001)).toEqual({ ok: false, error: 'wallBlocked' })
    expect(furthestShift(hung, BASE_LAYER, 'k4', 0, -1500)).toBe(-1000)
  })

  it("in the Structure tab, stretches plans' own walls and moves their rooms where the wall stands", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] }),
      {
        walls: [makeWall('n1', [2000, 500], [4000, 500])],
        rooms: [makeRoom('r1', rect(50, 1950))],
      },
    )
    const two = unwrap(
      addVariant(planned, { id: 'plan-b', name: 'Plan B', copyFrom: PLAN_ID }, sequentialIds('c')),
    )
    const project: Project = {
      ...two,
      variants: two.variants.map((v) =>
        v.id === 'plan-b' ? { ...v, demolishedBaseWallIds: ['p1'] } : v,
      ),
    }
    const moved = unwrap(dragWall(project, BASE_LAYER, 'p1', 500))
    expect(moved.variants[0].walls[0]).toMatchObject({ a: { x: 2500, y: 500 } })
    expect(rooms(moved, 0)).toEqual([rect(50, 2450)])
    // Plan B demolishes p1: its own copy of n1 and its rooms stay.
    expect(moved.variants[1].walls).toEqual(project.variants[1].walls)
    expect(rooms(moved, 1)).toEqual(rooms(project, 1))
  })

  it("does not drag a structure wall when a plan's own wall on it cannot stretch", () => {
    const planned = withPlan(
      makeProject({ walls: [...box, makeWall('p1', [2000, 0], [2000, 3000])] }),
      { walls: [makeWall('n1', [2000, 500], [4000, 500], exterior)] },
    )
    expect(wallDrag(planned, BASE_LAYER, 'p1')).toBe(null)
  })

  it("in a plan's tab, drags its own wall between the structure's walls and leaves them alone", () => {
    const planned = withPlan(makeProject({ walls: box }), {
      walls: [makeWall('n1', [2000, 0], [2000, 3000])],
      rooms: [makeRoom('r1', rect(50, 1950))],
    })
    const moved = unwrap(dragWall(planned, variantLayer(PLAN_ID), 'n1', -500))
    expect(ends(moved, 'n1')).toEqual([
      [1500, 0],
      [1500, 3000],
    ])
    expect(rooms(moved)).toEqual([rect(50, 1450)])
    expect(moved.base).toEqual(planned.base)
  })
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `npx vitest run src/model/dragWall.test.ts`
Expected: FAIL — `Failed to resolve import "./dragWall"`.

- [ ] **Step 4: Write the model**

Create `src/model/dragWall.ts`:

```ts
import { closestPointOnSegment, intersectLines, projectOnLine } from '../geometry/segment'
import {
  add,
  cross,
  distance,
  dot,
  leftNormal,
  pointsEqual,
  roundPoint,
  scale,
  sub,
  type Point,
} from '../geometry/vec'
import { findStandingWall, findVariant, replaceVariant, resolvePlan, type LayerRef } from './layers'
import { fail, ok, type ModelResult } from './result'
import { setRoomPolygon } from './rooms'
import type { Opening, Project, Variant, Wall } from './types'
import { wallDirection, wallLength } from './wallMath'

/** A wall end this close (mm) to another wall's end or centre line is attached to it. */
export const ATTACH_TOLERANCE = 1
/** A moved or stretched wall stays at least this long (mm). */
export const MIN_WALL_LENGTH = 10
/** Walls whose directions differ by less than this (sine of the angle) lie on one line. */
const SAME_LINE = 0.01
/** A wall must cross the dragged wall's line at least this steeply (sine) to slide or stretch. */
const ACROSS = 0.1

type End = 'a' | 'b'
const ENDS: readonly End[] = ['a', 'b']

interface Segment {
  a: Point
  b: Point
}

const near = (p: Point, q: Point): boolean => distance(p, q) <= ATTACH_TOLERANCE
/** p rests on the wall's centre line between its ends (a T), not at an end. */
const onMiddle = (p: Point, w: Segment): boolean =>
  closestPointOnSegment(p, w.a, w.b).distance <= ATTACH_TOLERANCE && !near(p, w.a) && !near(p, w.b)
/** p still rests on the wall after a move: on its line, and not past either end. */
function restsOn(p: Point, w: Segment): boolean {
  const { point, t } = projectOnLine(p, w.a, w.b)
  return t >= 0 && t <= 1 && distance(p, point) <= ATTACH_TOLERANCE
}
const sameLine = (d: Point, e: Point): boolean => Math.abs(cross(d, e)) < SAME_LINE

/** A wall end that moves with the drag, and where it goes per millimetre of shift. */
interface Node {
  at: Point
  velocity: Point
  /** Walls outside the run with an end here. */
  partners: { wall: Wall; end: End }[]
  /** Walls outside the run whose middle this end rests on. */
  hosts: Wall[]
  /** How far past this end a room corner on the run's face still counts: half the thickest partner. */
  reach: number
}

/** A wall outside the run with an end on a run wall's middle; that end moves along the wall. */
interface Dependent {
  wall: Wall
  end: End
  velocity: Point
}

/** What a drag moves in one tab, worked out once from the walls as they stand. */
interface Layout {
  normal: Point
  run: Wall[]
  nodes: Node[]
  dependents: Dependent[]
}

/** The dragged wall and the walls that continue it in a straight line, joined end to end. */
function findRun(wall: Wall, walls: readonly Wall[], movable: (w: Wall) => boolean): Wall[] | null {
  const direction = wallDirection(wall)
  const run = [wall]
  for (let i = 0; i < run.length; i++) {
    const current = run[i]
    for (const other of walls) {
      if (run.includes(other)) continue
      const joined = ENDS.some((e) => ENDS.some((f) => near(current[e], other[f])))
      if (!joined || !sameLine(direction, wallDirection(other))) continue
      // A wall continuing the run that cannot move with it holds the run in place.
      if (!movable(other)) return null
      run.push(other)
    }
  }
  return run
}

/** Where a point moves per millimetre of shift when it slides along `direction`. */
function slideVelocity(normal: Point, direction: Point): Point | null {
  const k = dot(normal, direction)
  return Math.abs(k) < ACROSS ? null : scale(direction, 1 / k)
}

function nodesOf(run: readonly Wall[], walls: readonly Wall[], normal: Point): Node[] | null {
  const others = walls.filter((w) => !run.includes(w))
  const nodes: Node[] = []
  for (const wall of run) {
    for (const end of ENDS) {
      const at = wall[end]
      if (nodes.some((n) => near(n.at, at))) continue
      const partners = others.flatMap((w) =>
        ENDS.filter((f) => near(w[f], at)).map((f) => ({ wall: w, end: f })),
      )
      const hosts = others.filter((w) => onMiddle(at, w))
      const lines = [...partners.map((p) => wallDirection(p.wall)), ...hosts.map(wallDirection)]
      let velocity = normal
      if (lines.length > 0) {
        // Every wall here keeps its line, so they must all share one for the end to slide along.
        if (lines.some((d) => !sameLine(lines[0], d))) return null
        const v = slideVelocity(normal, lines[0])
        if (!v) return null
        velocity = v
      }
      const reach = Math.max(0, ...partners.map((p) => p.wall.thickness / 2))
      nodes.push({ at, velocity, partners, hosts, reach })
    }
  }
  return nodes
}

function dependentsOf(
  run: readonly Wall[],
  walls: readonly Wall[],
  nodes: readonly Node[],
  normal: Point,
): Dependent[] | null {
  const dependents: Dependent[] = []
  for (const wall of walls) {
    if (run.includes(wall)) continue
    for (const end of ENDS) {
      const at = wall[end]
      if (nodes.some((n) => near(n.at, at)) || !run.some((w) => onMiddle(at, w))) continue
      const velocity = slideVelocity(normal, wallDirection(wall))
      if (!velocity) return null
      dependents.push({ wall, end, velocity })
    }
  }
  return dependents
}

function layoutOf(
  wall: Wall,
  walls: readonly Wall[],
  movable: (w: Wall) => boolean,
): Layout | null {
  const run = findRun(wall, walls, movable)
  if (!run) return null
  const n = leftNormal(wallDirection(wall))
  const normal = { x: n.x + 0, y: n.y + 0 }
  const nodes = nodesOf(run, walls, normal)
  if (!nodes || nodes.some((node) => node.partners.some((p) => !movable(p.wall)))) return null
  const dependents = dependentsOf(run, walls, nodes, normal)
  if (!dependents || dependents.some((d) => !movable(d.wall))) return null
  return { normal, run, nodes, dependents }
}

const moveBy = (p: Point, velocity: Point, shift: number): Point =>
  roundPoint(add(p, scale(velocity, shift)))

/** Moved walls by id. */
type Changes = Map<string, Wall>

function setEnd(changes: Changes, wall: Wall, end: End, to: Point): void {
  const current = changes.get(wall.id) ?? wall
  changes.set(wall.id, { ...current, [end]: to })
}

/** Whether nothing else is attached at this end of the wall. */
const isFreeEnd = (wall: Wall, end: End, walls: readonly Wall[]): boolean =>
  walls.every(
    (w) => w === wall || (!ENDS.some((f) => near(w[f], wall[end])) && !onMiddle(wall[end], w)),
  )

/** The walls of one tab after the drag: the run, its partners and dependents, extended hosts. */
function moveLayout(
  layout: Layout,
  walls: readonly Wall[],
  movable: (w: Wall) => boolean,
  shift: number,
): Changes {
  const changes: Changes = new Map()
  for (const node of layout.nodes) {
    const to = moveBy(node.at, node.velocity, shift)
    for (const wall of layout.run) {
      for (const end of ENDS) if (near(wall[end], node.at)) setEnd(changes, wall, end, to)
    }
    for (const p of node.partners) setEnd(changes, p.wall, p.end, to)
    for (const host of node.hosts) {
      // Past a free end of a wall that can stretch, that wall extends to follow.
      const { t } = projectOnLine(to, host.a, host.b)
      const end: End | null = t < 0 ? 'a' : t > 1 ? 'b' : null
      if (end && movable(host) && isFreeEnd(host, end, walls)) setEnd(changes, host, end, to)
    }
  }
  for (const d of layout.dependents) {
    setEnd(changes, d.wall, d.end, moveBy(d.wall[d.end], d.velocity, shift))
  }
  return changes
}

/**
 * Whether the moved walls still work (§2.3 of the design): no wall shorter than the minimum or
 * turned around, and every corner and T among the walls still joined.
 */
function wallsHold(walls: readonly Wall[], changes: Changes): boolean {
  const after = (w: Wall): Wall => changes.get(w.id) ?? w
  const holds = (y: Wall, z: Wall): boolean =>
    ENDS.every((f) => {
      const corner = ENDS.find((e) => near(y[f], z[e]))
      if (corner) return near(after(y)[f], after(z)[corner])
      return !onMiddle(y[f], z) || restsOn(after(y)[f], after(z))
    })
  for (const wall of walls) {
    const moved = changes.get(wall.id)
    if (!moved) continue
    if (wallLength(moved) < MIN_WALL_LENGTH) return false
    if (dot(wallDirection(moved), wallDirection(wall)) <= 0) return false
    if (walls.some((other) => other !== wall && (!holds(wall, other) || !holds(other, wall)))) {
      return false
    }
  }
  return true
}

/**
 * Openings keep their place along their walls: `offset' = offset + (a − a') · direction`. Null
 * when one no longer fits.
 */
function shiftOpenings(
  openings: readonly Opening[],
  before: ReadonlyMap<string, Wall>,
  changes: Changes,
): Opening[] | null {
  const next: Opening[] = []
  for (const o of openings) {
    const wall = before.get(o.wallId)
    const moved = changes.get(o.wallId)
    if (!wall || !moved) {
      next.push(o)
      continue
    }
    const offset = Math.round(o.offset + dot(sub(wall.a, moved.a), wallDirection(wall)))
    if (offset < 0 || offset + o.width > wallLength(moved) + 0.5) return null
    next.push(offset === o.offset ? o : { ...o, offset })
  }
  return next
}

/** Whether p lies on the infinite line through the segment, within the tolerance. */
const onLine = (p: Point, s: Segment): boolean =>
  distance(p, projectOnLine(p, s.a, s.b).point) <= ATTACH_TOLERANCE

/** Twice the signed area; its sign tells the outline's winding. */
const signedArea = (points: readonly Point[]): number =>
  points.reduce((sum, p, i) => sum + cross(p, points[(i + 1) % points.length]), 0)

/** Both faces of each run wall, reaching past its ends as far as the walls attached there. */
function facesOf(run: readonly Wall[], nodes: readonly Node[]): Segment[] {
  const reachAt = (p: Point) => nodes.find((n) => near(n.at, p))?.reach ?? 0
  return run.flatMap((w) => {
    const d = wallDirection(w)
    const a = sub(w.a, scale(d, reachAt(w.a)))
    const b = add(w.b, scale(d, reachAt(w.b)))
    const half = scale(leftNormal(d), w.thickness / 2)
    return [
      { a: add(a, half), b: add(b, half) },
      { a: sub(a, half), b: sub(b, half) },
    ]
  })
}

/**
 * The outline after the faces moved by `offset`: a corner on one of the faces slides along the
 * room's other edge at that corner (the one not running along the face) to the moved face.
 */
function followFaces(polygon: readonly Point[], faces: readonly Segment[], offset: Point): Point[] {
  return polygon.map((corner, i) => {
    const face = faces.find(
      (f) => closestPointOnSegment(corner, f.a, f.b).distance <= ATTACH_TOLERANCE,
    )
    if (!face) return corner
    const prev = polygon[(i + polygon.length - 1) % polygon.length]
    const next = polygon[(i + 1) % polygon.length]
    const other = onLine(next, face) ? prev : onLine(prev, face) ? next : null
    const moved = { a: add(face.a, offset), b: add(face.b, offset) }
    return (other && intersectLines(moved.a, moved.b, corner, other)) ?? add(corner, offset)
  })
}

/** The plan's rooms after the faces moved; fails when a room would collapse or turn over. */
function followRooms(
  project: Project,
  variantId: string,
  faces: readonly Segment[],
  offset: Point,
): ModelResult {
  const variant = findVariant(project, variantId)
  if (!variant || faces.length === 0) return ok(project)
  let next = project
  for (const room of variant.rooms) {
    const polygon = followFaces(room.polygon, faces, offset)
    if (polygon.every((p, i) => pointsEqual(p, room.polygon[i]))) continue
    if (signedArea(polygon) * signedArea(room.polygon) <= 0) return fail('invalidRoom')
    const result = setRoomPolygon(next, variantId, room.id, polygon)
    if (!result.ok) return result
    next = result.project
  }
  return ok(next)
}

const inner = (w: Wall): boolean => w.kind !== 'exterior'

/** A plan's standing walls before the drag: base walls it keeps, and its own. */
const standingIn = (project: Project, variant: Variant): Wall[] => [
  ...project.base.walls.filter((w) => !variant.demolishedBaseWallIds.includes(w.id)),
  ...variant.walls,
]

/**
 * In a plan, while structure walls are dragged in the Structure tab: the plan's own walls
 * attached to the moved run stretch with it. Null when one cannot.
 */
function followInPlan(
  layout: Layout,
  standing: readonly Wall[],
  own: readonly Wall[],
  base: Changes,
  shift: number,
): Changes | null {
  const run = layout.run.filter((w) => standing.includes(w))
  const changes: Changes = new Map()
  for (const wall of own) {
    for (const end of ENDS) {
      const at = wall[end]
      const node = layout.nodes.find((n) => near(n.at, at))
      if (node && run.some((w) => near(w.a, at) || near(w.b, at))) {
        if (!inner(wall)) return null
        setEnd(changes, wall, end, moveBy(node.at, node.velocity, shift))
      } else if (!node && run.some((w) => onMiddle(at, w))) {
        const velocity = slideVelocity(layout.normal, wallDirection(wall))
        if (!velocity || !inner(wall)) return null
        setEnd(changes, wall, end, moveBy(at, velocity, shift))
      }
    }
  }
  // A stretched wall keeps its line: its moved end must lie where its line meets the moved run.
  for (const [id, moved] of changes) {
    const wall = own.find((w) => w.id === id)
    if (wall && Math.abs(cross(wallDirection(wall), wallDirection(moved))) >= SAME_LINE) {
      return null
    }
  }
  const all: Changes = new Map([...base, ...changes])
  return wallsHold(standing, all) ? changes : null
}

/**
 * Drags an inner wall `shift` mm along its normal, with the walls that continue it in a straight
 * line (design 2026-12-06-drag-inner-walls). Attached walls stretch, a free-ended wall the run
 * rests on extends, openings keep their place, and rooms follow: in the tab's plan, or for
 * structure walls in every plan where they stand. Fails when the wall cannot be dragged
 * (`unknownElement`) or when this shift breaks a limit (`wallBlocked`, `openingDoesNotFit`,
 * `invalidRoom`).
 */
export function dragWall(
  project: Project,
  layer: LayerRef,
  wallId: string,
  shift: number,
): ModelResult {
  const plan = resolvePlan(project, layer)
  const wall = plan.walls.find((w) => w.id === wallId)
  if (!wall || !inner(wall) || !plan.ownWallIds.has(wallId)) return fail('unknownElement')
  const movable = (w: Wall): boolean => inner(w) && plan.ownWallIds.has(w.id)
  const layout = layoutOf(wall, plan.walls, movable)
  if (!layout) return fail('unknownElement')
  const s = Math.round(shift)
  const changes = moveLayout(layout, plan.walls, movable, s)
  if (!wallsHold(plan.walls, changes)) return fail('wallBlocked')
  const offset = scale(layout.normal, s)
  const before = new Map(plan.walls.map((w) => [w.id, w]))

  if (layer.kind === 'variant') {
    const variant = findVariant(project, layer.variantId)
    if (!variant) return fail('unknownElement')
    const openings = shiftOpenings(variant.openings, before, changes)
    if (!openings) return fail('openingDoesNotFit')
    const walls = variant.walls.map((w) => changes.get(w.id) ?? w)
    const moved = replaceVariant(project, { ...variant, walls, openings })
    return followRooms(moved, variant.id, facesOf(layout.run, layout.nodes), offset)
  }

  const baseOpenings = shiftOpenings(project.base.openings, before, changes)
  if (!baseOpenings) return fail('openingDoesNotFit')
  let next: Project = {
    ...project,
    base: { walls: project.base.walls.map((w) => changes.get(w.id) ?? w), openings: baseOpenings },
  }
  for (const variant of project.variants) {
    const standing = standingIn(project, variant)
    const run = layout.run.filter((w) => standing.includes(w))
    if (run.length === 0) continue
    const own = followInPlan(layout, standing, variant.walls, changes, s)
    if (!own) return fail('wallBlocked')
    const all: Changes = new Map([...changes, ...own])
    const planBefore = new Map(standing.map((w) => [w.id, w]))
    const openings = shiftOpenings(variant.openings, planBefore, all)
    if (!openings) return fail('openingDoesNotFit')
    const walls = variant.walls.map((w) => own.get(w.id) ?? w)
    next = replaceVariant(next, { ...variant, walls, openings })
    const followed = followRooms(next, variant.id, facesOf(run, layout.nodes), offset)
    if (!followed.ok) return followed
    next = followed.project
  }
  return ok(next)
}

/**
 * The direction an inner wall drags in (its unit left normal), or null when it cannot be dragged:
 * not an inner wall the tab can edit, or held in place so that it cannot move a millimetre either
 * way.
 */
export function wallDrag(
  project: Project,
  layer: LayerRef,
  wallId: string,
): { normal: Point } | null {
  const wall = findStandingWall(project, layer, wallId)
  if (!wall) return null
  if (!dragWall(project, layer, wallId, 1).ok && !dragWall(project, layer, wallId, -1).ok) {
    return null
  }
  const n = leftNormal(wallDirection(wall))
  return { normal: { x: n.x + 0, y: n.y + 0 } }
}

/**
 * The whole-millimetre shift nearest `to` that works, between `from` (which works) and `to`. A
 * drag past a limit waits at the limit instead of jumping back.
 */
export function furthestShift(
  project: Project,
  layer: LayerRef,
  wallId: string,
  from: number,
  to: number,
): number {
  const works = (s: number): boolean => dragWall(project, layer, wallId, s).ok
  if (works(to)) return to
  let good = from
  let bad = to
  while (Math.abs(bad - good) > 1) {
    const mid = Math.round((good + bad) / 2)
    if (works(mid)) good = mid
    else bad = mid
  }
  return good
}
```

How it fits the spec: `findRun` is §2.1's straight run; `nodesOf` and `dependentsOf` are §2.2 rules 1–4 (a node with no attachments travels along the normal; partners and hosts must share one line and cross the run steeply enough, else the wall is stuck); `moveLayout` applies the shift and extends a host past its free end (rule 2); `wallsHold` is §2.3's length, direction, corner and T checks (a host that cannot extend fails its T check, which is how the drag stops at its end); `shiftOpenings` is §2.5; `facesOf`/`followFaces`/`followRooms` are §2.4, with each face reaching half the thickest partner past a corner so rooms around a corner's outside follow; `followInPlan` is §2.6 for Structure-tab drags and runs for every plan, because stretched structure walls can carry plan openings and plan walls even where the dragged wall is demolished.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run src/model/dragWall.test.ts`
Expected: PASS (17 tests).

- [ ] **Step 6: Run the full checks and commit**

Run: `npm run format && npm run lint && npm run typecheck && npm test`
Expected: all green (the old `slideWall` tests still pass; nothing uses `dragWall` yet).

```bash
git add src/model/dragWall.ts src/model/dragWall.test.ts src/model/result.ts src/i18n/en.ts src/i18n/fi.ts
git commit -m "Add dragging inner walls to the model" -m "Co-Authored-By: <model that writes the commit> <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012GMZeZkgK1vSUKeAj32Sfd"
```

---

### Task 2: The Select tool drags inner walls

Pressing any inner wall that `wallDrag` accepts starts a drag; each move previews `furthestShift` toward the pointer, so the wall waits at a limit. Replaces the slide and deletes `slideWall.ts`.

**Files:**
- Modify: `src/tools/selectTool.ts`, `src/tools/selectTool.test.ts`, `src/i18n/en.ts`, `src/i18n/fi.ts`
- Delete: `src/model/slideWall.ts`, `src/model/slideWall.test.ts`

**Interfaces:**
- Consumes: `wallDrag`, `dragWall`, `furthestShift` (Task 1).
- Produces: `hints.dragWall` (replaces `hints.slideWall`); select mode `'dragWall'`.

- [ ] **Step 1: Update and add the tests**

In `src/tools/selectTool.test.ts`:

- rename `describe('select tool sliding a dividing wall', …)` to `describe('select tool dragging an inner wall', …)`;
- in its first test, change `expect(tool.hint(ctx)).toEqual({ key: 'hints.slideWall' })` to `expect(tool.hint(ctx)).toEqual({ key: 'hints.dragWall' })`;
- just before `it('does not move the wall on a click, or on a drag along it', …)`, add:

```ts
  it('waits at a limit while the pointer goes on, and follows it back', () => {
    const { ctx, state, tool } = dividedBox()
    tool.pointerDown(at(2000, 500), ctx)
    // The room right of p1 would be squeezed to nothing at x = 3900.
    tool.pointerMove(at(6000, 500), ctx)
    expect(state.preview?.base.walls.find((w) => w.id === 'p1')).toMatchObject({
      a: { x: 3899, y: 0 },
    })
    tool.pointerMove(at(2400, 500), ctx)
    tool.pointerUp(at(2400, 500), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 2400, y: 0 }, b: { x: 2400, y: 3000 } })
  })

  it('stretches a wall attached to the dragged one', () => {
    const { ctx, state, tool } = dividedBox()
    state.project = {
      ...state.project,
      base: {
        ...state.project.base,
        walls: [...state.project.base.walls, makeWall('q1', [2000, 1500], [4000, 1500])],
      },
    }
    tool.pointerDown(at(2000, 500), ctx)
    tool.pointerMove(at(1600, 500), ctx)
    tool.pointerUp(at(1600, 500), ctx)
    expect(p1(state)).toMatchObject({ a: { x: 1600, y: 0 } })
    expect(state.project.base.walls.find((w) => w.id === 'q1')).toMatchObject({
      a: { x: 1600, y: 1500 },
      b: { x: 4000, y: 1500 },
    })
  })
```

(`dividedBox`, `at`, `p1`, and `makeWall` are already defined or imported in this file. In `dividedBox`, the room right of `p1` spans x 2050–3950, so it would be squeezed to nothing with `p1` at x = 3900.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/tools/selectTool.test.ts`
Expected: FAIL — the hint is still `hints.slideWall`; past the room limit the old slide fails, so there is no preview, instead of waiting at x = 3899; and `q1` is attached to `p1`, so `slideRange` refuses the drag and nothing moves.

- [ ] **Step 3: Switch the tool to the drag model**

In `src/tools/selectTool.ts`:

1. Replace the import `import { slideRange, slideWall, type SlideRange } from '../model/slideWall'` with:

   ```ts
   import { dragWall, furthestShift, wallDrag } from '../model/dragWall'
   ```

2. Replace the `slideWall` member of `SelectState` (with its doc comment) with:

   ```ts
     /** Dragging an inner wall sideways (drag-inner-walls design); `shift` is along `normal`. */
     | {
         mode: 'dragWall'
         wallId: string
         normal: Point
         from: Point
         shift: number
         moved: boolean
       }
   ```

3. In the doc comment of `selectable`, change "Hidden walls are never picked, dragged, or slid." to "Hidden walls are never picked or dragged."

4. In `pointerDown`, replace the block from `const range = …` to `} else state = { mode: 'idle' }` with:

   ```ts
        const drag = opening || e.shiftKey ? null : wallDrag(ctx.project, ctx.layer, hit.id)
        if (opening) state = { mode: 'opening', id: opening.id, along: 0, moved: false }
        else if (drag) {
          state = {
            mode: 'dragWall',
            wallId: hit.id,
            normal: drag.normal,
            from: e.point,
            shift: 0,
            moved: false,
          }
        } else state = { mode: 'idle' }
   ```

5. In `pointerMove`, replace the `else if (s.mode === 'slideWall') { … }` branch with:

   ```ts
      } else if (s.mode === 'dragWall') {
        if (!s.moved && distance(e.point, s.from) <= pxToModel(DRAG_START_PX, ctx.zoom)) return
        // Past a limit the wall waits at the limit rather than jumping back.
        const target = Math.round(dot(sub(e.point, s.from), s.normal))
        const shift = furthestShift(ctx.project, layer, s.wallId, s.shift, target)
        state = { ...s, shift, moved: true }
        ctx.preview((p) => dragWall(p, layer, s.wallId, shift))
   ```

6. In `pointerUp`, replace the `else if (s.mode === 'slideWall' && s.moved) { … }` branch with:

   ```ts
      } else if (s.mode === 'dragWall' && s.moved) {
        ctx.preview(null)
        // A drag along the wall, or one held at no shift, changes nothing: no undo step.
        if (s.shift !== 0) ctx.apply((p) => dragWall(p, layer, s.wallId, s.shift))
   ```

7. In `overlay`, change `state.mode === 'slideWall'` to `state.mode === 'dragWall'`.

8. In `hint`, replace `if (state.mode === 'slideWall' && state.moved) return { key: 'hints.slideWall' }` with:

   ```ts
      if (state.mode === 'dragWall' && state.moved) return { key: 'hints.dragWall' }
   ```

- [ ] **Step 4: Rename the hint**

In `src/i18n/en.ts`, in `hints`, replace the `slideWall` entry with:

```ts
    dragWall:
      'Drag to move the wall sideways. Walls attached to it stretch, and the rooms beside it follow.',
```

In `src/i18n/fi.ts`, in `hints`, replace the `slideWall` entry with:

```ts
    dragWall:
      'Siirrä seinää sivusuunnassa vetämällä. Siihen liittyvät seinät venyvät, ja viereiset huoneet seuraavat.',
```

- [ ] **Step 5: Delete the old slide**

```bash
git rm src/model/slideWall.ts src/model/slideWall.test.ts
```

Then check nothing refers to it: `git grep -n "slideWall\|slideRange\|SlideRange" -- src` must print nothing.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run src/tools src/model src/i18n`
Expected: PASS (`selectTool.test.ts`: 43 tests).

- [ ] **Step 7: Run the full checks and commit**

Run: `npm run format && npm run lint && npm run typecheck && npm test`
Expected: all green.

```bash
git add src/tools/selectTool.ts src/tools/selectTool.test.ts src/i18n/en.ts src/i18n/fi.ts
git commit -m "Drag any inner wall sideways with the Select tool" -m "Co-Authored-By: <model that writes the commit> <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012GMZeZkgK1vSUKeAj32Sfd"
```

(The deletions were staged by `git rm` in Step 5.)

---

### Task 3: End-to-end test and the main spec

**Files:**
- Create: `tests/e2e/walls.spec.ts`
- Modify: `docs/superpowers/specs/2026-12-05-floorplanning-design.md`

**Interfaces:**
- Consumes: the e2e helpers `clickImage`, `createProject`, `moveToImage`, `tool`, `uploadScan` (`tests/e2e/helpers.ts`); the drag from Task 2.
- Produces: nothing new.

- [ ] **Step 1: Write the e2e test**

Create `tests/e2e/walls.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test'
import { clickImage, createProject, moveToImage, tool, uploadScan } from './helpers.ts'

/** Square metres from an area text such as "40.4 m²" (English). */
const squareMetres = (text: string): number => Number(text.replace(/\s*m²$/, ''))

/** The area of the room at a pixel of the scan, read from the panel after selecting it. */
async function roomArea(page: Page, x: number, y: number): Promise<number> {
  await tool(page, 'Select').click()
  await clickImage(page, x, y)
  const area = page.locator('output[aria-label="Area"]')
  await expect(area).toHaveText(/^\d+\.\d\sm²$/)
  return squareMetres((await area.textContent()) ?? '')
}

test('drags an inner wall sideways, and the rooms in the plan follow', async ({ page }) => {
  await createProject(page, 'Drag walls')
  await uploadScan(page, 'synthetic-plan.png')
  await expect(page.getByTestId('backdrop')).toBeVisible()

  // Set the scale from the dimension line, which stands for 10 000 mm: 10 mm per pixel.
  await clickImage(page, 100, 60)
  await clickImage(page, 1100, 60)
  await page.getByLabel('Length (mm)').fill('10000')
  await page.getByRole('button', { name: 'Use this length' }).click()

  // Outer walls 9000 × 5000 mm, and a partition at x = 600 px (4500 mm from the left wall).
  await tool(page, 'Rectangle').click()
  await moveToImage(page, 150, 150)
  await page.mouse.down()
  await moveToImage(page, 600, 400)
  await moveToImage(page, 1050, 650)
  await page.mouse.up()
  await page.getByLabel('Wall type').selectOption('partition')
  await tool(page, 'Wall').click()
  await clickImage(page, 600, 150)
  await clickImage(page, 600, 650)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // A plan with a room on each side of the partition.
  await page.getByRole('button', { name: 'New plan', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'New plan' })
  await dialog.getByLabel('Start from').selectOption({ label: 'The structure only' })
  await dialog.getByRole('button', { name: 'Create plan' }).click()
  await expect(dialog).toBeHidden()
  await tool(page, 'Room').click()
  await clickImage(page, 375, 400)
  await clickImage(page, 825, 400)
  await expect(page.getByTestId('room')).toHaveCount(2)
  // About 4300 × 4700 mm and 3300 × 4700 mm inside the 300 mm outer walls and the 100 mm
  // partition. The scale comes from clicks, so the areas vary by a little between browsers.
  const leftBefore = await roomArea(page, 375, 400)
  const rightBefore = await roomArea(page, 825, 400)
  expect(leftBefore).toBeGreaterThan(19.5)
  expect(leftBefore).toBeLessThan(21)

  // In the Structure tab, drag the partition 100 px (1000 mm) to the right.
  await page.getByRole('tab', { name: 'Structure' }).click()
  await tool(page, 'Select').click()
  await moveToImage(page, 600, 400)
  await page.mouse.down()
  await moveToImage(page, 650, 400)
  await moveToImage(page, 700, 400)
  await page.mouse.up()
  await expect(page.getByTestId('wall')).toHaveCount(5)

  // The plan's rooms followed: about 1000 × 4700 mm (4.7 m²) moved from right to left.
  await page.getByRole('tab', { name: 'Plan A' }).click()
  const gained = (await roomArea(page, 375, 400)) - leftBefore
  const lost = rightBefore - (await roomArea(page, 900, 400))
  expect(gained).toBeGreaterThan(4.4)
  expect(gained).toBeLessThan(5)
  expect(Math.abs(gained - lost)).toBeLessThanOrEqual(0.2)
})
```

The scale is set from clicks, so exact areas differ by about 0.1 m² between browsers; the test checks how much area moves from one room to the other (1000 × 4700 mm = 4.7 m²) instead of exact values.

- [ ] **Step 2: Run it**

Make sure no old preview server runs on port 4173, then run: `npx playwright test tests/e2e/walls.spec.ts`
Expected: 3 passed (Chromium, Firefox, WebKit).

- [ ] **Step 3: Note the feature in the main spec**

In `docs/superpowers/specs/2026-12-05-floorplanning-design.md`, §7, after the bullet that starts `   - *Rectangle tool:* drag to create four walls at once.`, add:

```markdown
   - *Moving inner walls:* drag an inner wall sideways with the Select tool;
     attached walls stretch and rooms follow (see
     `2026-12-06-drag-inner-walls-design.md`).
```

- [ ] **Step 4: Run all checks and commit**

Run: `npm run format && npm run lint && npm run typecheck && npm test && npm run check:files`, then `npx playwright test` (no old preview server on port 4173).
Expected: all green; 24 e2e tests pass.

```bash
git add tests/e2e/walls.spec.ts docs/superpowers/specs/2026-12-05-floorplanning-design.md
git commit -m "Test dragging inner walls end to end" -m "Co-Authored-By: <model that writes the commit> <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012GMZeZkgK1vSUKeAj32Sfd"
```
