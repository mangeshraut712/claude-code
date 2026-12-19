import type { UiKeyInput } from 'claude-code'

export function directionOf(
  shortcuts: 'function-keys' | 'alt-page',
  event: UiKeyInput,
): 1 | -1 | undefined {
  if (event.action || event.ctrl || event.shift) return
  if (shortcuts === 'alt-page') {
    if (!event.meta) return
    if (event.key === 'pageup') return -1
    if (event.key === 'pagedown') return 1
  } else if (!event.meta) {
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
  move(direction: 1 | -1): string | null | undefined {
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
