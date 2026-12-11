import net from 'node:net';

interface CacheRecord {
  value: string;
  expiresAt: number | null;
}

export interface EphemeralRedisServer {
  url: string;
  close: () => Promise<void>;
}

function parseRespCommands(buffer: Buffer): { commands: string[][]; rest: Buffer } {
  const commands: string[][] = [];
  let offset = 0;

  while (offset < buffer.length) {
    if (buffer[offset] !== 42) {
      // Inline command fallback
      const nl = buffer.indexOf('\r\n', offset);
      if (nl === -1) break;
      const line = buffer.subarray(offset, nl).toString('utf8').trim();
      if (line.length > 0) {
        commands.push(line.split(/\s+/));
      }
      offset = nl + 2;
      continue;
    }

    const headerEnd = buffer.indexOf('\r\n', offset);
    if (headerEnd === -1) break;
    const count = Number.parseInt(buffer.subarray(offset + 1, headerEnd).toString('utf8'), 10);
    if (!Number.isInteger(count) || count < 0) break;

    let cursor = headerEnd + 2;
    const args: string[] = [];
    let incomplete = false;

    for (let i = 0; i < count; i += 1) {
      if (cursor >= buffer.length || buffer[cursor] !== 36) {
        incomplete = true;
        break;
      }
      const lenEnd = buffer.indexOf('\r\n', cursor);
      if (lenEnd === -1) {
        incomplete = true;
        break;
      }
      const len = Number.parseInt(buffer.subarray(cursor + 1, lenEnd).toString('utf8'), 10);
      const bodyStart = lenEnd + 2;
      const bodyEnd = bodyStart + len;
      if (bodyEnd + 2 > buffer.length) {
        incomplete = true;
        break;
      }
      args.push(buffer.subarray(bodyStart, bodyEnd).toString('utf8'));
      cursor = bodyEnd + 2;
    }

    if (incomplete) break;
    commands.push(args);
    offset = cursor;
  }

  return { commands, rest: buffer.subarray(offset) };
}

function encodeBulkString(val: string | null): string {
  if (val === null) return '$-1\r\n';
  const byteLen = Buffer.byteLength(val, 'utf8');
  return `$${byteLen}\r\n${val}\r\n`;
}

export async function isTcpReachable(host: string, port: number, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: timeoutMs }, () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

/**
 * Starts a minimal in-process RESP2 server on 127.0.0.1 for E2E runs when
 * no external Redis instance is running on localhost:6379.
 */
export async function startEphemeralRedis(): Promise<EphemeralRedisServer> {
  const store = new Map<string, CacheRecord>();

  const getActive = (key: string): CacheRecord | null => {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry;
  };

  const handleCommand = (args: string[]): string => {
    const cmd = (args[0] ?? '').toUpperCase();

    switch (cmd) {
      case 'PING':
        return args[1] ? encodeBulkString(args[1]) : '+PONG\r\n';
      case 'AUTH':
      case 'SELECT':
      case 'CLIENT':
      case 'QUIT':
        return '+OK\r\n';
      case 'INFO':
        return encodeBulkString('# Server\r\nredis_version:7.0.0\r\n');
      case 'GET': {
        const rec = getActive(args[1] ?? '');
        return encodeBulkString(rec ? rec.value : null);
      }
      case 'SET': {
        const key = args[1] ?? '';
        const value = args[2] ?? '';
        let expiresAt: number | null = null;
        for (let i = 3; i < args.length; i += 1) {
          const opt = (args[i] ?? '').toUpperCase();
          if (opt === 'EX' && args[i + 1]) {
            expiresAt = Date.now() + Number.parseInt(args[i + 1]!, 10) * 1000;
            i += 1;
          } else if (opt === 'PX' && args[i + 1]) {
            expiresAt = Date.now() + Number.parseInt(args[i + 1]!, 10);
            i += 1;
          }
        }
        store.set(key, { value, expiresAt });
        return '+OK\r\n';
      }
      case 'SETEX': {
        const key = args[1] ?? '';
        const ttlSec = Number.parseInt(args[2] ?? '0', 10);
        const value = args[3] ?? '';
        store.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
        return '+OK\r\n';
      }
      case 'DEL': {
        let removed = 0;
        for (const key of args.slice(1)) {
          if (store.delete(key)) removed += 1;
        }
        return `:${removed}\r\n`;
      }
      case 'EXISTS': {
        let count = 0;
        for (const key of args.slice(1)) {
          if (getActive(key) !== null) count += 1;
        }
        return `:${count}\r\n`;
      }
      case 'INCR': {
        const key = args[1] ?? '';
        const rec = getActive(key);
        const next = (rec ? Number.parseInt(rec.value, 10) || 0 : 0) + 1;
        store.set(key, { value: String(next), expiresAt: rec?.expiresAt ?? null });
        return `:${next}\r\n`;
      }
      case 'EXPIRE': {
        const key = args[1] ?? '';
        const ttlSec = Number.parseInt(args[2] ?? '0', 10);
        const rec = getActive(key);
        if (!rec) return ':0\r\n';
        rec.expiresAt = Date.now() + ttlSec * 1000;
        return ':1\r\n';
      }
      case 'TTL': {
        const rec = getActive(args[1] ?? '');
        if (!rec) return ':-2\r\n';
        if (rec.expiresAt === null) return ':-1\r\n';
        return `:${Math.max(0, Math.ceil((rec.expiresAt - Date.now()) / 1000))}\r\n`;
      }
      case 'EVAL': {
        // Supports INCR_WITH_EXPIRE_LUA used by RedisService.incrementWithExpiry
        const key = args[3] ?? '';
        const ttlSec = Number.parseInt(args[4] ?? '60', 10);
        const rec = getActive(key);
        const next = (rec ? Number.parseInt(rec.value, 10) || 0 : 0) + 1;
        const expiresAt = next === 1 ? Date.now() + ttlSec * 1000 : (rec?.expiresAt ?? null);
        store.set(key, { value: String(next), expiresAt });
        return `:${next}\r\n`;
      }
      default:
        return '+OK\r\n';
    }
  };

  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    let pending = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      const { commands, rest } = parseRespCommands(pending);
      pending = rest;
      for (const cmd of commands) {
        socket.write(handleCommand(cmd));
      }
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address() as net.AddressInfo;
  return {
    url: `redis://127.0.0.1:${address.port}/0`,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) {
          socket.destroy();
        }
        sockets.clear();
        server.close(() => resolve());
      }),
  };
}
