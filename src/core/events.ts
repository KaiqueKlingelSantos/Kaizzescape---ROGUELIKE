/**
 * Typed event bus used for cross-module signals (simulation → presentation/audio/UI).
 * Simulation never references presentation; presentation subscribes to these events.
 */
export type Unsubscribe = () => void;

export class EventBus<Events extends { [K in keyof Events]: unknown }> {
  private readonly handlers: { [K in keyof Events]?: Array<(e: Events[K]) => void> } = {};

  on<K extends keyof Events>(type: K, handler: (e: Events[K]) => void): Unsubscribe {
    const list = (this.handlers[type] ??= []);
    list.push(handler);
    return () => {
      const idx = list.indexOf(handler);
      if (idx >= 0) list.splice(idx, 1);
    };
  }

  emit<K extends keyof Events>(type: K, event: Events[K]): void {
    const list = this.handlers[type];
    if (!list) return;
    // Reverse iteration tolerates handlers unsubscribing during dispatch.
    for (let i = list.length - 1; i >= 0; i--) list[i](event);
  }

  clear(): void {
    for (const key of Object.keys(this.handlers)) delete this.handlers[key as keyof Events];
  }
}
