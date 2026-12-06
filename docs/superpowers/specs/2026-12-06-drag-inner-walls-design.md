# Dragging inner walls: design

- **Date:** 2026-12-06
- **Status:** Approved in brainstorming (client feedback after M3), pending implementation plan
- **Replaces:** M3 decision 16 ("Sliding a dividing wall") in
  `docs/superpowers/plans/2026-12-06-m3-furnish.md`. The main design
  (`2026-12-05-floorplanning-design.md`) still applies; this extends its §7 (editor).

## 1. Why

Adjusting a layout means moving inner walls. Today only a narrow case works: a partition whose two
ends rest on other walls, with nothing attached to it, sliding no further than the walls it rests
on. Everything else means deleting walls and rooms and drawing them again. The client named three
problems:

- **It works on too few walls.** Load-bearing walls, walls with other walls attached, and walls in
  a corner or a rectangle do not move.
- **It stops too early.** The wall stops at the end of the wall it slides along instead of
  extending it.
- **Rooms break.** Rooms that do not follow have to be deleted and drawn again.

## 2. Behaviour

### 2.1 Which walls drag

Every **inner wall** (kind partition or load-bearing) that the open tab can edit: structure walls
in the Structure tab, a plan's own walls in that plan's tab. Exterior walls do not drag. Walls do
not drag while **Show walls** is off.

With the Select tool, press on the wall and drag. The wall moves **sideways only** (along its
normal) and keeps its direction; the part of the pointer's movement along the wall is ignored.
Shift+press still only toggles the selection. Doors and windows on the wall still slide along it
as before when pressed directly. One drag is one undo step, previewed live.

A **straight run** of inner walls joined end to end (same line, shared ends) moves together, as
one wall. A wall drawn as a chain of clicks along a straight line therefore drags as a whole.

### 2.2 Attachments

Two walls are **attached** when an end of one touches the other: at a **corner** (shared end) or
at a **T** (one wall's end on the other's centre line, between its ends). Touching means within
1 mm. Demolished walls do not count.

When the run moves, everything attached stays attached:

1. **Free end** of the run (nothing attached): moves with the run.
2. **End on another wall's middle (T):** slides along that wall. If it passes that wall's end and
   that end is free, the wall **extends** to follow. If something is attached at that end, or the
   wall cannot change (below), the drag stops at the end.
3. **End at a corner:** the other walls' ends at the corner move with it; those walls **stretch or
   shrink** along their own line, keeping their far end. A rectangle side therefore resizes the
   rectangle: its two neighbours stretch.
4. **Walls ending on the run's middle (T):** stretch or shrink along their own line to stay on it.

Only **stretchable** walls change length: inner walls the tab can edit. **Exterior walls never
change**, and in a plan tab neither do the structure's walls (they are locked there). The run may
slide along them (rule 2) but stops at their ends. If a wall that cannot stretch would have to
(rules 3 and 4), the run cannot move at all.

The run also cannot move when an end's attachments pull it in different directions (for example
a corner where two walls meet at an angle and both would have to stretch), or when a wall
continues the run in a straight line but cannot move with it.

### 2.3 Limits

The drag stops, at the last position that works, before:

- a moved or stretched wall gets shorter than 10 mm or turns around;
- a door or window no longer fits on its wall;
- another wall attached to a stretched wall's middle would be left off its end;
- the run's face would cross the face of a wall lying alongside it (parallel and overlapping it
  along its length); judged over the whole drag, so it never passes through such a wall, and a
  wall it already overlaps does not hold it;
- a room would be squeezed to nothing or turn inside out.

The wall never jumps back while the pointer keeps moving past a limit; it waits at the limit.

### 2.4 Rooms follow

While dragging, each room corner on a face of a moved wall moves to that face's new position,
sliding along the room's other edge at that corner (the edge that does not run along the face).
This covers:

- rooms on both sides of the run;
- rooms beside attached walls: their corners at the run slide along the stretched walls' faces;
- rooms wrapping around the outside of a corner: a face counts up to half the thickness of the
  walls attached at its ends past the wall's end, counting the walls that stand in that plan.

Room areas and apartment totals update live. Rooms made with the Room tool, or drawn by clicking
corners that snapped onto wall faces, follow; a corner not on a wall face stays where it is, and
**Refit** fixes such a room afterwards.

In a plan tab the plan's rooms follow. In the Structure tab rooms follow in every plan where the
moved walls stand.

### 2.5 Doors and windows

