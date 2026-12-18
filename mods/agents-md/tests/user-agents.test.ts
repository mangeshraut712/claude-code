import type { InstructionFile, On } from 'claude-code'
import { expect, test, tier } from 'claude-code/testing'

import Fixtures from './fixtures'

tier('builtin')

const enabled = { options: { userAgentsMd: true } }
const both = {
  options: { ...enabled.options, instructionFiles: 'claude-md-and-agents-md' },
}
const user = {
  kind: 'user',
  path: '/home/me/.claude/AGENTS.md',
  content: 'mine',
} as const
const project = {
  kind: 'project',
  path: '/repo/AGENTS.md',
  content: 'repo',
} as const
const claude = {
  ...user,
  path: '/home/me/.claude/CLAUDE.md',
  content: 'existing',
}
const blocks = [{ name: 'claudeMd', text: 'x' }]

function setup(on: On, overlap = false, denied = false): string[] {
  const { walks } = Fixtures.startedOf(on)
  on('env.get', ($, e) => ({
    value: e.name === 'HOME' ? '/home/me' : undefined,
  }))
  on('fs.ancestors', ($, e) => {
    if (e.of) {
      walks.push(e.of)
      if (denied) throw new Error('unavailable')
      const matches =
        e.of === user.path &&
        e.below === '/home/me' &&
        e.names.length === 1 &&
        e.names[0] === 'AGENTS.md'
      return {
        value: matches
          ? [Fixtures.ancestorOf('/home/me/.claude', 'AGENTS.md', 'mine')]
          : [],
      }
    }
    if (!e.names.includes('AGENTS.md')) {
      return {
        value: overlap
          ? [Fixtures.ancestorOf('/home/me', '.claude/CLAUDE.md', 'existing')]
          : [],
      }
    }
    const files = [Fixtures.ancestorOf('/repo', 'AGENTS.md', 'repo')]
    if (overlap)
      files.unshift(
        Fixtures.ancestorOf('/home/me', '.claude/AGENTS.md', 'mine'),
      )
    return { value: files }
  })
  on('prompt.context', ($, e) => ({
    blocks: e.blocks,
    instructionFiles: e.instructionFiles,
  }))
  return walks
}

test('the user walk is opt-in', async ($, on) => {
  const walks = setup(on)
  const ctx = await $.prompt.context({ blocks, instructionFiles: [] })
  expect(ctx.instructionFiles).toEqual([project])
  expect(walks).toEqual([])
})

test(
  'user instructions precede projects outside home',
  enabled,
  async ($, on) => {
    setup(on)
    const ctx = await $.prompt.context({ blocks, instructionFiles: [] })
    expect(ctx.instructionFiles).toEqual([user, project])
  },
)

test(
  'a project CLAUDE.md leaves user fallback available',
  enabled,
  async ($, on) => {
    setup(on)
    const own: InstructionFile = { ...project, path: '/repo/CLAUDE.md' }
    const ctx = await $.prompt.context({ blocks, instructionFiles: [own] })
    expect(ctx.instructionFiles).toEqual([user, own])
  },
)

test(
  'user CLAUDE.md suppresses only user fallback even on the walk',
  enabled,
  async ($, on) => {
    const walks = setup(on, true)
    const ctx = await $.prompt.context({ blocks, instructionFiles: [claude] })
    expect(ctx.instructionFiles).toEqual([claude, project])
    expect(walks).toEqual([])
  },
)

test(
  'combined mode loads both user files once above the project',
  both,
  async ($, on) => {
    setup(on, true)
    const ctx = await $.prompt.context({ blocks, instructionFiles: [claude] })
    expect(ctx.instructionFiles).toEqual([claude, user, project])
  },
)

test('combined mode skips a linked user file', both, async ($, on) => {
  setup(on, true)
  const link = { ...claude, content: user.content }
  const ctx = await $.prompt.context({ blocks, instructionFiles: [link] })
  expect(ctx.instructionFiles).toEqual([link, project])
})

test(
  'a failed user walk leaves project instructions intact',
  enabled,
  async ($, on) => {
    const walks = setup(on, false, true)
    const ctx = await $.prompt.context({ blocks, instructionFiles: [] })
    expect(ctx.instructionFiles).toEqual([project])
    expect(walks).toEqual([user.path])
  },
)

test('combined mode respects a user import by path', both, async ($, on) => {
  setup(on)
  const imported = { ...user, parent: claude.path, content: 'already loaded' }
  const ctx = await $.prompt.context({
    blocks,
    instructionFiles: [claude, imported],
  })
  expect(ctx.instructionFiles).toEqual([claude, imported, project])
})

for (const instructionFiles of ['managed-only', 'claude-md']) {
  test(
    instructionFiles + ' skips the user walk',
    { options: { userAgentsMd: true, instructionFiles } },
    async ($, on) => {
      const walks = setup(on)
      const ctx = await $.prompt.context({ blocks, instructionFiles: [] })
      expect(ctx.instructionFiles).toEqual([])
      expect(walks).toEqual([])
    },
  )
}

test(
  'custom config directory keeps imports in user scope',
  enabled,
  async ($, on) => {
    Fixtures.startedOf(on)
    on('env.get', ($, e) => ({
      value: e.name === 'CLAUDE_CONFIG_DIR' ? '/custom/config/' : undefined,
    }))
    const file = Fixtures.ancestorOf('/custom/config', 'AGENTS.md', 'mine')
    const part = { path: '/custom/config/shared.md', content: 'shared' }
    on('fs.ancestors', ($, e) => ({
      value:
        e.of === '/custom/config/AGENTS.md' && e.below === '/custom'
          ? [{ ...file, parts: [...file.parts, part] }]
          : [],
    }))
    on('prompt.context', ($, e) => ({
      blocks: e.blocks,
      instructionFiles: e.instructionFiles,
    }))
    const ctx = await $.prompt.context({ blocks, instructionFiles: [] })
    expect(ctx.instructionFiles).toEqual([
      { ...user, path: '/custom/config/AGENTS.md' },
      { ...part, kind: 'user', parent: '/custom/config/AGENTS.md' },
    ])
  },
)
