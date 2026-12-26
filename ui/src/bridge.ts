declare global {
  interface External {
    sendMessage(message: string): void
    receiveMessage(callback: (message: string) => void): void
  }
}

type Reply = { id: number; ok: boolean; payload: unknown; error: string | null }
type Event = { event: string; payload: unknown }

const pending = new Map<number, (reply: Reply) => void>()
const handlers = new Map<string, Set<(payload: never) => void>>()
let nextId = 1
let listening = false

function listen() {
  if (listening) return
  listening = true
  window.external.receiveMessage((message) => {
    const data = JSON.parse(message) as Reply | Event
    if ('event' in data) {
      handlers.get(data.event)?.forEach((handler) => handler(data.payload as never))
      return
    }
    pending.get(data.id)?.(data)
    pending.delete(data.id)
  })
}

// Subscribes to something the host reports unasked. Returns a function that unsubscribes.
export function on<T>(event: string, handler: (payload: T) => void): () => void {
  listen()
  const set = handlers.get(event) ?? new Set()
  handlers.set(event, set.add(handler))
  return () => set.delete(handler)
}

export function send(command: string, payload?: unknown): number {
  const id = nextId++
  window.external.sendMessage(JSON.stringify({ id, command, payload }))
  return id
}

export function request<T>(command: string, payload?: unknown): Promise<T> {
  listen()
  return new Promise((resolve, reject) => {
    const id = send(command, payload)
    pending.set(id, (reply) =>
      reply.ok ? resolve(reply.payload as T) : reject(new Error(reply.error ?? command)),
    )
  })
}
