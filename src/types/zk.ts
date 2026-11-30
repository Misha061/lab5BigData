export type ZNodeType = 'persistent' | 'ephemeral' | 'persistent_sequential' | 'ephemeral_sequential';

export interface ZNodeItem {
  path: string;
  name: string;
  parent: string;
  type: ZNodeType;
  data: string;
  czxid: number;
  ephemeralOwner: string | null;
  createdAt: number;
}

export type WorkerStatus = 'idle' | 'electing' | 'processing' | 'failed';

export interface ClusterWorker {
  id: string;
  host: string;
  sessionId: string;
  status: WorkerStatus;
  isLeader: boolean;
  electionNode: string | null;
  watchingNode: string | null;
  currentTaskNode: string | null;
  completedCount: number;
  joinedAt: number;
  failedAt: number | null;
}

export type TaskStatus = 'queued' | 'processing' | 'completed';

export interface QueueTask {
  nodeName: string;
  path: string;
  taskId: number;
  work: string;
  value: number;
  status: TaskStatus;
  assignedWorker: string | null;
  createdAt: number;
  completedAt: number | null;
}

export type LogCategory = 'ZK' | 'REGISTRY' | 'ELECTION' | 'QUEUE' | 'FAULT';

export interface ZkLogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  source: string;
  message: string;
}

export type Variant8Phase =
  | 'idle'
  | 'zk_ready'
  | 'workers_electing'
  | 'fault_injected'
  | 'leader_elected_queue_active'
  | 'completed';

export interface ZkClusterSnapshot {
  serverRunning: boolean;
  port: number;
  tickTime: number;
  zxid: number;
  startedAt: number;
  variant8Phase: Variant8Phase;
  variant8Running: boolean;
  leaderId: string | null;
  workers: ClusterWorker[];
  tasks: QueueTask[];
  znodes: ZNodeItem[];
  logs: ZkLogEntry[];
  stats: {
    activeWorkers: number;
    failedWorkers: number;
    queuedTasks: number;
    processingTasks: number;
    completedTasks: number;
    electionNodes: number;
  };
}
