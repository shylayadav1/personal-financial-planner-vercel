import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function localProfilePersistencePlugin(): Plugin {
  const dataDir = path.resolve(__dirname, '.local-data');
  const dataFile = path.join(dataDir, 'profiles.json');

  return {
    name: 'local-profile-persistence',
    configureServer(server) {
      server.middlewares.use('/api/profiles', (req, res, next) => {
        if (req.method === 'GET') {
          try {
            if (!fs.existsSync(dataFile)) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ exists: false, data: null }));
              return;
            }
            const raw = fs.readFileSync(dataFile, 'utf-8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ exists: true, data: JSON.parse(raw) }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              fs.mkdirSync(dataDir, { recursive: true });
              fs.writeFileSync(dataFile, JSON.stringify(parsed, null, 2), 'utf-8');
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true, savedAt: new Date().toISOString() }));
            } catch (err) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localProfilePersistencePlugin()],
});
