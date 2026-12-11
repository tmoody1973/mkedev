# 004. A daily cap on images, and sign-in to use the visualizer

## Decision

A person must be signed in to make an image, each person can make 30 images a day, everyone together can make 300 a day, and the count resets at midnight Central time.

## Why this came up

Every image costs real money, charged to one Google account. Before this change the image function on the backend (the server side of the app, which stores data and calls Google) accepted requests from anyone, signed in or not, with no limit. Phase 2 then tripled the cost of a click by making three pictures at once (see decision 003).

If we got this wrong, one script pointed at the site, or one enthusiastic visitor, could empty the account overnight. That has happened to this project once already for a different reason: on 2026-12-09 chat went down because the prepaid credit ran out.

## Options

1. **No cap. Watch the bill.** Zero work. The first sign of trouble is an empty account.
2. **Count after the fact.** Make the image, then add one to the person's total, and refuse once the total is too high. Simple. But three requests fired at the same moment all see the old total and all get through, so the limit leaks exactly when it matters.
3. **Reserve, then release.** Before calling Google, take one slot from the person's daily allowance and one from the shared allowance in a single step that cannot be interleaved with another request. If Google then fails, give both slots back. More code, and a small risk that a slot is not returned.

## What we chose and why

Option 3. It was a joint call: Claude proposed it in the Phase 2 plan and Tarik approved the plan.

- **Sign-in first.** A signed-out request is refused with "Please sign in to use the visualizer." before anything is counted or spent.
- **30 per person, 300 for everyone.** At three images a click that is ten clicks a day each. At the estimated dime per image, the worst day costs about thirty dollars. The numbers live in one place in the code and are easy to change.
- **Midnight Central.** The day is counted in Milwaukee's time zone, so "today" means what a Milwaukee user thinks it means.
- **Failures do not count.** If Google refuses or errors, the slot is returned, so a bad afternoon at Google does not burn someone's allowance.
- **The person can see it.** Next to the Generate button: "12 of 30 images used today".
- **Refine counts too.** Changing a picture by typing an instruction makes a new image, so it takes a slot.

The refusal sentences are "You've reached today's limit of 30 images. It resets at midnight Central time." and "The visualizer has reached its daily limit for everyone. It resets at midnight Central time."

## What we gave up

- Visitors can no longer try the visualizer without an account. For a portfolio demo that is real friction.
- One heavy user, or a few, can use up the shared 300 and lock everyone else out until midnight.
- The cap covers images only. While building this we found six older backend functions for searching the zoning documents that still accept calls from anyone and still spend Google credit. They are not fixed by this decision.
- Known rough edges, parked for the final review rather than fixed yet: a request that straddles midnight may return its slot to the wrong day, and if returning a slot itself fails, that failure can hide Google's original error.

## How we'll know if this was right

- A signed-out request is refused. Checked against the live backend on 2026-12-10: both the generate and refine functions answered "Please sign in to use the visualizer."
- A signed-in person's count goes up by one per image and the line on screen matches. Checked in a browser on 2026-12-10: the line read 0, then 4 after three options and one refine, then 7 after three more.
- The 31st image in a day is refused with the limit sentence. Proven by automated tests only. Nobody has made 31 real images to see it.
- No day's Google bill for images exceeds roughly thirty dollars.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
