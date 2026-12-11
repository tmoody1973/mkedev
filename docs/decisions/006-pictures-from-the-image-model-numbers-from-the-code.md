# 006. Pictures come from the image model, numbers come from the zoning code

## Decision

The visualizer looks up a district's height, storey and setback limits from Milwaukee's zoning code and shows them with their source, and it never presents a number the image model made up.

## Why this came up

Tarik asked how a real estate developer or a homeowner would actually use the visualizer, and whether the model could keep up with them. Tracing that question through the code turned up a gap. The visualizer only ever received a district's short name, such as "LB2". The limits that name stands for, how tall, how many storeys, how far back from the lot line, were never fetched. So the instruction sent to the image model never mentioned a height limit, the side panel showed only the code, and the planned "does this fit the zoning?" card would never have appeared, because it only runs when it has numbers to compare against.

Underneath is a plain fact about the tool: an image model is an illustrator, not a surveyor. It draws a convincing four-storey building. It does not measure anything, and it will happily draw six storeys where four are allowed.

If we got this wrong, the tool would either stay a pretty-picture machine with no tie to what is legal, or worse, show confident numbers with nothing behind them.

## Options

1. **Look the limits up from the zoning code when needed, and remember them.** The app already has the code loaded in a searchable document library. Ask the reasoning model (Gemini 4 Neon) to read the limits for one district out of it, keep the answer per district so each is asked once, and show where it came from. Cost: one paid question per district, and the answer is a model's reading of a legal document, so it can be wrong.
2. **Type the limits in by hand for every district.** Most accurate on day one. Milwaukee has dozens of districts, the code changes, and a hand-built table goes stale quietly.
3. **Leave it out and label the tool "illustration only".** Honest and free. It gives up the one thing that makes this more than a generic image generator.

## What we chose and why

Option 1. Claude made this call during the build and told Tarik it was going ahead unless he objected. Tarik had not explicitly confirmed it at the time of writing, and can overrule it.

- **Missing beats guessed.** The question tells the model to leave a value empty, and not to guess, for anything the code does not give for that district. Values outside a sane range are dropped. Setbacks are shown only when front, side and rear are all present.
- **Asked once per district.** The answer is saved. A district the code says nothing about is not asked again for a day.
- **Sign-in required, and only short district names are accepted**, so the lookup cannot be used to send arbitrary text to a paid model.
- **Shown with its source and a caution:** "From the Milwaukee zoning code (Chapter 295)... Check with the city before relying on these numbers."
- **The fit card stays modest.** It reports an estimate of storeys in the picture and whether that looks within the limit, under the fixed line "A conceptual read of this picture, not a zoning decision."

## What we gave up

- The numbers are a model's reading of the code, not a planner's. A wrong number that is saved stays wrong for every later visitor until someone clears it.
- Real zoning has exceptions, overlays and bonuses that a four-number summary cannot hold.
- It adds a paid call and a moment of waiting the first time each district is opened.
- The picture and the numbers can disagree, and the picture is the more persuasive of the two.

## How we'll know if this was right

- For five districts checked by hand against the published code, the stored numbers match. Not done at the time of writing.
- The fit card appears for a parcel in a district with a height limit, and does not appear where the code gives none.
- Nobody reports a limit shown by the app that the code does not contain.
- First real run, 2026-12-10, district LB3: the lookup returned setbacks of 0, 0 and 0 feet and no height limit, with the source and caution shown. It took about 70 seconds the first time and was instant the second. Nobody has yet checked those numbers against the published code, and the answer is now saved.
- Same day, the fit card on a real picture answered "Can't tell" for storeys, height and setbacks, and explained that the picture was an aerial view with no proposed building in it. That was the correct answer for that picture. The card has not yet been seen judging a picture that does show a building.

## What actually happened

<!-- Tarik fills this in later, in his own words -->
