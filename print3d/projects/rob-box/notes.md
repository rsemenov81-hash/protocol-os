# rob-box: Vitae Lab kit box for Rob

Brief opened 2026-12-02. Status: **Gate 1 approved 2026-12-02; Roman said "start printing"; slice + print to run on the Mac**.

## Request (Roman, 2026-12-02)
"design box similar to Jamals, should say Rob, has 4 3ml vials, 2 for 10 ml vials, one pen injector, space for
syringes and for alcohol pads. use the filament we have left in printer for colors" ... "whatever colors we have
left. give me few options".

## Reference: Jamal's box (session 2026-11-27, ~/print3d/projects/jamal-box on the Mac, not in this repo)
Layout C Pencil 220 x 69 x 58, Stone & Red. Shell copied from Sean's: 3.2 walls, 2.4 floor, frame + "Emerge" fin
relief panels on all four sides, 12 mm magnet cap lid with locating lip, 4 corner magnet posts, lid art inlaid flush
1.0 deep (Vitae Lab logo + spaced name + underline), seam pinstripe. Contents: 6 syringes, pen 160 x 18, 12 pads on
edge, 3 x 3 mL. Sliced 270 g / 7 h 16 min (body 190 g + lid 61 g in single-colour CLI slices).

## Sizes
- Pen 160 x 18 (as Jamal's); **ASSUMED no pocket clip** (a clip needs ~4 mm more). Channel 165 x 19.6, pen top 1 mm
  under the lip, 24 mm finger notch.
- 3 mL vial 17 x 41 with flip-off cap (Wheaton/Kimble, checked for Jamal). Wells 18.0, base at z 13, tops 6 mm proud.
- 10 mL vial: **ASSUMED 24.5 x 53 with flip-off cap** (glass 10 mL serum vials are 24-24.5 wide, ~50 tall). Wells
  25.6 to the floor; top at z 55.5 under a 57.6 lid ceiling (2.1 mm spare). This is why the body is 48 tall (Jamal's 46).
- Pads: **ASSUMED 51 x 51 x 1.8, 12 on edge** (as Jamal's/Sean's). Slot 23.1 x 54, 2.9 mm off the back wall so the
  lid lip clears them.
- Syringes: **ASSUMED 1 mL, 135 mm with cap**, 6 in a 141 x 31 trough (2 across x 3 high).
- Magnets: pockets 6.2 x 2.2 for the 6 x 2 magnets on order (100). If the 6 x 3 ones from Jamal's box are used
  instead, set MAG_H = 3.1.

## Design (model.py)
Outside 172.4 x 103.2 x 48 body, 60 closed. Interior rows front to back: syringe trough (31) + spare cell with raised
floor; pen channel (19.6) on a solid cradle; back row (43): pad slot + needle cell (raised floor z 22) + 2 x 10 mL +
2 x 2 grid of 3 mL. Dividers and fills stop 3 mm under the rim for the lid lip. Bottom chamfer 0.4.
Lid art: logo traced from jamal/assets/vitae-logo.png (cream = VL + "Vitae Lab", teal = helix), "R O B" in FreeSerif
22 mm caps (+0.08 offset so hairlines stay > 0.45 mm), underline 1.0 wide. Built with manifold3d (the fin relief is a
height field, so no STEP).
Parts (parts/ assembled, plate/ print pose): body-frame (or body-shell + body-tray for two-colour bodies),
body-panels, lid-main, lid-art (letters, name, pinstripe, lip), lid-accent (helix, underline).
Print pose: body upright; lid top face down, 15 mm in front of the body.

## Checks (2026-12-02)
- fitcheck.py: pen, syringes, pads, 3 mL, 10 mL vs body and closed lid all 0.000 mm3; lid vs body 0.000.
- check.py: every part watertight; body overhang = window ceilings (filled by the fin panels) + bottom chamfer.
- estimate.py (slice model: 4 walls, 15 % infill, 5 top / 3 bottom): frame 205 g, panels 18, lid 58, letters 5,
  accent 0.2 -> ~286 g + ~10 g prime tower/brim. Split body: shell 94 g + tray 142 g. Matches Jamal's sliced
  numbers (body 190, lid 61), so expect ~8 h.

## Colours (H3C Workshop dashboard read 2026-12-02, minus Jamal's box, which the dashboard still shows as printing
## with its grams not subtracted: red 187, ash 77, charcoal 7)
Loaded: T1 Palette black 60, T2 Orange 291, T3 Marine 122, T4 Ivory 173, T5 Cyan 186, T6 Charcoal 39, T7 Ash 69,
T8 empty, T9 Red 116.
1. Navy & Orange: frame Orange 205/291, fins + lid Marine 76/122, letters Ivory 5, accent Orange. Safe.
2. Vitae Ocean: shell Cyan 94/186, tray Ivory 142 + letters 5 = 147/173, fins + lid Marine 76/122, accent Cyan.
   Ivory left ~26 g.
3. Coral Reef: frame Orange 205/291, fins + lid Cyan 76/186, letters Charcoal 5/39, accent Orange. Safe.
4. Stone & Red: shell Red 94/116, tray Ivory 142/173, fins Charcoal 18 + letters 5 = 23/39, lid Ash 58/69, accent
   Red. Red and grey within ~20 g: weigh those spools before choosing it.

## 2026-12-02: Roman picked "4" (Stone & Red)
final.py writes final/*.stl (print pose) per filament, all Bambu PLA Matte:
| part | filament | tool | est. g |
|---|---|---|---|
| body-red (outer shell: walls, floor) | Scarlet Red | 9 | 94 |
| lid-red (helix, underline) | Scarlet Red | 9 | 0.2 |
| body-ivory (inner tray: dividers, cradle, vial block, posts) | Ivory White | 4 | 142 |
| body-charcoal (fin panels) | Charcoal | 6 | 18 |
| lid-charcoal (VL, Vitae Lab, R O B, pinstripe, lip) | Charcoal | 6 | 5 |
| lid-ash (lid) | Ash Gray | 7 | 58 |
Stock (dashboard minus Jamal's box): red 116, ivory 173, charcoal 39, ash 69. Red (~94 + brim + tower share) and ash
(~58 + tower share) leave ~10-20 g: read the AMS gauge or weigh those two spools before slicing; stop if the slice
shows less than 10 g spare on either.
Tried moving the floor's top 0.6 mm into the tray so compartment floors show ivory: red only dropped 1 g and ivory rose
to 165 g (of 173), so reverted. Compartment floors stay red (like Jamal's red interior).

## Print plan (step 6, for the Mac session)
- Plate: Textured PEI (or SuperTack if it has arrived: better grip for a 172 mm part). Body upright; lid top face down,
  15 mm in front of the body (plate/ and final/ are already in that pose). 5 mm outer brim.
- Process: `0.20mm Standard @BBL H3C`, wall_loops 4, sparse infill 15 %, no supports (only overhangs are the window
  ceilings over the fin panels, max 1.5 mm, and the 0.4 bottom chamfer). Prime tower on.
- Import all six final/*.stl as one object with multiple parts; assign filaments per the table; slice in the app
  (the CLI would arrange them apart). Run the plate check (pieces: body, lid, tower).
- After the print: glue 8 magnets (6 x 2) into the corner pockets, matching polarity lid to body.

## Gate 1 (2026-12-02)
Roman: "approved, 10 ml - same as jamal's. start printing". Jamal's box had no 10 mL vials; the 10 mL vials are the
ones Sean's box (same shell family, 46 mm body) already holds, so they are no taller than ~54 mm. Rob's wells take
up to 24.5 x 55 (well 25.6 to the floor, lid ceiling 57.6), so no change. Still ASSUMED: pads 51 x 51, no pen clip,
135 mm syringes (Jamal's fit check will settle them).
Gate 2: "start printing" is the go for this one job, provided the Mac session sees the printer idle, an empty plate
on the camera, and red/ivory/charcoal/ash on tools 9/4/6/7, and the slice leaves >= 10 g spare on red and ash.
Anything else: stop and ask Roman.
