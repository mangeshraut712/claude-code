import type { UiKeyInput } from 'claude-code'

type Direction = 1 | -1 | 'last'

export function directionOf(
  shortcuts: 'function-keys' | 'alt-page' | 'off',
  event: UiKeyInput,
  lastPrompt: 'off' | 'f6' | 'alt-end' = 'off',
): Direction | undefined {
  if (event.action || event.ctrl || event.shift) return
  if (lastPrompt === 'f6' && event.key === 'f6' && !event.meta) return 'last'
  if (lastPrompt === 'alt-end' && event.key === 'end' && event.meta)
    return 'last'
  if (shortcuts === 'alt-page') {
    if (!event.meta) return
    if (event.key === 'pageup') return -1
    if (event.key === 'pagedown') return 1
  } else if (shortcuts === 'function-keys' && !event.meta) {
    if (event.key === 'f7') return -1
    if (event.key === 'f8') return 1
  }
}

type Prompt = { id: string; index: number }

// Retain positions and IDs in first-render order, never the message text.
export class Navigation {
  private readonly order = new Map<string, number>()
  private readonly prompts: Prompt[] = []
  private readonly visible = new Map<number, number>()
  private target?: number

  observe(id: string, isPrompt: boolean, first: number | undefined): void {
    let index = this.order.get(id)
    if (index === undefined) {
      index = this.order.size
      this.order.set(id, index)
      if (isPrompt) this.prompts.push({ id, index })
    }
    if (this.visible.get(index) === first) return
    if (first === undefined) this.visible.delete(index)
    else this.visible.set(index, first)
    this.target = undefined
  }

  // null means follow the bottom. undefined leaves the key to the host.
  move(direction: Direction): string | null | undefined {
    // A direct jump is independent of the scroll position and any pending move.
    if (direction === 'last') {
      const latest = this.prompts.at(-1)
      this.target = latest?.index
      return latest?.id
    }
    if (!this.prompts.length || !this.visible.size) return undefined
    const top = Math.min(...this.visible.keys())
    const start = this.target ?? top
    // Reveal a clipped prompt before moving to an earlier one.
    const clipped =
      this.target === undefined && (this.visible.get(top) ?? 0) > 0
    const prompt =
      direction === 1
        ? this.prompts.find(p => p.index > start)
        : this.prompts.findLast(
            p => p.index < start || (clipped && p.index === start),
          )
    if (!prompt) return direction === 1 ? null : undefined

    // Another key can arrive before the new viewport is reported.
    this.target = prompt.index
    return prompt.id
  }

  cancel(): void {
    this.target = undefined
  }
}
