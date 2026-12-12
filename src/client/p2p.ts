// Gra przez przeglądarkę, bez serwera: gospodarz prowadzi mecz u siebie (ten sam RoomServer co serwer Node.js),
// a gracze łączą się z nim bezpośrednio przez WebRTC. Do zestawienia połączenia służy darmowy pośrednik PeerJS
// (wymienia tylko adresy; sama gra płynie prosto między przeglądarkami).
import Peer, { DataConnection, PeerOptions } from 'peerjs';
import { Conn, RoomServer } from '../net/rooms';
import { ClientMsg } from '../net/protocol';
import { LinkEvents, LinkFactory } from './net';

const PREFIX = 'korona-rts-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const randomCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

/** Ustawienia pośrednika i serwerów STUN. ?peer=host:port wskazuje własnego pośrednika (np. do testów). */
function options(): PeerOptions {
  const config: RTCConfiguration = {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  };
  const own = new URLSearchParams(location.search).get('peer');
  if (own) {
    const [host, port] = own.split(':');
    return { host, port: Number(port || 9000), path: '/', secure: location.protocol === 'https:' && host !== 'localhost', config, debug: 1 };
  }
  return { config, debug: 1 };
}

const peerError = (e: { type?: string }): string => {
  switch (e.type) {
    case 'peer-unavailable': return 'Nie ma gry o takim kodzie. Sprawdź kod; gospodarz musi mieć otwartą kartę z grą.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
      return 'Brak połączenia z pośrednikiem PeerJS (0.peerjs.com). Sprawdź internet albo spróbuj za chwilę.';
    case 'browser-incompatible': return 'Ta przeglądarka nie obsługuje WebRTC.';
    default: return `Błąd połączenia (${e.type ?? 'nieznany'}).`;
  }
};

/** Łącze gracza do gospodarza o danym kodzie. */
export function joinLink(code: string): LinkFactory {
  return (ev: LinkEvents) => {
    const peer = new Peer(options());
    let dc: DataConnection | null = null, opened = false, done = false;
    const fail = (text: string) => { if (done) return; done = true; ev.error(text); try { peer.destroy(); } catch { /* */ } };
    const timer = setTimeout(() => { if (!opened) fail('Nie udało się połączyć z gospodarzem (sieć może blokować połączenia bezpośrednie). Spróbujcie innej sieci albo gry przez serwer.'); }, 20000);
    peer.on('open', () => {
      dc = peer.connect(PREFIX + code.toUpperCase(), { serialization: 'raw', reliable: true });
      dc.on('open', () => { opened = true; clearTimeout(timer); ev.open(); });
      dc.on('data', d => ev.message(d as string | ArrayBuffer | ArrayBufferView));
      dc.on('close', () => { if (done) return; done = true; clearTimeout(timer); if (opened) ev.close(true); else ev.error('Gospodarz odrzucił połączenie.'); });
      dc.on('error', e => fail(peerError(e as { type?: string })));
    });
    peer.on('error', e => { clearTimeout(timer); fail(peerError(e)); });
    return {
      send: t => { if (dc?.open) dc.send(t); },
      close: () => { done = true; clearTimeout(timer); try { dc?.close(); peer.destroy(); } catch { /* */ } },
    };
  };
}

/**
 * Gospodarz w przeglądarce: rezerwuje kod u pośrednika, prowadzi pokój i mecz, przyjmuje graczy.
 * Zwraca łącze dla własnego klienta (pętla bez sieci). onCode podaje kod pokoju, gdy jest gotowy.
 */
export function hostLink(onCode: (code: string) => void): LinkFactory {
  return (ev: LinkEvents) => {
    let peer: Peer | null = null, server: RoomServer | null = null, closed = false, tries = 0;
    const peers = new Set<DataConnection>();
    // łącze gospodarza do własnego pokoju: komunikaty przechodzą asynchronicznie, jak przez sieć
    const self: Conn = { send: d => queueMicrotask(() => { if (!closed) ev.message(d); }), isOpen: () => !closed, buffered: () => 0 };
    const start = () => {
      const code = randomCode();
      peer = new Peer(PREFIX + code, options());
      peer.on('open', () => {
        server = new RoomServer({ fixedCode: code, log: (...a) => console.info('[gospodarz]', ...a) });
        onCode(code);
        ev.open();
      });
      peer.on('connection', dc => {
        peers.add(dc);
        const conn: Conn = { send: d => dc.send(d), isOpen: () => dc.open, buffered: () => dc.dataChannel?.bufferedAmount ?? 0 };
        dc.on('data', d => { if (typeof d !== 'string' || !server) return; let m: ClientMsg; try { m = JSON.parse(d); } catch { return; } server.handle(conn, m); });
        dc.on('close', () => { peers.delete(dc); server?.leave(conn); });
        dc.on('error', () => { peers.delete(dc); server?.leave(conn); });
      });
      peer.on('error', e => {
        // kod zajęty: losujemy inny
        if (e.type === 'unavailable-id' && tries++ < 5) { peer?.destroy(); start(); return; }
        if (!server) { closed = true; ev.error(peerError(e)); }
      });
      peer.on('disconnected', () => { if (!closed) try { peer?.reconnect(); } catch { /* */ } });
    };
    start();
    return {
      send: t => { if (!server || closed) return; let m: ClientMsg; try { m = JSON.parse(t); } catch { return; } queueMicrotask(() => server?.handle(self, m)); },
      close: () => { closed = true; server?.stop(); for (const dc of peers) try { dc.close(); } catch { /* */ } try { peer?.destroy(); } catch { /* */ } },
    };
  };
}
