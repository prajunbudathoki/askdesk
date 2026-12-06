import type * as Party from "partykit/server";

// Relays events only; Postgres is the source of truth (docs/TECH-STACK.md §7).
// Token checks and server-to-room publishing come next.
export default class Server implements Party.Server {
  constructor(readonly room: Party.Room) {}

  onMessage(message: string, sender: Party.Connection) {
    this.room.broadcast(message, [sender.id]);
  }
}

Server satisfies Party.Worker;
