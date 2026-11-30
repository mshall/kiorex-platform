import { createServer as netServer, type AddressInfo, type Socket } from 'node:net';
import { createServer as tlsServer, TLSSocket } from 'node:tls';

/** Local SMTP server for contract tests (EHLO, STARTTLS, AUTH PLAIN / LOGIN, MAIL, RCPT, DATA). Records accepted messages; `rejectRcpt` simulates a 550, `tempFail` a 451. */
export interface SmtpMock { port: number; messages: Array<{ from: string; to: string[]; data: string; user?: string }>; commands: string[]; close(): Promise<void> }
export interface SmtpMockOpts { user?: string; password?: string; tls?: { key: string; cert: string }; mode?: 'plain' | 'starttls' | 'implicit'; rejectRcpt?: boolean; tempFail?: boolean; authMechs?: Array<'PLAIN' | 'LOGIN'> }

export async function startSmtpMock(o: SmtpMockOpts = {}): Promise<SmtpMock> {
  const messages: SmtpMock['messages'] = []; const commands: string[] = []; const mode = o.mode ?? 'plain';
  const handle = (sock: Socket) => {
    let cur: Socket = sock; let secure = mode === 'implicit'; let authed = !o.user; let buf = ''; let from = ''; const to: string[] = []; let inData = false; let data = ''; let login: 'user' | 'pass' | null = null; let who = '';
    const w = (s: string) => cur.write(`${s}\r\n`);
    const onLine = (line: string) => {
      if (inData) { if (line === '.') { inData = false; messages.push({ from, to: [...to], data, user: authed && o.user ? who : undefined }); data = ''; w('250 2.0.0 queued as MOCK1'); } else data += `${line.startsWith('..') ? line.slice(1) : line}\n`; return; }
      if (login) { if (login === 'user') { who = Buffer.from(line, 'base64').toString(); login = 'pass'; w('334 UGFzc3dvcmQ6'); } else { login = null; authed = Buffer.from(line, 'base64').toString() === o.password; w(authed ? '235 2.7.0 ok' : '535 5.7.8 bad credentials'); } return; }
      const u = line.toUpperCase(); commands.push(u.startsWith('AUTH') ? 'AUTH' : u.split(' ')[0]);
      if (u.startsWith('EHLO')) cur.write(`250-mock.smtp\r\n${mode === 'starttls' && !secure ? '250-STARTTLS\r\n' : ''}${o.user && (secure || mode === 'plain') ? `250-AUTH ${(o.authMechs ?? ['PLAIN', 'LOGIN']).join(' ')}\r\n` : ''}250 8BITMIME\r\n`);
      else if (u === 'STARTTLS') {
        w('220 go ahead'); sock.removeAllListeners('data');
        const t = new TLSSocket(sock, { isServer: true, key: o.tls!.key, cert: o.tls!.cert }); t.setEncoding('utf8'); t.on('data', onData); t.on('error', () => undefined); cur = t as unknown as Socket; secure = true; buf = '';
      }
      else if (u.startsWith('AUTH PLAIN')) { const [, user, pass] = Buffer.from(line.split(' ')[2] ?? '', 'base64').toString().split('\0'); who = user; authed = user === o.user && pass === o.password; w(authed ? '235 2.7.0 ok' : '535 5.7.8 bad credentials'); }
      else if (u === 'AUTH LOGIN') { login = 'user'; w('334 VXNlcm5hbWU6'); }
      else if (u.startsWith('MAIL FROM:')) { if (!authed) { w('530 5.7.0 authentication required'); return; } from = /<([^>]*)>/.exec(line)?.[1] ?? ''; to.length = 0; w('250 ok'); }
      else if (u.startsWith('RCPT TO:')) { if (o.tempFail) { w('451 4.3.0 try later'); return; } if (o.rejectRcpt) { w('550 5.1.1 no such user'); return; } to.push(/<([^>]*)>/.exec(line)?.[1] ?? ''); w('250 ok'); }
      else if (u === 'DATA') { inData = true; data = ''; w('354 end with <CRLF>.<CRLF>'); }
      else if (u === 'QUIT') { w('221 bye'); cur.end(); }
      else w('502 not implemented');
    };
    const onData = (d: string) => { buf += d; let i: number; while ((i = buf.indexOf('\r\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); onLine(line); } };
    sock.setEncoding('utf8'); sock.on('data', onData); sock.on('error', () => undefined);
    w('220 mock.smtp ESMTP');
  };
  const server = mode === 'implicit' ? tlsServer({ key: o.tls!.key, cert: o.tls!.cert }, handle as never) : netServer(handle);
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return { port: (server.address() as AddressInfo).port, messages, commands, close: () => new Promise<void>((ok) => { server.close(() => ok()); setTimeout(ok, 300); }) };
}
