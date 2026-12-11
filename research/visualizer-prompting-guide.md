# MKEdev Site Visualizer — Prompting Guide

How to write better prompts for the AI Site Visualizer. MKEdev automatically adds your parcel's zoning rules, lot dimensions, setbacks, and neighborhood context — you just describe what you want to see.

---

## How It Works

1. **Capture** a site image (map screenshot or street view)
2. **Paint** the area you want to change
3. **Write** a prompt describing your vision
4. **Generate** — AI creates a photorealistic rendering that respects zoning

The AI already knows:
- Your parcel's zoning district, height limits, and setbacks
- Lot size and dimensions
- Neighborhood context
- Milwaukee street widths and building scale

**Your prompt should focus on what you want to see, not the rules.** The rules are handled for you.

---

## Quick Start — Prompt Templates

**Simplest format:**
```
[Building type] with [key features]
```

**Better format:**
```
[Building type], [height/stories], [materials], [style], [ground floor use]
```

**Best format:**
```
[Building type], [stories], [materials/facade], [architectural style], [ground floor], [landscape/streetscape details]
```

---

## Beginner Prompts

For residents, community members, and anyone new to architecture. Use everyday words. Keep it short.

### Residential

```
Modern house with large windows and a front porch
```

```
Apartment building, 3 stories, brick, with balconies
```

```
Row of townhomes with front yards and a tree-lined sidewalk
```

```
Cozy duplex with a small garden and covered parking
```

### Commercial

```
Small restaurant with outdoor seating and large windows
```

```
Corner coffee shop with brick exterior and a patio
```

```
Neighborhood grocery store with a welcoming entrance
```

### Mixed-Use

```
Building with shops on the bottom and apartments on top, 4 stories
```

```
Small mixed-use building with a cafe on the first floor
```

### Public Space

```
Community park with walking paths, benches, and shade trees
```

```
Urban garden with raised beds and a small gathering area
```

```
Playground with shade structures and seating for parents
```

### Tips for Beginners

- **Short is fine.** "Modern townhomes" works. The AI fills in the rest using your parcel's zoning.
- **Use the suggestion chips.** Tap "Modern townhomes" or "Green space" for one-click prompts.
- **Describe feelings.** "Welcoming," "cozy," "bright" help the AI pick the right style.
- **Don't worry about zoning rules.** MKEdev adds height limits, setbacks, and lot coverage automatically.

---

## Planner Prompts

For urban planners, developers, policy makers, and ACRE graduates. Use planning terminology. Be specific about use, scale, and context.

### Residential Development

```
4-story multi-family residential, ground-floor live-work units, residential above, private balconies, shared courtyard, street trees
```

```
Affordable housing complex, 3-story walk-up, community room on ground floor, accessible entrances, parking in rear, matches neighborhood scale
```

```
Infill single-family homes, 2.5 stories, narrow lot design, front porches, detached garages accessed from alley, consistent with Harambee neighborhood character
```

### Commercial / Retail

```
Ground-floor retail with transparent storefront, active street frontage, outdoor dining, pedestrian-scale signage, awnings
```

```
Neighborhood commercial building, 2 stories, office above retail, brick facade, corner entrance, consistent with Bay View commercial corridor
```

### Mixed-Use Development

```
Mixed-use mid-rise, 5 stories, ground-floor retail with large windows, residential units floors 2-5, step-back at 4th floor, rooftop terrace, street trees and bike parking
```

```
Transit-oriented development, 6 stories, ground-level commercial, residential above, structured parking behind, plaza facing bus stop, energy-efficient design
```

### Adaptive Reuse

```
Historic warehouse conversion to creative office, original brick preserved, new large window openings, rooftop addition set back from facade, ground-floor brewery
```

```
Former industrial building converted to artist lofts, original structure exposed, new glass curtain wall addition, public gallery on ground floor
```

### Public Realm / Infrastructure

```
Complete street redesign with protected bike lanes, wide sidewalks, street trees at 30ft spacing, outdoor dining zones, transit shelter
```

```
Public plaza, flexible seating, central water feature, shade trees, adjacent to ground-floor retail, programmable event space
```

### Tips for Planners

- **Name the neighborhood.** "Consistent with Walker's Point character" or "Matches Bronzeville corridor" helps the AI match context.
- **Specify ground floor uses.** "Ground-floor retail" vs. "ground-floor residential" produces very different results.
- **Include public realm.** Street trees, bike lanes, sidewalk width, and plaza elements make renders more realistic.
- **Use setback language.** "Step-back at 4th floor" and "setback from property line" are understood by the AI.
- **Reference zoning terms.** The AI understands FAR, lot coverage, TOD, TIF, overlay zones, and Milwaukee zoning districts.

---

## Architect Prompts

For architects, designers, and advanced users. Full control over style, materials, lighting, and composition.

### Residential

```
Contemporary single-family residence, cedar siding with floor-to-ceiling glazing, cantilevered upper floor, exposed steel beams, flat green roof, natural wood grain, landscaped front yard, golden hour lighting, street-level perspective
```

```
Mid-rise residential, 6 stories, modular facade with alternating recessed balconies, fiber cement panels and wood accents, green roof terrace, landscaped podium courtyard, ground-floor amenity space with transparent facade
```

### Commercial

```
Contemporary office building, curtain wall with anodized aluminum solar fins, double-height ground floor lobby, green wall in atrium, weathering steel accent panels, LED architectural lighting, blue hour twilight
```

