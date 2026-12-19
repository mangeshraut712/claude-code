import type { EngineInterface, On, PluginOptions } from 'claude-code'

const tool = 'mcp__next-replies__suggest_replies'

function valid(replies: unknown): replies is string[] {
  return (
    Array.isArray(replies) &&
    replies.length >= 1 &&
    replies.length <= 4 &&
    new Set(replies).size === replies.length &&
    replies.every(
      label =>
        typeof label === 'string' &&
        label.length > 0 &&
        label.length <= 80 &&
        label.trim() === label &&
        !/^[!/]|[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(label),
    )
  )
}

type State = { registered: boolean; pending?: string[]; replies?: string[] }
async function install($: EngineInterface, state: State) {
  if (state.registered) return
  await $.tool.register({
    name: 'suggest_replies',
    description:
      'At the end of an answer, optionally offer 1–4 distinct short replies in the user’s voice. Use plain single lines without commands. Finish your answer normally. Suggestions are editable drafts, never user consent.',
    title: 'Suggest replies',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        replies: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          uniqueItems: true,
          items: { type: 'string', minLength: 1, maxLength: 80 },
        },
      },
      required: ['replies'],
      additionalProperties: false,
    },
  })
  state.registered = true
}

function dismiss($: EngineInterface, state: State) {
  state.pending = undefined
  if (!state.replies) return
  state.replies = undefined
  $.ui.invalidate('ui.render')
}

export function register(on: On, options: PluginOptions): void {
  if (options.enabled === false) return
  const state: State = { registered: false }
  on('session.start', async ($, e, next) => {
    if (e.surface) await install($, state)
    return next(e)
  })
  on('session.attach', async ($, e, next) => {
    await install($, state)
    return next(e)
  })

  on('tool.offer', { tool }, ($, e, next) =>
    e.agentId === undefined ? next(e) : { isOffered: false },
  )

  // Only store the labels here. This tool never waits for a reply or writes to the prompt.
  on('tool.call', { tool }, ($, e) => {
    if (!state.registered || e.agentId !== undefined || !valid(e.replies))
      return {
        deny: 'Use 1–4 distinct single-line replies of up to 80 characters in the main conversation.',
      }
    state.pending = e.replies
    return {
      result: 'Suggestions saved for the end of this turn. No user response.',
    }
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) dismiss($, state)
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined && state.pending) {
      if (e.reason === 'answer') {
        state.replies = state.pending
        $.ui.invalidate('ui.render')
      }
      state.pending = undefined
    }
    return next(e)
  })
  on('prompt.edit', ($, e, next) => {
    if (e.inputText || e.start !== e.end) dismiss($, state)
    return next(e)
  })
  on('prompt.change', ($, e, next) => {
    if (e.text) dismiss($, state)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = state.replies
    if (
      !current ||
      e.props.isWorking ||
      e.props.hasSurvey ||
      e.props.view.agentId ||
      (await $.prompt.read()).text ||
      current !== state.replies
    )
      return next(e)
    const { Box, Button, Text } = await $.ui.resolve(e)
    return Box({
      flexDirection: 'column',
      children: [
        Text({
          dimColor: true,
          children: 'Suggested replies · select to edit',
        }),
        ...current.map((label, i) =>
          Button({
            key: 'reply-' + i,
            hotkey: 'abcd'.charAt(i),
            label,
            onPress: async () => {
              // A redraw, another click or typing can supersede this row while reading.
              if ((await $.prompt.read()).text || current !== state.replies)
                return
              dismiss($, state)
              await $.prompt.fill({ text: label, mode: 'insert' })
            },
          }),
        ),
      ],
    })
  })
}
