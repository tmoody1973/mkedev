// Copied character for character from research/visualizer-prompting-guide.md
// ("Milwaukee-Specific Prompts"). Do not reword; the test checks each against the guide.
export const STARTER_PROMPTS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: "Infill house",
    prompt: "2.5-story single-family home, front porch, vinyl siding, detached garage in rear, chain-link fence, matches adjacent homes in scale and setback",
  },
  {
    label: "Duplex",
    prompt: "Duplex, 2.5 stories, brick and vinyl, separate entrances, off-street parking, matches neighborhood character",
  },
  {
    label: "Warehouse lofts",
    prompt: "Historic cream city brick warehouse converted to residential lofts, original facade preserved, new penthouse addition with glass and steel set back from parcel edge, ground-floor restaurant with large storefront windows",
  },
  {
    label: "Bronzeville mixed-use",
    prompt: "Mixed-use building, 4 stories, ground-floor retail with large windows, apartments above, brick and metal panel facade, corner entrance, public art on facade, consistent with Bronzeville cultural corridor",
  },
  {
    label: "Bay View storefront",
    prompt: "Neighborhood commercial building, 2-3 stories, ground-floor retail, office or residential above, brick facade, traditional storefront proportions, awnings, consistent with KK Avenue character",
  },
  {
    label: "Downtown tower",
    prompt: "Modern mixed-use tower, 8-12 stories within height limit, glass and steel facade, ground-floor retail and lobby, structured parking wrapped with active uses, pedestrian plaza, connected to riverwalk",
  },
  {
    label: "Cream City brick",
    prompt: "New construction referencing Milwaukee cream city brick tradition, 3 stories, light yellow-tan brick, arched window headers, limestone accents, front porch with stone columns",
  },
]
