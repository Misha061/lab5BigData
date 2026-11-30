import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZooKeeperEngine } from './server/zkEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const engine = new ZooKeeperEngine();

app.get('/api/zk/state', (_req, res) => {
  res.json(engine.getSnapshot());
});

app.post('/api/zk/workers/add', (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : undefined;
    const participateElection = req.body?.participateElection !== false;
    const worker = engine.spawnWorker(name, participateElection);
    res.json({ ok: true, worker, snapshot: engine.getSnapshot() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Ошибка добавления worker' });
  }
});

app.post('/api/zk/workers/:id/kill', (req, res) => {
  const workerId = req.params.id;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Примусове завершення процесу (Ctrl+C / SIGKILL)';
  const killed = engine.killWorker(workerId, reason);
  if (!killed) {
    res.status(404).json({ ok: false, error: `Worker ${workerId} не найден или уже остановлен` });
    return;
  }
  res.json({ ok: true, worker: killed, snapshot: engine.getSnapshot() });
});

app.post('/api/zk/tasks/push', (req, res) => {
  try {
    const rawCount = Number(req.body?.count ?? 10);
    const count = Number.isFinite(rawCount) ? Math.min(Math.max(1, Math.floor(rawCount)), 25) : 10;
    const tasks = engine.pushTasks(count);
    res.json({ ok: true, added: tasks.length, snapshot: engine.getSnapshot() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Ошибка добавления задач' });
  }
});

app.post('/api/zk/election/run', (_req, res) => {
  engine.runElectionForEligible();
  res.json({ ok: true, snapshot: engine.getSnapshot() });
});

app.post('/api/zk/server/toggle', (_req, res) => {
  const running = engine.toggleServer();
  res.json({ ok: true, serverRunning: running, snapshot: engine.getSnapshot() });
});

app.post('/api/zk/scenario/variant8', (_req, res) => {
  engine.runVariant8Scenario();
  res.json({ ok: true, snapshot: engine.getSnapshot() });
});

app.post('/api/zk/reset', (_req, res) => {
  engine.resetCluster();
  res.json({ ok: true, snapshot: engine.getSnapshot() });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