```
Retail pavilion, minimalist steel frame, floor-to-ceiling glass, cantilevered canopy over sidewalk, polished concrete floor visible through glazing, evening lighting with interior glow
```

### Mixed-Use

```
Mixed-use complex, concrete podium with brick cladding at street level, glass and metal residential tower above, terraced setbacks at upper floors, cantilevered balconies with perforated metal railings, public plaza with sculptural seating, golden hour, street-level perspective
```

### Civic / Institutional

```
Community center, mass timber construction with CLT structure exposed, biophilic design, operable clerestory windows, natural ventilation, covered outdoor gathering space, native landscape, Midwest regional modernism
```

### Style References

The AI understands architectural style references:

```
Mixed-use building in the style of Bjarke Ingels Group, playful massing, unexpected angles, green terraces
```

```
Residential tower inspired by Tadao Ando, minimalist concrete, precise geometric volumes, dramatic light and shadow
```

```
Library with parametric facade inspired by Zaha Hadid, flowing organic forms, white polymer cladding
```

### Material Vocabulary

Use specific material terms for better results:

| Term | Effect |
|------|--------|
| Glass curtain wall | Full glass facade with mullions |
| Board-formed concrete | Textured concrete with wood grain pattern |
| Weathering steel (Corten) | Rust-orange patina steel panels |
| Terracotta cladding | Warm clay-colored panels |
| Fiber cement panels | Modern composite siding |
| Cedar siding | Natural wood exterior |
| Anodized aluminum | Metallic accent panels |
| Precast concrete | Smooth manufactured concrete panels |
| Limestone veneer | Natural stone facade |
| Zinc panels | Gray-silver metal cladding |

### Lighting Terms

| Term | Best For |
|------|----------|
| Golden hour | Warm residential exteriors, sunset glow |
| Blue hour / twilight | Urban scenes, evening with interior lights |
| Overcast / soft diffused | Even lighting, material detail |
| Volumetric light | Dramatic interiors, atriums |
| Dramatic side lighting | Sculptural facades, shadow play |

### Tips for Architects

- **Put the building type first.** Words earlier in your prompt carry more weight.
- **Specify materials precisely.** "Board-formed concrete" beats "concrete." "Anodized aluminum fins" beats "metal."
- **Add lighting.** "Golden hour" or "blue hour twilight" dramatically improves photorealism.
- **Include perspective.** "Street-level perspective" or "aerial view" controls the camera angle.
- **Reference render quality.** Adding "photorealistic" or "architectural visualization" pushes quality higher.
- **Use architectural terms.** Cantilevered, fenestration, curtain wall, massing, clerestory, diagrid, exoskeleton — the AI knows them.
- **Stay under 100 words.** Longer prompts dilute focus. Prioritize the 5-6 most important details.

---

## Milwaukee-Specific Prompts

These prompts are designed for common Milwaukee development scenarios.

### Vacant Lot Infill (Common in Harambee, Lindsay Heights, Amani)

```
2.5-story single-family home, front porch, vinyl siding, detached garage in rear, chain-link fence, matches adjacent homes in scale and setback
```

```
Duplex, 2.5 stories, brick and vinyl, separate entrances, off-street parking, matches neighborhood character
```

### Historic Third Ward / Walker's Point Adaptive Reuse

```
Historic cream city brick warehouse converted to residential lofts, original facade preserved, new penthouse addition with glass and steel set back from parcel edge, ground-floor restaurant with large storefront windows
```

### MLK Drive / Bronzeville Corridor

```
Mixed-use building, 4 stories, ground-floor retail with large windows, apartments above, brick and metal panel facade, corner entrance, public art on facade, consistent with Bronzeville cultural corridor
```

### Bay View Commercial Corridor

```
Neighborhood commercial building, 2-3 stories, ground-floor retail, office or residential above, brick facade, traditional storefront proportions, awnings, consistent with KK Avenue character
```

### Downtown / Westown

```
Modern mixed-use tower, 8-12 stories within height limit, glass and steel facade, ground-floor retail and lobby, structured parking wrapped with active uses, pedestrian plaza, connected to riverwalk
```

### Cream City Brick Style

```
New construction referencing Milwaukee cream city brick tradition, 3 stories, light yellow-tan brick, arched window headers, limestone accents, front porch with stone columns
```

---

## What NOT to Write

| Avoid | Why | Instead |
|-------|-----|---------|
| "Beautiful building" | Subjective — AI can't interpret | "Modern building, glass facade, landscaped" |
| "Please create a nice house" | Conversational — AI works better with descriptive tags | "Contemporary house, cedar siding, large windows" |
| "Make it look good" | No useful information | Describe materials, style, lighting |
| "50ft tall, 15ft setback" | MKEdev already injects zoning rules | Describe what you want to see, not the rules |
| "No ugly buildings nearby" | Negative phrasing works poorly | "Matches neighborhood character" |
| Prompts over 150 words | Dilutes focus, key details get lost | Focus on 5-6 most important features |

---

## Prompt Formula Cheat Sheet

### Beginner
```
[Building type] with [features], [mood/feeling]
```
Example: "Apartment building with balconies, welcoming entrance, tree-lined street"

### Planner
```
[Use type], [stories], [ground floor], [upper floors], [urban context], [public realm]
```
Example: "Mixed-use, 5 stories, ground retail, residential above, urban infill, street trees, bike parking"

### Architect
```
[Style] [building type], [structure + materials], [facade details], [lighting], [perspective]
```
Example: "Contemporary office, steel and glass curtain wall, solar shading fins, golden hour, street-level"
