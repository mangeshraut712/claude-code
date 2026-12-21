import type { On } from 'claude-code'

const usage = 'Usage: /model <name> [--effort] <low|medium|high|xhigh|max|auto>'

export function register(on: On) {
  on('command.run', { command: 'model' }, async ($, e, next) => {
    const args = e.args.trim()
    if (e.origin.kind !== 'composer' || !/\s/.test(args)) return next(e)

    const match =
      /^(\S+)[ \t]+(?:--effort[ \t]+)?(low|medium|high|xhigh|max|auto)$/.exec(
        args,
      )
    const model = match?.[1]
    const effort = match?.[2]
    if (!model || model.startsWith('-') || !effort)
      return { text: usage, isTextDisplayOnly: true }

    const result = await next({ ...e, args: model })
    if (result.ref === undefined || result.exitCode) return result

    // A nested command would wait on this hook. Run it after the host
    // finishes /model, and only if that selection is still active.
    $.clock.after(0, async () => {
      try {
        const rows = await $.config.list()
        const active = rows.find((row) => row.key === 'model')
        // The picker reports a display label for the default choice and
        // normalizes the case of known aliases. Custom IDs stay case-sensitive.
        const name = model.toLowerCase()
        const selected =
          active?.value === model ||
          (active?.value === name && active.options?.includes(name)) ||
          (name === 'default' && active?.value === 'Default (recommended)')
        if (!selected) {
          $.ui.log(
            'Could not confirm the requested model. Effort left unchanged.',
          )
          return
        }
        await $.command.run({ command: 'effort', args: effort })
      } catch {
        $.ui.log('Could not complete the switch. Check /effort status.')
      }
    })
    return result
  })
}
