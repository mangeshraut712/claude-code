import type { On, RenderInput, Settings } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

const spinner: RenderInput<'Spinner', 'terminal'> = {
  component: 'Spinner',
  surface: 'terminal',
  requestId: 'turn',
  props: { word: 'Pondering', message: null, suffix: '…', mode: 'thinking' },
}
const finished: RenderInput<'TurnDuration', 'terminal'> = {
  component: 'TurnDuration',
  surface: 'terminal',
  requestId: 'reply',
  props: { word: 'Baked', durationMs: 61000, isExpanded: true },
}

// Observe the props delivered to the next renderer, including any timing and status fields.
function capture(on: On, settings: Settings | null) {
  const seen: unknown[] = []
  on('settings.read', () =>
    settings === null ? { deny: 'settings unavailable' } : { value: settings },
  )
  on(
    'ui.render',
    { component: ['Spinner', 'TurnDuration'] },
    async ($, e, next) => {
      seen.push(e.props)
      return next(e)
    },
  )
  return seen
}

describe('register', () => {
  for (const [language, working, done] of [
    ['russian', 'Работаю', 'Готово'],
    [' Русский ', 'Работаю', 'Готово'],
    ['ru-RU', 'Работаю', 'Готово'],
    ['Español', 'Trabajando', 'Listo'],
    ['fr', 'En cours', 'Terminé'],
    ['German', 'Arbeite', 'Fertig'],
    ['pt_BR', 'Trabalhando', 'Concluído'],
    ['Italiano', 'Elaborazione', 'Completato'],
    ['日本語', '処理中', '完了'],
    ['ko', '작업 중', '완료'],
  ] as const) {
    test(
      'uses ' + language + ' for both words and keeps the other props',
      async ($, on) => {
        const seen = capture(on, { language })
        await $.ui.render(spinner)
        await $.ui.render(finished)
        expect(seen).toEqual([
          { ...spinner.props, word: working },
          { ...finished.props, word: done },
        ])
      },
    )
  }

  test('preserves an explicit spinner word without changing the completion language', async ($, on) => {
    const seen = capture(on, {
      language: 'Russian',
      spinnerVerbs: { mode: 'replace', verbs: ['MyOwnWord'] },
    })
    const props = { ...spinner.props, word: 'MyOwnWord' }
    await $.ui.render({ ...spinner, props })
    await $.ui.render(finished)
    expect(seen).toEqual([props, { ...finished.props, word: 'Готово' }])
  })

  test('append mode localizes only built-in words', async ($, on) => {
    const seen = capture(on, {
      language: 'ru',
      spinnerVerbs: { mode: 'append', verbs: ['Custom'] },
    })
    const custom = { ...spinner.props, word: 'Custom' }
    await $.ui.render({ ...spinner, props: custom })
    await $.ui.render(spinner)
    expect(seen).toEqual([custom, { ...spinner.props, word: 'Работаю' }])
  })

  test('leaves status messages, hidden words and pending workflows alone', async ($, on) => {
    const seen = capture(on, { language: 'russian' })
    const message = { ...spinner.props, message: 'Reading file' }
    const hidden = { ...spinner.props, word: '' }
    const waiting = {
      ...finished.props,
      waitingFor: { agents: [], workflows: 1 },
    }
    await $.ui.render({ ...spinner, props: message })
    await $.ui.render({ ...spinner, props: hidden })
    await $.ui.render({ ...finished, props: waiting })
    expect(seen).toEqual([message, hidden, waiting])
  })

  test('does not affect desktop or VS Code spinners', async ($, on) => {
    const seen = capture(on, { language: 'russian' })
    await $.ui.render({ ...spinner, surface: 'desktop' })
    await $.ui.render({ ...spinner, surface: 'vscode' })
    expect(seen).toEqual([spinner.props, spinner.props])
  })

  for (const language of [undefined, 'English', 'ru-unrecognized', 123]) {
    test(
      'passes through when language is ' + String(language),
      async ($, on) => {
        const seen = capture(on, language === undefined ? {} : { language })
        await $.ui.render(spinner)
        await $.ui.render(finished)
        expect(seen).toEqual([spinner.props, finished.props])
      },
    )
  }

  test('keeps both native words when settings are unavailable', async ($, on) => {
    const seen = capture(on, null)
    await $.ui.render(spinner)
    await $.ui.render(finished)
    expect(seen).toEqual([spinner.props, finished.props])
  })
})
