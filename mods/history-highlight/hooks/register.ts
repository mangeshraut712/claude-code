import type { On } from 'claude-code'

export function register(on: On): void {
  // Down recalls the entry with the caret on the slash. Up leaves the
  // caret at the end, where the terminal already highlights the command.
  on(
    'prompt.change',
    { origin: { kind: 'history' }, cursor: 0 },
    async ($, e, next) => {
      const result = await next(e)
      const name = /^\/([^\s/]+)(?=\s|$)/u.exec(e.text)?.[1]
      if (!name) return result

      const commands = await $.command.list()
      if (!commands.some(command => command.name === name)) return result

      // History can advance during the lookup. Check the caret too, since
      // paint guards the text but the same entry can be recalled both ways.
      const box = await $.prompt.read()
      if (box.text === e.text && box.cursor === e.cursor) {
        await $.prompt.paint({
          text: e.text,
          decorations: [
            { start: 0, end: name.length + 1, color: 'suggestion' },
          ],
        })
      }
      return result
    },
  )
}
