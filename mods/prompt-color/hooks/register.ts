import type { EngineInterface, On, PromptDecoration } from 'claude-code'

async function readColor($: EngineInterface, theme?: unknown) {
  // Read only at startup and on theme changes, never on a keypress.
  theme ??= (await $.config.list()).find(row => row.key === 'theme')?.value
  if (typeof theme !== 'string') return
  const slug = /^custom:([a-z0-9][a-z0-9_-]*)$/i.exec(theme)?.[1]
  if (!slug) return

  let dir = await $.env.get('CLAUDE_CONFIG_DIR')
  if (!dir) {
    const home = (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
    if (!home) return
    dir = home + '/.claude'
  }
  const file = await $.fs.read(dir + '/themes/' + slug + '.json', {
    length: 65536,
  })
  const color = JSON.parse(file.replace(/^\uFEFF/, ''))?.overrides?.promptText
  if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) return color
}

function draft(text: string, color?: string): PromptDecoration | undefined {
  if (!color || !text) return
  // Keep the terminal's own highlighting on a leading slash command.
  const start = /^\/[^\s/]+(?=\s|$)/u.exec(text)?.[0].length ?? 0
  if (start < text.length) return { start, end: text.length, color }
}

export function register(on: On): void {
  let interactive = false
  let color: string | undefined

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    interactive = e.isInteractive
    color = interactive ? await readColor($).catch(() => undefined) : undefined
    return result
  })

  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)
    if (interactive && result.deny === undefined) {
      color = await readColor($, result.value).catch(() => undefined)
    }
    return result
  })

  on('prompt.edit', async ($, e, next) => {
    const result = await next(e)
    const run = draft(result.text, color)
    if (!run) return result
    // Later styles win. Preserve more specific decorations from other hooks.
    return { ...result, decorations: [run, ...(result.decorations ?? [])] }
  })

  // History and other replacements bypass prompt.edit.
  on('prompt.change', async ($, e, next) => {
    const result = await next(e)
    const run = draft(e.text, color)
    if (run && (await $.prompt.read()).text === e.text) {
      await $.prompt.paint({ text: e.text, decorations: [run] })
    }
    return result
  })
}