- Openings in the run move with it (sideways), keeping their place along the wall.
- Openings in stretched or extended walls stay where they are, also when the wall's start point is
  the end that moves.
- Entrance doors stay entrances.

### 2.6 Structure and plans

- **Structure tab:** dragging structure walls also stretches each plan's own walls attached to
  them (rules 3 and 4), in every plan where those walls stand, and moves that plan's own openings
  on changed walls. If a plan's own wall would have to stretch but cannot, the structure wall
  cannot move. Where the dragged walls are demolished in a plan, that plan's rooms and its own
  walls attached to them stay as they are; its openings on stretched structure walls still keep
  their place, and its walls attached to those still hold.
- **Plan tab:** only the plan's own walls move or stretch; structure walls are fixed rails.

### 2.7 Hint

While dragging: "Drag to move the wall sideways. Walls attached to it stretch, and the rooms beside
it follow." / "Siirrä seinää sivusuunnassa vetämällä. Siihen liittyvät seinät venyvät, ja viereiset
huoneet seuraavat."

## 3. Design

### 3.1 Model (`src/model/dragWall.ts`, replacing `slideWall.ts`)

- `wallDrag(project, layer, wallId): { normal: Point } | null` — the direction a wall drags in
  (its unit left normal), or null when it cannot be dragged at all (not an inner wall the tab can
  edit, or no shift of 1 mm either way works).
- `dragWall(project, layer, wallId, shift): ModelResult` — the project after moving the wall's run
  `shift` mm along the normal, or a failure when that shift breaks a rule or a limit.
- `furthestShift(project, layer, wallId, from, to): number` — the whole-millimetre shift nearest
  `to`, between `from` (known to work) and `to`, that works. The Select tool uses it to wait at a
  limit instead of jumping back.

Every point that moves does so along a straight line, by an amount proportional to the shift: a
free end along the normal; an end that slides along a wall (its own or another's) by
`direction × shift / (normal · direction)`. So a drag is computed from the original project for
any shift, and checked afterwards. Checks
look only at walls whose bounding boxes meet the moved walls, a plan re-checks only pairs with
its own walls, and a drag held at a limit costs two checks per pointer move.

Steps for one layer (the open tab):

1. **Run:** the dragged wall plus inner, editable walls collinear with it and joined end to end.
2. **Nodes:** each distinct end point of the run's walls. For each node, the attached walls not in
   the run: walls with an end there (corner partners) and walls whose middle it rests on (hosts).
   Their lines must all be the same line (else the run is stuck); that line gives the node's
   direction of travel. No attachments: travel along the normal.
3. **Dependents:** walls not in the run with an end on a run wall's middle; each end moves to
   where its own line meets the run's moved line.
4. **Apply:** move nodes, partners' ends and dependents' ends; extend a host past its free end when
   a node passes it; round to whole millimetres.
5. **Openings:** keep each opening's position along its wall:
   `offset' = offset + (a − a') · direction`.
6. **Check** the limits of §2.3 for every changed wall.
7. **Rooms:** move room corners on the faces of the run's walls (§2.4).

Structure-tab drags then repeat steps 2–7 for each plan's own walls attached to the moved
structure walls, with the plan's rooms.

### 3.2 Select tool

Pressing an inner wall starts a wall drag when `wallDrag` is non-null (as `slideRange` did). On
each move past the drag threshold, the target shift is the pointer's offset along the normal; the
tool previews `furthestShift(…, current, target)` and remembers it. Releasing applies the last
shift if it is not zero.

### 3.3 Testing

Unit tests for the model use worked examples (millimetres, centre lines, 100 mm partitions):

- the M3 divided box (outer walls 4000 × 3000, partition at x = 2000): its slide tests still pass;
- a branch wall ending on the dragged partition stretches with it;
- a partition-walled rectangle inside the box: dragging one side resizes it, and the rooms inside
  and around follow;
- a partition resting on a free-ended inner wall extends it; on a joined end it stops;
- exterior walls and locked structure walls act as rails and block stretching;
- openings on stretched walls stay in place, also when the moving end is the wall's start;
- a straight run of two walls drags together;
- Structure-tab drags stretch plans' own walls and move their rooms;
- limits: shortest length, openings, attached walls, rooms; `furthestShift` waits at them.

Select tool tests cover starting, previewing, waiting at a limit, and committing a drag. One e2e
test drags a structure partition and checks that a plan's room areas change.

## 4. Out of scope

- Dragging exterior walls.
- Rooms following a wall end dragged by its **end handle** (rooms still keep their outlines there).
- Snapping a dragged wall to other walls or to the scan.
