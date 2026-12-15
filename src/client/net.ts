// Połączenie z serwerem meczowym przez WebSocket.
import { Command, Mode } from '../sim/game';
import { MapParams } from '../sim/mapgen';
import { ChatMsg, ClientMsg, KoronaInfo, KoronaLobby, KoronaMe, LoadInfo, LobbyPlayer, MatchOptions, ServerMsg, Snapshot, StartMsg, chunks, decodeSnapshot } from '../net/protocol';
import type { ReplayData, SaveData } from '../sim/game';

export interface LobbyState { code: string; you: number; host: number; players: LobbyPlayer[]; params: MapParams; mode: Mode; opts: MatchOptions; load?: LoadInfo; /** 0.64: Korona w sesjach. */ kor?: KoronaLobby; }

export interface NetHandlers {
  lobby(l: LobbyState): void;
  start(s: StartMsg): void;
  snapshot(s: Snapshot): void;
  chat(m: ChatMsg): void;
  error(text: string): void;
  closed(): void;
  /** Zapis gry sieciowej (ręczny albo autozapis) i pauza. */
  saved?(data: SaveData, auto: boolean): void;
  paused?(on: boolean, by: string): void;
  /** Odpowiedź na sygnał życia (opóźnienie) i obecność graczy w grze. */
  pong?(ts: number): void;
  presence?(players: { name: string; on: boolean; ago: number }[]): void;
  /** Plik powtórki trwającej gry (złożony z kawałków). */
  replay?(data: ReplayData): void;
  /** Korona: wejście przyjęte i stan świata. */
  kwelcome?(m: Extract<ServerMsg, { t: 'kwelcome' }>): void;
  kinfo?(info: KoronaInfo): void;
  kme?(me: KoronaMe): void;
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
    else if (m.t === 'paused') this.h.paused?.(m.on, m.by);
    else if (m.t === 'pong') this.h.pong?.(m.ts);
    else if (m.t === 'presence') this.h.presence?.(m.players);
    else if (m.t === 'kwelcome') this.h.kwelcome?.(m);
    else if (m.t === 'kinfo') this.h.kinfo?.(m.info);
    else if (m.t === 'kme') this.h.kme?.(m.me);
    else if (m.t === 'replaypart') {
      if (m.i === 0 || this.rparts.length !== m.n) this.rparts = Array(m.n).fill(null);
      this.rparts[m.i] = m.part;
      if (this.rparts.some(x => x === null)) return;
      const text = this.rparts.join(''); this.rparts = [];
      try { this.h.replay?.(JSON.parse(text)); } catch (err) { console.warn('Zła powtórka', err); }
    }
    else if (m.t === 'savepart') {
      // zapis przychodzi w kawałkach; składamy go po identyfikatorze
      const buf = this.parts.get(m.id) ?? Array(m.n).fill(null);
      buf[m.i] = m.part; this.parts.set(m.id, buf);
      if (buf.some(x => x === null)) return;
      this.parts.delete(m.id);
      try { this.h.saved?.(JSON.parse(buf.join('')), m.auto); } catch (err) { console.warn('Zły zapis', err); }
    }
  }
  private parts = new Map<number, (string | null)[]>();
  private rparts: (string | null)[] = [];

  /** Gospodarz w poczekalni wysyła zapis do kontynuacji (w kawałkach). */
  sendSave(data: SaveData) {
    const parts = chunks(JSON.stringify(data));
    parts.forEach((part, i) => this.send({ t: 'loadpart', i, n: parts.length, part }));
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
