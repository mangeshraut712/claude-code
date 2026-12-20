import type { On } from 'claude-code'
import { commandToken, suffixOf } from './completion.js'

export function register(on: On): void {
  // Let the native menu accept a choice the person already moved to.
  let selected = ''

  on('prompt.change', ($, e, next) => {
    selected = ''
    return next(e)
  })

  on(
    'ui.key',
    {
      component: 'Prompt',
      key: ['up', 'down'],
      action: ['autocomplete:next', 'autocomplete:previous'],
    },
    async ($, e, next) => {
      selected = commandToken(await $.prompt.read())
      return next(e)
    },
  )

  on(
    'ui.key',
    { component: 'Prompt', key: 'escape', action: 'autocomplete:dismiss' },
    ($, e, next) => {
      selected = ''
      return next(e)
    },
  )

  on(
    'ui.key',
    { component: 'Prompt', key: 'tab', action: 'autocomplete:accept' },
    async ($, e, next) => {
      const choice = selected
      selected = ''
      if (e.ctrl || e.meta || e.shift) return next(e)

      const box = await $.prompt.read()
      const token = commandToken(box)
      if (!token || choice === token) return next(e)

      const suffix = suffixOf(box, await $.command.list())
      if (!suffix || next.signal.aborted) return next(e)

      // A delayed lookup must not insert into a newer draft.
      const live = await $.prompt.read()
      if (
        next.signal.aborted ||
        live.text !== box.text ||
        live.cursor !== box.cursor
      ) {
        return next(e)
      }

      const result = await $.prompt.fill({ text: suffix, mode: 'insert' })
      // An unanswered fill may already have landed. Never accept a row on top of it.
      if (result.isFilled || result.refusal === 'unanswered') return {}
      return next(e)
    },
  )
}
