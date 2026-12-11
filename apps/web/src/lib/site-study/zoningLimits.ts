import type { Limits } from './numbers'

export type Provenance = 'checked' | 'draft, not yet checked' | 'unchecked' | 'edited'

export interface LimitsRow extends Limits {
  code: string
  source: string
  checkedBy: string | null
  checkedOn: string | null
}

const RES = 'Table 295-505-2 (CH295-sub5.pdf'
const RS_RT = `s. 295-505-2, ${RES} pp. 14-15); s. 295-505-2-j-5 (CH295-sub5.pdf p. 21)`
const RS_COVERAGE = `s. 295-505-2, ${RES} pp. 14-15); s. 295-505-2-i-3, i-4, j-5 (CH295-sub5.pdf p. 21)`
const RM = `s. 295-505-2, ${RES} pp. 16-17)`
const LB = 's. 295-605-2, Table 295-605-2 (CH295-sub6.pdf p. 16)'
const C9_FLOOR = 'floor area formula of s. 295-705-4 (CH295-sub7.pdf p. 14)'
const IND =
  's. 295-805-2, Table 295-805-2 (CH295-sub8.pdf p. 12); Table 295-805-4-d (CH295-sub8.pdf pp. 13-14); s. 295-805-4-e (CH295-sub8.pdf p. 15)'

const FRONT_AVG = 'Front setback is the average of nearby buildings (s. 295-505-2-b), not a fixed number.'
const IND_NOTE =
  'Setbacks are "none" except where the site is adjacent to or across a street or alley from a residential, institutional, park or non-industrial PD district; there the buffer of table 295-805-4-d applies. ' +
  'In that case height at the buffer line is the average of adjacent homes, rising 1 ft per 2 ft of extra setback (s. 295-805-4-e).'

const J5_LEAD = 'On a parcel with an accessory dwelling unit or more than one principal residential building, the code says maximum lot coverage'
const J5_TAIL = '(s. 295-505-2-j-5); confirm with the city how that is counted.'
const J5_PLAIN = `${J5_LEAD} 'may be increased by up to an additional 15%' ${J5_TAIL}`
const J5_TRADE = `${J5_LEAD} 'may be increased by up to an additional 15% as long as the accessory structure lot coverage is reduced by a corresponding amount' ${J5_TAIL}`

function flatCoverageNote(pct: number): string {
  return `Lot coverage is ${pct}% (interior and corner lots). ${J5_PLAIN}`
}

function sideNote(nw: number, se: number, combined: number): string {
  return `Side setback is ${nw} ft on the north or west side and ${se} ft on the south or east side (${combined} ft combined), so no single number.`
}

function rearNote(interior: number, corner: number): string {
  return `Rear setback is ${interior} ft on an interior lot and ${corner} ft on a corner lot.`
}

function coverageNote(interior: number, corner: number): string {
  return `Lot coverage is ${interior}% on an interior lot and ${corner}% on a corner lot.`
}

function densityNote(sqFt: number | null): string {
  return sqFt === null
    ? 'No floor area ratio or per-unit lot area stated.'
    : `Density is set as ${sqFt.toLocaleString('en-US')} sq ft of lot area per home, not a floor area ratio.`
}

const RS_RT_STOREYS = 'No storey limit; extra side setback is required above'

const draft = { checkedBy: null, checkedOn: null } as const

