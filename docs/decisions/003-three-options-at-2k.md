# 003. Three render options at 2K, shown as each one finishes

## Decision

One click on Generate asks the image model (Nano Banana 3, Google's program that makes pictures) for three different designs at 2K (about 2,000 pixels on the long side), and each picture appears in its own tile the moment it is ready.

## Why this came up

The visualizer used to return one picture at the model's default size, roughly 1,000 pixels. Two problems followed. One picture is a coin flip: if it missed, the only move was to click again and wait again. And 1,000 pixels looks soft on a slide or a printout, which is where a developer or a homeowner would actually use it.

If we got this wrong we would either spend three times the money for pictures nobody compares, or keep a tool that feels like a slot machine.

## Options

1. **Keep one picture, raise it to 2K.** Cheapest. Still a coin flip.
2. **Three pictures in one request, shown together when all are done.** One call to manage. But the screen sits empty until the slowest picture finishes, and one failure can sink all three.
3. **Three separate requests, each tile filling in as its picture arrives.** The first picture shows up as early as possible, and one failure does not hurt the other two. It needs more care on screen: three things can now arrive late, out of order, or after the person has moved on.

## What we chose and why

Option 3, at 2K. It was a joint call: Claude proposed it in the Phase 2 plan and Tarik approved the plan.

- The second and third requests carry one extra sentence asking for "a clearly different design from the others (different massing, materials or roofline)", so the three are worth comparing.
- Photos going in are shrunk to at most 2,048 pixels on the long side before upload, so a phone photo does not fail on size.
- Each run gets a number, like a ticket. A picture that arrives carrying an old ticket is thrown away. A review during the build found why this matters: without it, closing the visualizer mid-run and starting again on a different site let the first site's pictures land in the second site's tiles, and unlocked the Generate button for another paid batch.
- A tile that fails says why in a plain sentence and the other two carry on.

## What we gave up

- Each click costs three images instead of one. Our working estimate is about a dime per image, so about thirty cents per click. That figure is an estimate and has not been checked against a Google bill.
- 2K pictures take longer to make than 1K ones. We have not measured how much longer.
- The three designs differ only because one sentence asks them to. Nothing guarantees they will differ in a useful way.
- More moving parts on screen means more ways to be wrong. Two review rounds went to late-arrival bugs alone.

## How we'll know if this was right

- People pick an option and move on to refine it, more often than they press Generate a second time. The app does not measure this yet.
- All three pictures come back within about a minute on a normal run.
- The Google bill for a day of real use matches the per-image estimate within reason.
- Checked in a browser against the live backend on 2026-12-10, three runs: tiles filled one at a time (for example at 20, 29 and 32 seconds), every run finished inside 35 seconds, and the pictures were true 2K (2720 by 1530 pixels on one run). Checked by automated tests only: one failure leaves the others alone, and an old run cannot write into a new one.
- Found in the same check: a map-view capture of a street map with no painted area did not produce a building. The model redrew the map as an aerial photograph, labels and all. Three convincing pictures is not the same as three useful ones.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
