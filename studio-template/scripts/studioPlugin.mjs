import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

/**
 * Local-only Vite middleware for real `.gamestudio/game-bible/*.md` sync,
 * conflict recovery, linked design values (`studio-values-1`), and SSE live events.
 * Strictly bound to loopback with Origin/Host checks — never executes shell commands.
 */
export function studioLocalPlugin(options = {}) {
  const workspaceDir = resolve(options.workspaceDir || process.cwd(), '.gamestudio');
  const bibleDir = join(workspaceDir, 'game-bible');
  const recoveryDir = join(workspaceDir, 'markdown-recovery');
  const statePath = join(workspaceDir, '.sync-state.json');
  const valuesPath = join(workspaceDir, 'values.json');
  const sseClients = new Set();

  function ensureDirs() {
    mkdirSync(bibleDir, { recursive: true });
    mkdirSync(recoveryDir, { recursive: true });
  }

  function sha(text) {
    return createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 16);
  }

  function writeAtomic(filePath, content) {
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    if (existsSync(filePath)) {
      try {
        writeFileSync(`${filePath}.bak`, readFileSync(filePath));
      } catch {
        // Best-effort backup
      }
    }
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, filePath);
  }

  function readState() {
    try {
      if (existsSync(statePath)) return JSON.parse(readFileSync(statePath, 'utf8'));
    } catch {
      try {
        if (existsSync(`${statePath}.bak`)) return JSON.parse(readFileSync(`${statePath}.bak`, 'utf8'));
      } catch {
        // Fallback to clean state
      }
    }
    return { hashes: {}, updatedAt: null };
  }

  function safeFileName(slug) {
    const clean = String(slug || 'doc')
      .replace(/[^a-zA-Z0-9._-\s]/g, '-')
      .replace(/\s+/g, '-')
      .slice(0, 80);
    return clean.endsWith('.md') ? clean : `${clean || 'doc'}.md`;
  }

  function broadcast(event, payload) {
    const line = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(line);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function readJsonBody(req, limitBytes = 2_000_000) {
    return new Promise((resolveBody, rejectBody) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > limitBytes) {
          rejectBody(new Error('Body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          resolveBody(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          rejectBody(new Error('Invalid JSON'));
        }
      });
      req.on('error', rejectBody);
    });
  }

  function isAllowedOrigin(req) {
    const host = req.headers.host || '';
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host)) return false;
    const origin = req.headers.origin;
    if (!origin) return req.method === 'GET';
    return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  }

  function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
  }

  function attach(middlewares) {
    middlewares.use(async (req, res, next) => {
      const url = (req.url || '').split('?')[0];
      if (!url.startsWith('/api/')) return next();
      if (!isAllowedOrigin(req)) return sendJson(res, 403, { error: 'Forbidden origin' });

      if (url === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, mode: 'local-vite', workspace: '.gamestudio' });
      }

      if (url === '/api/events' && req.method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.write(`event: hello\ndata: ${JSON.stringify({ ok: true, mode: 'local-vite' })}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (url === '/api/studio/markdown' && req.method === 'GET') {
        ensureDirs();
        const files = readdirSync(bibleDir)
          .filter((f) => f.endsWith('.md'))
          .map((fileName) => {
            const full = join(bibleDir, fileName);
            const content = readFileSync(full, 'utf8');
            return { fileName, hash: sha(content), bytes: Buffer.byteLength(content, 'utf8'), content };
          });
        const state = readState();
        return sendJson(res, 200, { files, lastSyncAt: state.updatedAt, directory: '.gamestudio/game-bible/' });
      }

      if (url === '/api/studio/markdown/sync' && req.method === 'POST') {
        try {
          ensureDirs();
          const body = await readJsonBody(req);
          const docs = Array.isArray(body.docs) ? body.docs : [];
          const state = readState();
          const conflicts = [];
          const imported = [];
          const published = [];

          for (const doc of docs) {
            const fileName = safeFileName(doc.fileName || doc.slug || doc.id);
            const full = join(bibleDir, fileName);
            const studioText = String(doc.markdown || '');
            const studioHash = sha(studioText);
            const lastSyncedHash = state.hashes[fileName] || null;
            const diskExists = existsSync(full);
            const diskText = diskExists ? readFileSync(full, 'utf8') : null;
            const diskHash = diskText !== null ? sha(diskText) : null;

            if (!diskExists) {
              writeAtomic(full, studioText);
              state.hashes[fileName] = studioHash;
              published.push(fileName);
            } else if (diskHash === studioHash) {
              state.hashes[fileName] = studioHash;
            } else if (lastSyncedHash && diskHash === lastSyncedHash) {
              // Only Studio changed -> publish safely
              writeAtomic(full, studioText);
              state.hashes[fileName] = studioHash;
              published.push(fileName);
            } else if (lastSyncedHash && studioHash === lastSyncedHash) {
              // Only external file changed -> import cleanly
              state.hashes[fileName] = diskHash;
              imported.push({ id: doc.id, fileName, markdown: diskText });
            } else {
              // Both changed -> surface conflict without overwriting either
              conflicts.push({
                id: doc.id,
                title: doc.title || basename(fileName, '.md'),
                fileName,
                studioMarkdown: studioText,
                diskMarkdown: diskText,
              });
            }
          }

          state.updatedAt = new Date().toISOString();
          writeAtomic(statePath, JSON.stringify(state, null, 2));
          broadcast('patch', { kind: 'markdown-sync', published, importedCount: imported.length, conflicts: conflicts.length });
          return sendJson(res, 200, { published, imported, conflicts, lastSyncAt: state.updatedAt });
        } catch (err) {
          return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Sync failed' });
        }
      }

      if (url === '/api/studio/markdown/resolve' && req.method === 'POST') {
        try {
          ensureDirs();
          const body = await readJsonBody(req);
          const fileName = safeFileName(body.fileName);
          const choice = body.choice === 'use-markdown' ? 'use-markdown' : 'keep-studio';
          const full = join(bibleDir, fileName);
          const state = readState();

          if (choice === 'keep-studio') {
            if (existsSync(full)) {
              const stamp = Date.now();
              writeAtomic(join(recoveryDir, `${stamp}-${fileName}`), readFileSync(full, 'utf8'));
            }
            const nextText = String(body.studioMarkdown || '');
            writeAtomic(full, nextText);
            state.hashes[fileName] = sha(nextText);
            state.updatedAt = new Date().toISOString();
            writeAtomic(statePath, JSON.stringify(state, null, 2));
            return sendJson(res, 200, { resolved: fileName, choice, markdown: nextText, lastSyncAt: state.updatedAt });
          }

          const diskText = existsSync(full) ? readFileSync(full, 'utf8') : '';
          state.hashes[fileName] = sha(diskText);
          state.updatedAt = new Date().toISOString();
          writeAtomic(statePath, JSON.stringify(state, null, 2));
          return sendJson(res, 200, { resolved: fileName, choice, markdown: diskText, lastSyncAt: state.updatedAt });
        } catch (err) {
          return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Resolve failed' });
        }
      }

      if (url === '/api/studio/markdown/rename' && req.method === 'POST') {
        try {
          ensureDirs();
          const body = await readJsonBody(req);
          const oldFile = safeFileName(body.oldFileName);
          const newFile = safeFileName(body.newFileName);
          if (oldFile === newFile) {
            return sendJson(res, 200, { renamed: false, fileName: newFile });
          }
          const oldPath = join(bibleDir, oldFile);
          const newPath = join(bibleDir, newFile);
          if (existsSync(newPath)) {
            return sendJson(res, 409, { error: `A file named ${newFile} already exists.` });
          }
          const state = readState();
          if (existsSync(oldPath)) {
            renameSync(oldPath, newPath);
          } else if (typeof body.markdown === 'string') {
            writeAtomic(newPath, body.markdown);
          }
          if (state.hashes[oldFile]) {
            state.hashes[newFile] = state.hashes[oldFile];
            delete state.hashes[oldFile];
          }
          state.updatedAt = new Date().toISOString();
          writeAtomic(statePath, JSON.stringify(state, null, 2));
          broadcast('patch', { kind: 'markdown-rename', oldFile, newFile });
          return sendJson(res, 200, { renamed: true, oldFileName: oldFile, fileName: newFile, lastSyncAt: state.updatedAt });
        } catch (err) {
          return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Rename failed' });
        }
      }

      if (url === '/api/studio/values' && req.method === 'GET') {
        ensureDirs();
        try {
          if (existsSync(valuesPath)) {
            return sendJson(res, 200, JSON.parse(readFileSync(valuesPath, 'utf8')));
          }
        } catch {
          // ignore
        }
        return sendJson(res, 200, { records: null });
      }

      if (url === '/api/studio/values' && req.method === 'POST') {
        try {
          ensureDirs();
          const body = await readJsonBody(req);
          writeAtomic(valuesPath, JSON.stringify({ updatedAt: new Date().toISOString(), ...body }, null, 2));
          broadcast('patch', { kind: 'values-updated' });
          return sendJson(res, 200, { ok: true, path: '.gamestudio/values.json' });
        } catch (err) {
          return sendJson(res, 400, { error: err instanceof Error ? err.message : 'Failed to save values' });
        }
      }

      return next();
    });
  }

  return {
    name: 'open-studio-local-sync',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}