export const ZONING_LIMITS: readonly LimitsRow[] = [
  {
    code: 'RS2', source: RS_RT, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: 25,
    note: ['Front setback is the average of nearby buildings or 25 ft, whichever is less.', sideNote(3, 6, 12), flatCoverageNote(30),
      `${RS_RT_STOREYS} 2 storeys (s. 295-505-2-c-3).`, densityNote(null)].join(' '),
  },
  {
    code: 'RS3', source: RS_RT, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: 25,
    note: [FRONT_AVG, sideNote(3, 6, 12), flatCoverageNote(30), `${RS_RT_STOREYS} 2 storeys (s. 295-505-2-c-3).`, densityNote(null)].join(' '),
  },
  {
    code: 'RS4', source: RS_COVERAGE, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(20, 15),
      'Lot coverage is 30%, but only 60% of that if the lot is over 1.3 times the blockface average lot size.', J5_PLAIN,
      `${RS_RT_STOREYS} 3 storeys.`, densityNote(null)].join(' '),
  },
  {
    code: 'RS5', source: RS_COVERAGE, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(15, 10),
      'Lot coverage is 30% interior or 40% corner, cut to 60% of that if the lot is over 1.3 times the blockface average lot size.', J5_PLAIN,
      `${RS_RT_STOREYS} 3 storeys.`, densityNote(null)].join(' '),
  },
  {
    code: 'RS6', source: RS_COVERAGE, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(1.5, 3, 4.5), rearNote(15, 10),
      'Lot coverage is 60% interior or 70% corner, cut to 60% of that if the lot is over 1.3 times the blockface average lot size.', J5_TRADE,
      'A minimum height from table 295-505-2-i applies unless next to a one-storey house.',
      `${RS_RT_STOREYS} 3 storeys.`, densityNote(3600)].join(' '),
  },
  {
    code: 'RT1', source: RS_RT, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(25, 20), coverageNote(30, 40), J5_PLAIN,
      `${RS_RT_STOREYS} 2 storeys.`, densityNote(3600)].join(' '),
  },
  {
    code: 'RT2', source: RS_RT, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(25, 20), coverageNote(30, 40), J5_PLAIN,
      `${RS_RT_STOREYS} 2 storeys.`, densityNote(2400)].join(' '),
  },
  {
    code: 'RT3', source: RS_RT, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: ['Front setback is the average of nearby buildings, and no more than 20 ft.', sideNote(1.5, 3, 4.5),
      rearNote(15, 10), coverageNote(50, 60), J5_PLAIN, 'A minimum height and front width from table 295-505-2-i apply.',
      `${RS_RT_STOREYS} 3 storeys.`, densityNote(1800)].join(' '),
  },
  {
    code: 'RT4', source: RS_RT, ...draft,
    maxHeightFt: 48, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: ['Front setback is the average of nearby buildings, and no more than 20 ft.', sideNote(1.5, 3, 4.5),
      'On a corner lot the side street setback is 3 ft minimum, 15 ft maximum.',
      rearNote(15, 10), coverageNote(70, 85), J5_TRADE, 'A minimum height and front width from table 295-505-2-i apply.',
      `${RS_RT_STOREYS} 4 storeys.`, densityNote(1200)].join(' '),
  },
  {
    code: 'RM1', source: RM, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(25, 10), coverageNote(30, 40),
      'Minimum lot coverage is 15%.', `${RS_RT_STOREYS} 2 storeys.`, densityNote(2400)].join(' '),
  },
  {
    code: 'RM2', source: RM, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: [FRONT_AVG, sideNote(3, 6, 12), rearNote(25, 10), coverageNote(50, 60),
      'Minimum lot coverage is 15%.', `${RS_RT_STOREYS} 2 storeys.`, densityNote(1200)].join(' '),
  },
  {
    code: 'RM7', source: RM, ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: 85,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: 10,
    note: ['Height limit is 85 ft, but there is no limit if the floor area ratio is under 4:1.',
      'Minimum height is 20 ft and minimum lot coverage is 20%.',
      'Front setback is the average of nearby buildings, and no more than 15 ft.', sideNote(1.5, 3, 4.5),
      `${RS_RT_STOREYS} 8 storeys.`, densityNote(150)].join(' '),
  },
  {
    code: 'LB1', source: LB, ...draft,
    maxHeightFt: 45, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: 'For non-residential and multi-family buildings there is no minimum front, side or rear setback and the front setback may be at most 70 ft; ' +
      'single- and two-family houses use the RM2 standards instead. No lot coverage limit stated. ' + densityNote(1200),
  },
  {
    code: 'LB2', source: LB, ...draft,
    maxHeightFt: 60, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: 'For non-residential and multi-family buildings there is no minimum front, side or rear setback and the front setback may be at most the average of nearby buildings; ' +
      'single- and two-family houses use the RM5 standards instead. Minimum height is 18 ft, with at least 30% of the primary frontage built out. ' +
      'No lot coverage limit stated. ' + densityNote(800),
  },
  {
    code: 'C9A(A)', source: 's. 295-705, Table 295-705-1 (CH295-sub7.pdf p. 11)', ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: 10,
    note: 'No maximum height stated; minimum height is 20 ft. Front, side street and rear street setbacks are the average of nearby buildings, but no more than 10 ft. ' +
      'Each side setback is at least 3 ft with 8 ft total for both sides, except where townhouse units share a lot line. ' +
      `Floor area is set by the ${C9_FLOOR}, not a fixed ratio.`,
  },
  {
    code: 'C9F(A)', source: 's. 295-705, Table 295-705-1 (CH295-sub7.pdf p. 12)', ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: 0, sideSetbackFt: 0, rearSetbackFt: 0,
    note: `No maximum height stated; minimum height is 30 ft. Floor area is set by the ${C9_FLOOR}, not a fixed ratio.`,
  },
  {
    code: 'C9G', source: 's. 295-705, Table 295-705-1 (CH295-sub7.pdf p. 12)', ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: 0, sideSetbackFt: 0, rearSetbackFt: 0,
    note: `No maximum height stated; minimum height is 20 ft. Floor area is set by the ${C9_FLOOR}, not a fixed ratio.`,
  },
  {
    code: 'IL1', source: IND, ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: 'No maximum height stated for industrial buildings. ' + IND_NOTE +
      ' Non-industrial buildings use the LB1 standards and single- or two-family houses the RT2 standards.',
  },
  {
    code: 'IM', source: IND, ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: 'Industrial buildings: 85 ft maximum height for new construction and 30 ft minimum. ' + IND_NOTE +
      ' Non-industrial buildings use the LB3 standards (LB2 within 100 ft of a residential parcel) and single- or two-family houses the RT4 standards.',
  },
  {
    code: 'IH', source: IND, ...draft,
    maxHeightFt: null, maxStoreys: null, maxFar: null, maxCoveragePct: null,
    frontSetbackFt: null, sideSetbackFt: null, rearSetbackFt: null,
    note: 'No maximum height stated for industrial buildings. ' + IND_NOTE +
      ' Non-industrial buildings use the LB2 standards and single- or two-family houses the RT4 standards.',
  },
]

export const PLANNED_DEVELOPMENT_CODES: readonly string[] = ['PD']

function provenanceOf(row: LimitsRow): Provenance {
  return row.checkedBy !== null && row.checkedOn !== null ? 'checked' : 'draft, not yet checked'
}

export function limitsFor(
  code: string,
): { limits: Limits; provenance: Provenance; source: string | null } | 'planned-development' | null {
  const key = code.trim().toUpperCase()
  if (PLANNED_DEVELOPMENT_CODES.includes(key)) return 'planned-development'
  const row = ZONING_LIMITS.find((r) => r.code === key)
  if (!row) return null
  const limits: Limits = {
    maxHeightFt: row.maxHeightFt,
    maxStoreys: row.maxStoreys,
    maxFar: row.maxFar,
    maxCoveragePct: row.maxCoveragePct,
    frontSetbackFt: row.frontSetbackFt,
    sideSetbackFt: row.sideSetbackFt,
    rearSetbackFt: row.rearSetbackFt,
    note: row.note,
  }
  return { limits, provenance: provenanceOf(row), source: row.source }
}
