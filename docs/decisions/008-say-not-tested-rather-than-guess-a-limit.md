# 008: Say "not tested" rather than guess a limit

**Date:** 2026-12-11

## Decision

Where a zoning rule depends on conditions (corner lot or not, what the neighbours have, which side of the lot), the site study leaves the number blank, shows the rule's own words beside the table, and marks the row "Not tested, see note".

## Why this came up

The site study checks a building block against height, floor area ratio (floor space divided by lot size), lot coverage and setbacks (the gap a building must keep from each lot line). We drafted limits for Milwaukee's 20 most common districts from the city's zoning code. Most rules turned out not to be single numbers. In RT4, a common residential district, lot coverage is 70% on an interior lot and 85% on a corner lot, and the front setback is "the average of nearby buildings". Only 24 of 140 possible numbers could be written down without choosing a case. If the tool picks the wrong case, a developer either drops a workable site or chases one that fails at the permit desk.

## Options

1. **Blank plus the rule's words.** Never states a wrong limit. Cost: the tool misses real problems. A block covering 100% of an RT4 lot was flagged only for height.
2. **Base number plus a "conditions apply" flag.** Catches the common case. Cost: it will sometimes say "over limit" on a building that is legal, for example on a corner lot.
3. **Ask an AI model for the limit on each lot.** Could read the conditions. Cost: an unchecked answer presented next to checked arithmetic, and a paid call on every study.

## What we chose and why

Option 1, with the wording changed after a browser test. The first version said "No limit on record", which reads as "you are fine". It now says "Not tested, see note" and the note sits above the table. Claude made the call during the build; the reviewer agreed it was safe to ship behind the switch; Tarik has option 2 in front of him as the next step.

We also ruled out option 3 for now, and ruled that notes quote the code instead of working out a figure. An early draft turned "an additional 15%" into "45%", which was one reading of an ambiguous sentence.

## What we gave up

Usefulness on residential lots. On most of them the tool tests height and little else, and the faint "what zoning allows" outline runs to the lot line because blank setbacks count as zero.

## How we'll know if this was right

Tarik tries five residential lots he knows. If the "Not tested" rows send him to the note and the note answers the question, it holds. If he finds himself ignoring the rows, option 2 is the fix. Separately: no draft row has been checked by a person, and the PDFs have not been compared with the city's current code.

## What actually happened

