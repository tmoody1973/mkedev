import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { STARTER_PROMPTS } from '@/lib/visualizer/starterPrompts'

const guide = readFileSync(
  resolve(__dirname, '../../../../../research/visualizer-prompting-guide.md'),
  'utf8',
)

describe('STARTER_PROMPTS', () => {
  it('has the seven Milwaukee prompts', () => {
    expect(STARTER_PROMPTS).toHaveLength(7)
  })
  it('every prompt is copied from the guide, not invented', () => {
    for (const p of STARTER_PROMPTS) expect(guide).toContain(p.prompt)
  })
})
