import type { On } from 'claude-code'

// Accept language names as used in settings.json, and locale tags such as ru-RU.
function wordsFor(
  language: unknown,
): { working: string; finished: string } | undefined {
  if (typeof language !== 'string') return
  const name = language.trim().toLowerCase()
  const locale = /^([a-z]{2})[-_][a-z]{2}$/.exec(name)
  switch (locale?.[1] ?? name) {
    case 'ru':
    case 'russian':
    case 'русский':
      return { working: 'Работаю', finished: 'Готово' }
    case 'es':
    case 'spanish':
    case 'español':
      return { working: 'Trabajando', finished: 'Listo' }
    case 'fr':
    case 'french':
    case 'français':
      return { working: 'En cours', finished: 'Terminé' }
    case 'de':
    case 'german':
    case 'deutsch':
      return { working: 'Arbeite', finished: 'Fertig' }
    case 'pt':
    case 'portuguese':
    case 'português':
      return { working: 'Trabalhando', finished: 'Concluído' }
    case 'it':
    case 'italian':
    case 'italiano':
      return { working: 'Elaborazione', finished: 'Completato' }
    case 'ja':
    case 'japanese':
    case '日本語':
      return { working: '処理中', finished: '完了' }
    case 'ko':
    case 'korean':
    case '한국어':
      return { working: '작업 중', finished: '완료' }
  }
}

function isCustomWord(config: unknown, word: string): boolean {
  return (
    typeof config === 'object' &&
    config !== null &&
    'verbs' in config &&
    Array.isArray(config.verbs) &&
    config.verbs.includes(word)
  )
}

export function register(on: On): void {
  // Rewrite only the sampled word. The host owns the timer, tokens, suffix
  // and any message explaining a particular operation.
  on(
    'ui.render',
    { component: 'Spinner', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.message !== null || !e.props.word) return next(e)
      const settings = await $.settings.read().catch(() => undefined)
      const words = wordsFor(settings?.language)
      if (!words || isCustomWord(settings?.spinnerVerbs, e.props.word))
        return next(e)
      return next({ ...e, props: { ...e.props, word: words.working } })
    },
  )
  on(
    'ui.render',
    { component: 'TurnDuration', surface: 'terminal' },
    async ($, e, next) => {
      if (e.props.waitingFor || !e.props.word) return next(e)
      const language = await $.settings
        .read({ key: 'language' })
        .catch(() => undefined)
      const words = wordsFor(language)
      if (!words) return next(e)
      return next({ ...e, props: { ...e.props, word: words.finished } })
    },
  )
}
