// Połączenie z serwerem meczowym przez WebSocket.
import { Command, Mode } from '../sim/game';
import { MapParams } from '../sim/mapgen';
import { ChatMsg, ClientMsg, LobbyPlayer, MatchOptions, ServerMsg, Snapshot, StartMsg, decodeSnapshot } from '../net/protocol';

export interface LobbyState { code: string; you: number; host: number; players: LobbyPlayer[]; params: MapParams; mode: Mode; opts: MatchOptions; }

export interface NetHandlers {
  lobby(l: LobbyState): void;
  start(s: StartMsg): void;
  snapshot(s: Snapshot): void;
  chat(m: ChatMsg): void;
  error(text: string): void;
  closed(): void;
}

/** Domyślny adres serwera: ten sam host, z którego otwarto grę, albo lokalny serwer. */
/** Strona leży na hostingu statycznym (GitHub Pages, claude.ai): serwera gry nie ma pod tym samym adresem. */
export function staticHost(): boolean {
  const h = location.hostname;
  return !location.protocol.startsWith('http') || /(^|\.)(github\.io|claude\.ai|claudeusercontent\.com)$/.test(h);
}

/**
 * Adres serwera gry. Kolejność: parametr w linku (?serwer=wss://…), potem ten sam host co strona
 * (gdy grę serwuje serwer meczowy), a na hostingu statycznym pusty adres do wpisania.
 */
export function defaultServerUrl(): string {
  const fromLink = new URLSearchParams(location.search).get('serwer');
  if (fromLink) return fromLink.includes('://') ? fromLink : `wss://${fromLink.replace(/\/+$/, '')}/ws`;
  const { protocol, host } = location;
  if (!staticHost()) return `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/ws`;
  return location.hostname.endsWith('github.io') ? '' : 'ws://localhost:8080/ws';
}

/** Łącze do pokoju: WebSocket do serwera, kanał WebRTC do gospodarza albo pętla w przeglądarce gospodarza. */
export interface Link {
  send(text: string): void;
  close(): void;
}
/** Zdarzenia łącza zgłaszane klientowi. */
export interface LinkEvents { open(): void; message(data: string | ArrayBuffer | ArrayBufferView): void; close(wasOpen: boolean): void; error(text: string): void; }
export type LinkFactory = (ev: LinkEvents) => Link;

export class NetClient {
  private link: Link | null = null;
  private open = false;
  private queue: ClientMsg[] = [];

  constructor(private readonly h: NetHandlers) {}

  get connected() { return !!this.link && this.open; }

  /** Połączenie z serwerem meczowym przez WebSocket. */
  connect(url: string) {
    this.connectWith(ev => {
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch { setTimeout(() => ev.error('Niepoprawny adres serwera')); return { send() {}, close() {} }; }
      ws.binaryType = 'arraybuffer';
      let opened = false;
      ws.onopen = () => { opened = true; ev.open(); };
      ws.onmessage = e => ev.message(e.data);
      ws.onclose = () => {
        if (!opened) ev.error('Nie można połączyć z serwerem. Uruchom go poleceniem npm start i otwórz grę z jego adresu.');
        else ev.close(true);
      };
      return { send: t => ws.send(t), close: () => { try { ws.close(); } catch { /* już zamknięte */ } } };
    });
  }

  /** Połączenie dowolnym łączem (WebRTC, pętla gospodarza). */
  connectWith(make: LinkFactory) {
    this.close();
    let me: Link | null = null;
    const alive = () => this.link === me;
    me = make({
      open: () => { if (!alive()) return; this.open = true; for (const m of this.queue.splice(0)) me!.send(JSON.stringify(m)); },
      message: data => { if (alive()) this.receive(data); },
      close: wasOpen => { if (!alive()) return; this.link = null; this.open = false; if (wasOpen) this.h.closed(); },
      error: text => { if (!alive()) return; this.link = null; this.open = false; this.h.error(text); },
    });
    this.link = me;
  }

  private receive(data: string | ArrayBuffer | ArrayBufferView) {
    // migawki przychodzą jako ramki binarne, reszta jako JSON
    if (typeof data !== 'string') {
      try { this.h.snapshot(decodeSnapshot(data)); } catch (err) { console.warn('Zła migawka', err); }
      return;
    }
    let m: ServerMsg;
    try { m = JSON.parse(data); } catch { return; }
    if (m.t === 'chat') this.h.chat(m);
    else if (m.t === 'lobby') this.h.lobby(m);
    else if (m.t === 'start') this.h.start(m);
    else if (m.t === 'error') this.h.error(m.text);
  }

  send(m: ClientMsg) {
    if (this.connected) this.link!.send(JSON.stringify(m));
    else this.queue.push(m);
  }

  command(c: Command) { this.send({ t: 'cmd', c }); }

  close() {
    const l = this.link;
    this.link = null; this.open = false; this.queue = [];
    if (l) l.close();
  }
}
