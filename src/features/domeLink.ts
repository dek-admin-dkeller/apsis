// The link between two computers: the one the operator works on, and the one that feeds the
// dome ("the dome display"). Only small messages cross it (where the operator is, the camera,
// the clock, the settings); each computer draws its own picture, so the dome's is drawn at full
// speed by the machine that is wired to the projectors.
//
// A static site has no server of its own to introduce two pages to each other, so:
//  - on ONE computer (two windows, two displays) a BroadcastChannel carries the messages;
//  - between two computers a WebRTC data channel does, set up with the PeerJS library through
//    its free public broker (the broker only passes the handshake; the messages then travel
//    directly between the two computers on their own network).
// The display chooses a short code and waits under it; the operator types the code. Both ways
// are tried at once and the first to answer is used. Nothing here knows what the messages mean:
// that is features/dome.ts.

import type { DataConnection, Peer } from 'peerjs';

export interface LinkHandlers {
  /** The two ends can talk. `via` says how, for the status line. */
  open(via: string): void;
  message(data: Record<string, unknown>): void;
  /** The other end has gone (it is looked for again until close() is called). */
  lost(): void;
  /** Something the person at this computer should read. */
  problem(text: string): void;
}

export interface Link {
  send(data: Record<string, unknown>): void;
  close(): void;
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L: the code is read aloud and typed
const SILENCE_MS = 6000; // no word from the other end for this long: it has gone

export function newCode(): string {
  const pick = crypto.getRandomValues(new Uint8Array(5));
  return [...pick].map((n) => ALPHABET[n % ALPHABET.length]).join('');
}
export function cleanCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}
const peerId = (code: string) => `apsis-dome-${code.toLowerCase()}`;
const channelName = (code: string) => `apsis-link-${code}`;

/** One end of the link. `display`: wait under the code; otherwise: look for the display that has it. */
export function openLink(code: string, display: boolean, handlers: LinkHandlers): Link {
  let closed = false;
  let via: 'channel' | 'peer' | null = null;
  let heard = 0;
  let peer: Peer | null = null;
  let conn: DataConnection | null = null;
  let retry = 0;
  // The handshake (through the broker) and the connection itself (directly between the two
  // computers) can fail apart: a network that keeps its computers from talking to each other
  // lets the first through and not the second. `reached` is when the other end was last found.
  let reached = 0;
  let absent = false;
  const BLOCKED = 'The two computers found each other, but this network does not let them talk directly. Ask whether they can be put on the same wired network, or open the dome window on that computer instead.';

  // `apsis.link.network` = 1 in localStorage leaves the same-computer way out, to try the network
  // way with two windows of one browser.
  let networkOnly = false;
  try {
    networkOnly = localStorage.getItem('apsis.link.network') === '1';
  } catch {
    // private mode
  }
  const channel = !networkOnly && 'BroadcastChannel' in window ? new BroadcastChannel(channelName(code)) : null;
  const say = (data: Record<string, unknown>) => {
    if (via === 'channel') channel?.postMessage(data);
    else if (via === 'peer' && conn?.open) conn.send(data);
  };
  const opened = (how: 'channel' | 'peer') => {
    heard = performance.now();
    if (via) return;
    via = how;
    handlers.open(how === 'channel' ? 'on this computer' : 'over the network');
  };
  const dropped = () => {
    if (!via) return;
    via = null;
    handlers.lost();
  };
  const take = (data: unknown, how: 'channel' | 'peer') => {
    if (closed || !data || typeof data !== 'object') return;
    const message = data as Record<string, unknown>;
    if (message.k === 'hello') {
      // The operator looking for a display: only a display answers.
      if (display && how === 'channel') {
        channel?.postMessage({ k: 'welcome' });
        opened('channel');
      }
      return;
    }
    if (message.k === 'welcome') {
      if (!display) opened(how);
      return;
    }
    if (via !== how) return;
    heard = performance.now();
    if (message.k !== 'ping') handlers.message(message);
  };
  if (channel) channel.onmessage = (event) => take(event.data, 'channel');

  // The network way. The library is fetched only when a link is wanted.
  const wire = (connection: DataConnection) => {
    if (!reached) reached = performance.now();
    connection.on('open', () => {
      reached = 0;
      if (via === 'channel') return connection.close(); // already talking on this computer
      conn = connection;
      opened('peer');
    });
    connection.on('data', (data) => take(data, 'peer'));
    connection.on('close', () => {
      if (conn === connection) {
        conn = null;
        if (via === 'peer') dropped();
      }
    });
    connection.on('error', () => undefined);
  };
  const dial = () => {
    if (closed || display || via || !peer || peer.destroyed || peer.disconnected) return;
    absent = false;
    wire(peer.connect(peerId(code), { serialization: 'json', reliable: true }));
  };
  const startedAt = performance.now();
  const join = (PeerClass: typeof Peer): void => {
    if (closed) return;
    const me = display ? new PeerClass(peerId(code)) : new PeerClass();
    peer = me;
    me.on('open', dial);
    me.on('connection', (connection) => {
      if (display) wire(connection);
    });
    me.on('disconnected', () => {
      if (!closed && peer === me && !me.destroyed) window.setTimeout(() => !closed && peer === me && !me.destroyed && me.reconnect(), 2000);
    });
    me.on('error', (error) => {
      if (peer !== me) return;
      const kind = (error as { type?: string }).type;
      if (kind === 'unavailable-id') {
        // Most often this very display a moment ago: a reloaded page asks for its code before
        // the broker has noticed the old page close. Ask again for a while before saying so.
        if (display && performance.now() - startedAt < 45_000) {
          window.setTimeout(() => {
            if (closed || peer !== me) return;
            me.destroy();
            join(PeerClass);
          }, 3000);
        } else handlers.problem('That code is in use by another dome display. Reload this page for a new one.');
      } else if (kind === 'peer-unavailable') {
        // No display under that code (yet): the operator keeps looking.
        absent = true;
        reached = 0;
        handlers.problem(`No dome display is showing ${code} yet. Still looking…`);
      }
      else if (kind === 'network' || kind === 'server-error' || kind === 'socket-error') handlers.problem('No way through to the linking service just now; trying again.');
    });
  };
  void import('peerjs').then(({ Peer: PeerClass }) => join(PeerClass))
    .catch(() => handlers.problem('The linking code could not be loaded (no connection?).'));

  // Keep looking, keep the line warm, and notice silence.
  const tick = window.setInterval(() => {
    if (closed) return;
    if (!via) {
      if (reached && !absent && performance.now() - reached > 9000) {
        reached = 0;
        handlers.problem(BLOCKED);
      }
      if (!display) {
        channel?.postMessage({ k: 'hello' });
        if (++retry % 3 === 0) dial();
      }
      return;
    }
    say({ k: 'ping' });
    if (performance.now() - heard > SILENCE_MS) {
      if (via === 'peer') conn?.close();
      conn = null;
      dropped();
    }
  }, 1000);
  if (!display) channel?.postMessage({ k: 'hello' });

  return {
    send: say,
    close: () => {
      closed = true;
      window.clearInterval(tick);
      channel?.close();
      conn?.close();
      peer?.destroy();
      via = null;
    },
  };
}
