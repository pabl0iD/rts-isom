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

export class NetClient {
  private ws: WebSocket | null = null;
  private queue: ClientMsg[] = [];

  constructor(private readonly h: NetHandlers) {}

  get connected() { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }

  connect(url: string) {
    this.close();
    let ws: WebSocket;
    try { ws = new WebSocket(url); } catch { this.h.error('Niepoprawny adres serwera'); return; }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    let opened = false;
    ws.onopen = () => { opened = true; for (const m of this.queue.splice(0)) ws.send(JSON.stringify(m)); };
    ws.onmessage = e => {
      // migawki przychodzą jako ramki binarne, reszta jako JSON
      if (e.data instanceof ArrayBuffer) {
        try { this.h.snapshot(decodeSnapshot(e.data)); } catch (err) { console.warn('Zła migawka', err); }
        return;
      }
      let m: ServerMsg;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.t === 'chat') this.h.chat(m);
      else if (m.t === 'lobby') this.h.lobby(m);
      else if (m.t === 'start') this.h.start(m);
      else if (m.t === 'error') this.h.error(m.text);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!opened) this.h.error('Nie można połączyć z serwerem. Uruchom go poleceniem npm start i otwórz grę z jego adresu.');
      else this.h.closed();
    };
  }

  send(m: ClientMsg) {
    if (this.connected) this.ws!.send(JSON.stringify(m));
    else this.queue.push(m);
  }

  command(c: Command) { this.send({ t: 'cmd', c }); }

  close() {
    const ws = this.ws;
    this.ws = null; this.queue = [];
    if (ws) { try { ws.close(); } catch { /* już zamknięte */ } }
  }
}
