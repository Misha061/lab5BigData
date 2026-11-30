import type {
  ClusterWorker,
  LogCategory,
  QueueTask,
  Variant8Phase,
  ZkClusterSnapshot,
  ZkLogEntry,
  ZNodeItem,
} from '../src/types/zk.ts';

function formatTime(date = new Date()): string {
  return date.toISOString().slice(11, 23);
}

function padSeq(n: number): string {
  return String(n).padStart(10, '0');
}

export class ZooKeeperEngine {
  private serverRunning = true;
  private readonly port = 2181;
  private readonly tickTime = 2000;
  private zxid = 1;
  private startedAt = Date.now();

  private taskSeq = 0;
  private electionSeq = 0;
  private workerCounter = 0;
  private logCounter = 0;

  private workers: Map<string, ClusterWorker> = new Map();
  private tasks: QueueTask[] = [];
  private logs: ZkLogEntry[] = [];
  private variant8Phase: Variant8Phase = 'idle';
  private variant8Running = false;
  private scenarioTimers: ReturnType<typeof setTimeout>[] = [];
  private tickInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.bootstrapInitialState();
    this.startProcessingLoop();
  }

  private addLog(category: LogCategory, source: string, message: string): void {
    this.logCounter += 1;
    const entry: ZkLogEntry = {
      id: `log-${this.logCounter}`,
      timestamp: formatTime(),
      category,
      source,
      message,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 220) {
      this.logs.length = 220;
    }
  }

  private clearScenarioTimers(): void {
    for (const t of this.scenarioTimers) {
      clearTimeout(t);
    }
    this.scenarioTimers = [];
  }

  private bootstrapInitialState(): void {
    this.clearScenarioTimers();
    this.serverRunning = true;
    this.zxid = 4;
    this.startedAt = Date.now();
    this.taskSeq = 0;
    this.electionSeq = 0;
    this.workerCounter = 0;
    this.workers.clear();
    this.tasks = [];
    this.logs = [];
    this.variant8Phase = 'idle';
    this.variant8Running = false;

    this.addLog('ZK', 'zkServer', 'Apache ZooKeeper запущено (clientPort=2181, tickTime=2000)');
    this.addLog('ZK', 'zkServer', 'Ініціалізовано базові шляхи: /services/workers, /tasks/queue, /election');

    // Seed initial 3 active workers + 4 queued tasks so monitor & diagram are alive on open
    this.spawnWorker('worker-1', true);
    this.spawnWorker('worker-2', true);
    this.spawnWorker('worker-3', true);
  }

  private startProcessingLoop(): void {
    if (this.tickInterval) clearInterval(this.tickInterval);
    this.tickInterval = setInterval(() => {
      if (!this.serverRunning) return;
      this.processQueueTick();
    }, 900);
  }

  private processQueueTick(): void {
    const activeWorkers = Array.from(this.workers.values()).filter(
      (w) => w.status === 'idle' || w.status === 'electing'
    );
    if (activeWorkers.length === 0) return;

    // Sort queued tasks by sequential znode name (guaranteed ZooKeeper queue FIFO order)
    const queued = this.tasks
      .filter((t) => t.status === 'queued')
      .sort((a, b) => a.nodeName.localeCompare(b.nodeName));

    if (queued.length === 0) {
      if (this.variant8Phase === 'leader_elected_queue_active' && this.tasks.length >= 10) {
        const stillWorking = this.tasks.some((t) => t.status !== 'completed');
        if (!stillWorking) {
          this.variant8Phase = 'completed';
          this.variant8Running = false;
          this.addLog(
            'QUEUE',
            'lab_zk',
            'Усі 10 задач у /tasks/queue успішно виконані після відмови worker-3 під час виборів лідера'
          );
        }
      }
      return;
    }

    for (const worker of activeWorkers) {
      if (worker.status === 'processing') continue;
      const nextTask = this.tasks
        .filter((t) => t.status === 'queued')
        .sort((a, b) => a.nodeName.localeCompare(b.nodeName))[0];
      if (!nextTask) break;

      // Atomic get & delete simulation
      nextTask.status = 'processing';
      nextTask.assignedWorker = worker.id;
      worker.status = 'processing';
      worker.currentTaskNode = nextTask.nodeName;
      this.zxid += 1;

      this.addLog(
        'QUEUE',
        worker.id,
        `Worker ${worker.id} забрав задачу ${nextTask.nodeName} (get + delete)`
      );
      this.addLog(
        'QUEUE',
        worker.id,
        `Worker ${worker.id} виконує задачу {"task_id": ${nextTask.taskId}, "work": "${nextTask.work}", "value": ${nextTask.value}}`
      );

      const finishTimer = setTimeout(() => {
        if (!this.serverRunning) return;
        const currentWorker = this.workers.get(worker.id);
        if (!currentWorker || currentWorker.status === 'failed') {
          return;
        }
        nextTask.status = 'completed';
        nextTask.completedAt = Date.now();
        currentWorker.status = 'idle';
        currentWorker.currentTaskNode = null;
        currentWorker.completedCount += 1;

        this.addLog(
          'QUEUE',
          worker.id,
          `Worker ${worker.id} завершив задачу {"task_id": ${nextTask.taskId}, "value": ${nextTask.value}}`
        );

        // Check if Variant 8 finished all tasks
        if (this.variant8Phase === 'leader_elected_queue_active' && this.tasks.length >= 10) {
          const allDone = this.tasks.every((t) => t.status === 'completed');
          if (allDone) {
            this.variant8Phase = 'completed';
            this.variant8Running = false;
            this.addLog(
              'QUEUE',
              'lab_zk',
              'Експеримент Варіанту 8 завершено: чергу оброблено без втрат, лідер працює стабільно'
            );
          }
        }
      }, 1700);
      this.scenarioTimers.push(finishTimer);
    }
  }

  public spawnWorker(customName?: string, participateElection = true): ClusterWorker {
    if (!this.serverRunning) {
      throw new Error('ZooKeeper сервер зупинено');
    }
    this.workerCounter += 1;
    const id = customName || `worker-${this.workerCounter}`;
    const sessionId = `0x100${(this.zxid + this.workerCounter * 17).toString(16)}`;
    this.zxid += 1;

    const worker: ClusterWorker = {
      id,
      host: 'localhost',
      sessionId,
      status: 'idle',
      isLeader: false,
      electionNode: null,
      watchingNode: null,
      currentTaskNode: null,
      completedCount: 0,
      joinedAt: Date.now(),
      failedAt: null,
    };

    this.workers.set(id, worker);
    this.addLog('ZK', id, `Підключено до ZooKeeper на 127.0.0.1:2181 (session ${sessionId})`);
    this.addLog('REGISTRY', 'ServiceRegistry', `Зареєстровано worker ${id} (ephemeral /services/workers/${id})`);

    const activeCount = this.getActiveWorkers().length;
    this.addLog('REGISTRY', 'ChildrenWatch', `Оновлення списку worker, кількість ${activeCount}`);

    if (participateElection) {
      this.enterElection(worker);
    }
    return worker;
  }

  private enterElection(worker: ClusterWorker): void {
    const seqNode = `node-${padSeq(this.electionSeq)}`;
    this.electionSeq += 1;
    this.zxid += 1;
    worker.electionNode = seqNode;
    this.addLog('ELECTION', worker.id, `Створено election node /election/${seqNode}`);
    this.recomputeElection(worker.id);
  }

  private recomputeElection(triggerSource?: string): void {
    const contenders = this.getActiveWorkers()
      .filter((w) => w.electionNode !== null)
      .sort((a, b) => (a.electionNode || '').localeCompare(b.electionNode || ''));

    for (const w of this.workers.values()) {
      if (w.status === 'failed') {
        w.isLeader = false;
        w.watchingNode = null;
      }
    }

    contenders.forEach((w, idx) => {
      if (idx === 0) {
        const becameNewLeader = !w.isLeader;
        w.isLeader = true;
        w.watchingNode = null;
        if (becameNewLeader || w.id === triggerSource) {
          this.addLog('ELECTION', w.id, `Я є лідером ${w.id} (${w.electionNode})`);
          this.addLog('ELECTION', w.id, `Виконую роль лідера ${w.id}`);
        }
      } else {
        w.isLeader = false;
        const predecessor = contenders[idx - 1];
        const newWatch = predecessor.electionNode;
        if (w.watchingNode !== newWatch) {
          w.watchingNode = newWatch;
          this.addLog(
            'ELECTION',
            w.id,
            `Встановлено DataWatch на попередній вузол /election/${newWatch}`
          );
        }
      }
    });
  }

  public killWorker(workerId: string, reason = 'Примусове завершення процесу'): ClusterWorker | null {
    const worker = this.workers.get(workerId);
    if (!worker || worker.status === 'failed') return null;

    const lostElectionNode = worker.electionNode;
    const wasLeader = worker.isLeader;

    // Check which worker was watching this node
    const dependentWatcher = this.getActiveWorkers().find(
      (w) => w.watchingNode === lostElectionNode
    );

    worker.status = 'failed';
    worker.isLeader = false;
    worker.electionNode = null;
    worker.watchingNode = null;
    worker.currentTaskNode = null;
    worker.failedAt = Date.now();
    this.zxid += 2;

    this.addLog('FAULT', workerId, `${reason}: процес ${workerId} зупинено (сесію ${worker.sessionId} закрито)`);
    this.addLog(
      'REGISTRY',
      'ZooKeeper',
      `Ephemeral-вузол /services/workers/${workerId} автоматично видалено`
    );

    if (lostElectionNode) {
      this.addLog(
        'ELECTION',
        'ZooKeeper',
        `Вузол /election/${lostElectionNode} зник із дерева /election (ephemeral)`
      );
    }

    const activeCount = this.getActiveWorkers().length;
    this.addLog('REGISTRY', 'ChildrenWatch', `Оновлення списку worker, кількість ${activeCount}`);

    if (dependentWatcher && lostElectionNode) {
      this.addLog(
        'ELECTION',
        dependentWatcher.id,
        `Попередній вузол ${lostElectionNode} видалено (Event: DELETED), перевіряю лідерство`
      );
    }

    if (wasLeader) {
      this.addLog('FAULT', 'Cluster', `Лідер ${workerId} вибув — ініційовано перевибір нового лідера`);
    }

    this.recomputeElection(dependentWatcher?.id);
    return worker;
  }

  public pushTasks(count = 10): QueueTask[] {
    if (!this.serverRunning) {
      throw new Error('ZooKeeper сервер зупинено');
    }
    const created: QueueTask[] = [];
    for (let i = 0; i < count; i += 1) {
      const nodeName = `task-${padSeq(this.taskSeq)}`;
      const taskId = this.taskSeq;
      this.taskSeq += 1;
      this.zxid += 1;
      const item: QueueTask = {
        nodeName,
        path: `/tasks/queue/${nodeName}`,
        taskId,
        work: 'compute',
        value: taskId * 10,
        status: 'queued',
        assignedWorker: null,
        createdAt: Date.now(),
        completedAt: null,
      };
      this.tasks.push(item);
      created.push(item);
      this.addLog('QUEUE', 'Producer', `Додано задачу у чергу /tasks/queue/${nodeName}`);
    }
    return created;
  }

  public toggleServer(): boolean {
    this.serverRunning = !this.serverRunning;
    if (!this.serverRunning) {
      this.addLog('FAULT', 'zkServer', 'Зупинка сервера ZooKeeper (bin/zkServer.sh stop)');
      for (const w of this.workers.values()) {
        if (w.status !== 'failed') {
          w.status = 'failed';
          w.isLeader = false;
          w.electionNode = null;
          w.watchingNode = null;
          w.currentTaskNode = null;
          w.failedAt = Date.now();
        }
      }
      this.addLog('REGISTRY', 'ZooKeeper', 'Усі ephemeral-вузли видалено після розриву сесій');
    } else {
      this.startedAt = Date.now();
      this.zxid += 1;
      this.addLog('ZK', 'zkServer', 'Сервер ZooKeeper перезапущено (bin/zkServer.sh start)');
    }
    return this.serverRunning;
  }

  public runElectionForEligible(): void {
    if (!this.serverRunning) return;
    const eligible = this.getActiveWorkers().filter((w) => !w.electionNode);
    for (const w of eligible) {
      this.enterElection(w);
    }
    if (eligible.length === 0) {
      this.recomputeElection();
    }
  }

  public resetCluster(): void {
    this.bootstrapInitialState();
  }

  public runVariant8Scenario(): void {
    this.clearScenarioTimers();
    this.serverRunning = true;
    this.zxid = 1;
    this.startedAt = Date.now();
    this.taskSeq = 0;
    this.electionSeq = 0;
    this.workerCounter = 0;
    this.workers.clear();
    this.tasks = [];
    this.logs = [];
    this.variant8Phase = 'zk_ready';
    this.variant8Running = true;

    this.addLog('ZK', 'zkServer', 'Варіант 8: Локальний екземпляр Apache ZooKeeper готовий (127.0.0.1:2181)');

    // Step 1: Spawn worker-1, worker-2, worker-3, worker-4 entering election
    this.scenarioTimers.push(
      setTimeout(() => {
        this.variant8Phase = 'workers_electing';
        this.spawnWorker('worker-1', true);
      }, 400)
    );

    this.scenarioTimers.push(
      setTimeout(() => {
        this.spawnWorker('worker-2', true);
      }, 900)
    );

    this.scenarioTimers.push(
      setTimeout(() => {
        this.spawnWorker('worker-3', true);
      }, 1400)
    );

    this.scenarioTimers.push(
      setTimeout(() => {
        this.spawnWorker('worker-4', true);
        this.addLog(
          'ELECTION',
          'Cluster',
          'У виборах беруть участь 4 вузли: node-0000000000..0000000003'
        );
      }, 1900)
    );

    // Step 2: Fault injection — kill worker-3 (non-leader) during election
    this.scenarioTimers.push(
      setTimeout(() => {
        this.variant8Phase = 'fault_injected';
        this.killWorker(
          'worker-3',
          'Варіант 8 — Відмова не-лідерного вузла під час виборів лідера'
        );
      }, 2800)
    );

    // Step 3: Push 10 tasks via Producer while election stabilized
    this.scenarioTimers.push(
      setTimeout(() => {
        this.variant8Phase = 'leader_elected_queue_active';
        this.pushTasks(10);
      }, 3700)
    );
  }

  private getActiveWorkers(): ClusterWorker[] {
    return Array.from(this.workers.values()).filter((w) => w.status !== 'failed');
  }

  private buildZNodeTree(): ZNodeItem[] {
    const nodes: ZNodeItem[] = [
      {
        path: '/',
        name: '/',
        parent: '',
        type: 'persistent',
        data: '',
        czxid: 0,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
      {
        path: '/services',
        name: 'services',
        parent: '/',
        type: 'persistent',
        data: '',
        czxid: 1,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
      {
        path: '/services/workers',
        name: 'workers',
        parent: '/services',
        type: 'persistent',
        data: '',
        czxid: 2,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
      {
        path: '/tasks',
        name: 'tasks',
        parent: '/',
        type: 'persistent',
        data: '',
        czxid: 3,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
      {
        path: '/tasks/queue',
        name: 'queue',
        parent: '/tasks',
        type: 'persistent',
        data: '',
        czxid: 4,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
      {
        path: '/election',
        name: 'election',
        parent: '/',
        type: 'persistent',
        data: '',
        czxid: 4,
        ephemeralOwner: null,
        createdAt: this.startedAt,
      },
    ];

    for (const w of this.getActiveWorkers()) {
      nodes.push({
        path: `/services/workers/${w.id}`,
        name: w.id,
        parent: '/services/workers',
        type: 'ephemeral',
        data: JSON.stringify({ id: w.id, host: w.host }),
        czxid: this.zxid,
        ephemeralOwner: w.sessionId,
        createdAt: w.joinedAt,
      });

      if (w.electionNode) {
        nodes.push({
          path: `/election/${w.electionNode}`,
          name: w.electionNode,
          parent: '/election',
          type: 'ephemeral_sequential',
          data: w.id,
          czxid: this.zxid,
          ephemeralOwner: w.sessionId,
          createdAt: w.joinedAt,
        });
      }
    }

    const activeQueueTasks = this.tasks
      .filter((t) => t.status === 'queued')
      .sort((a, b) => a.nodeName.localeCompare(b.nodeName));

    for (const t of activeQueueTasks) {
      nodes.push({
        path: t.path,
        name: t.nodeName,
        parent: '/tasks/queue',
        type: 'persistent_sequential',
        data: JSON.stringify({ task_id: t.taskId, work: t.work, value: t.value }),
        czxid: this.zxid,
        ephemeralOwner: null,
        createdAt: t.createdAt,
      });
    }

    return nodes;
  }

  public getSnapshot(): ZkClusterSnapshot {
    const allWorkers = Array.from(this.workers.values());
    const activeWorkers = allWorkers.filter((w) => w.status !== 'failed');
    const leader = activeWorkers.find((w) => w.isLeader) || null;
    const queuedTasks = this.tasks.filter((t) => t.status === 'queued').length;
    const processingTasks = this.tasks.filter((t) => t.status === 'processing').length;
    const completedTasks = this.tasks.filter((t) => t.status === 'completed').length;
    const electionNodes = activeWorkers.filter((w) => w.electionNode !== null).length;

    return {
      serverRunning: this.serverRunning,
      port: this.port,
      tickTime: this.tickTime,
      zxid: this.zxid,
      startedAt: this.startedAt,
      variant8Phase: this.variant8Phase,
      variant8Running: this.variant8Running,
      leaderId: leader ? leader.id : null,
      workers: allWorkers,
      tasks: [...this.tasks].sort((a, b) => b.taskId - a.taskId),
      znodes: this.buildZNodeTree(),
      logs: this.logs,
      stats: {
        activeWorkers: activeWorkers.length,
        failedWorkers: allWorkers.length - activeWorkers.length,
        queuedTasks,
        processingTasks,
        completedTasks,
        electionNodes,
      },
    };
  }
}
