import type { UiKeyInput } from 'claude-code'

type Direction = 1 | -1 | 'last' | 'previousResponse' | 'nextResponse'

export function directionOf(
  shortcuts: 'function-keys' | 'alt-page' | 'off',
  event: UiKeyInput,
  lastPrompt: 'off' | 'f6' | 'alt-end' = 'off',
  responses = false,
): Direction | undefined {
  if (event.action || event.ctrl || event.shift) return
  if (responses && !event.meta) {
    if (event.key === 'f9') return 'previousResponse'
    if (event.key === 'f10') return 'nextResponse'
  }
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

type Destination = { id: string; index: number }

// Retain positions and IDs in first-render order, never the message text.
export class Navigation {
  private readonly order = new Map<string, number>()
  private readonly prompts: Destination[] = []
  private readonly responses: Destination[] = []
  private readonly visible = new Map<number, number>()
  private target?: number
  private awaitingResponse = true

  observe(
    id: string,
    kind: 'prompt' | 'response' | 'other',
    first: number | undefined,
  ): void {
    let index = this.order.get(id)
    if (index === undefined) {
      index = this.order.size
      this.order.set(id, index)
      // One turn can have several blocks marked isFirstOfReply. Only a
      // newly observed composer prompt starts another turn.
      if (kind === 'prompt') {
        this.prompts.push({ id, index })
        this.awaitingResponse = true
      } else if (kind === 'response' && this.awaitingResponse) {
        this.responses.push({ id, index })
        this.awaitingResponse = false
      }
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
    const destinations =
      direction === 'previousResponse' || direction === 'nextResponse'
        ? this.responses
        : this.prompts
    if (!destinations.length || !this.visible.size) return undefined
    const forward = direction === 1 || direction === 'nextResponse'
    const top = Math.min(...this.visible.keys())
    const start = this.target ?? top
    // Reveal a clipped row before moving to an earlier one.
    const clipped =
      this.target === undefined && (this.visible.get(top) ?? 0) > 0
    const destination = forward
      ? destinations.find(p => p.index > start)
      : destinations.findLast(
          p => p.index < start || (clipped && p.index === start),
        )
    if (!destination) return forward ? null : undefined

    // Another key can arrive before the new viewport is reported.
    this.target = destination.index
    return destination.id
  }

  cancel(): void {
    this.target = undefined
  }
}
