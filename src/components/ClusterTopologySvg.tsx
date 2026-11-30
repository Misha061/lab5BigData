import React from 'react';
import type { ClusterWorker, QueueTask, ZkClusterSnapshot } from '../types/zk';

interface ClusterTopologySvgProps {
  snapshot: ZkClusterSnapshot;
  selectedWorkerId: string | null;
  onSelectWorker: (id: string) => void;
}

export const ClusterTopologySvg: React.FC<ClusterTopologySvgProps> = ({
  snapshot,
  selectedWorkerId,
  onSelectWorker,
}) => {
  const activeWorkers = snapshot.workers.filter((w) => w.status !== 'failed');
  const failedWorkers = snapshot.workers.filter((w) => w.status === 'failed').slice(-2);
  const displayWorkers = [...activeWorkers, ...failedWorkers].slice(0, 6);

  const electionContenders = activeWorkers
    .filter((w) => w.electionNode)
    .sort((a, b) => (a.electionNode || '').localeCompare(b.electionNode || ''));

  const activeTasks: QueueTask[] = snapshot.tasks
    .filter((t) => t.status === 'queued' || t.status === 'processing')
    .sort((a, b) => a.nodeName.localeCompare(b.nodeName))
    .slice(0, 6);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Топология кластера и дерево ZNode
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            127.0.0.1:{snapshot.port} · zxid 0x{snapshot.zxid.toString(16)} · tickTime {snapshot.tickTime}ms
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className={`px-2 py-0.5 rounded font-mono text-[11px] ${snapshot.serverRunning ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
              {snapshot.serverRunning ? 'ZK SERVER: RUNNING' : 'ZK SERVER: STOPPED'}
            </span>
          </span>
        </div>
      </div>

      {/* Interactive SVG & Node Map */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Column 1: /services/workers (Ephemeral Registry) */}
        <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <div className="font-mono text-xs font-semibold text-slate-800">/services/workers</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Ephemeral узлы · ChildrenWatch</div>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {activeWorkers.length} акт.
            </span>
          </div>

          <div className="mt-3 space-y-2 flex-1">
            {displayWorkers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Нет зарегистрированных worker-узлов
              </div>
            ) : (
              displayWorkers.map((w: ClusterWorker) => {
                const isSelected = selectedWorkerId === w.id;
                const isFailed = w.status === 'failed';
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWorker(w.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      isFailed
                        ? 'bg-red-50/60 border-red-200 text-red-900 opacity-75'
                        : isSelected
                        ? 'bg-blue-50/70 border-blue-400 text-slate-900'
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold truncate">{w.id}</span>
                      <span
                        className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                          isFailed
                            ? 'bg-red-100 text-red-700'
                            : w.isLeader
                            ? 'bg-blue-700 text-white'
                            : w.status === 'processing'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isFailed
                          ? 'STOPPED'
                          : w.isLeader
                          ? 'LEADER'
                          : w.status === 'processing'
                          ? 'BUSY'
                          : 'ACTIVE'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{isFailed ? 'Ephemeral удалён' : `sid: ${w.sessionId}`}</span>
                      <span>
                        {w.currentTaskNode
                          ? w.currentTaskNode
                          : `вып: ${w.completedCount}`}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: /election (Leader Election Sequential Chain + DataWatch) */}
        <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <div className="font-mono text-xs font-semibold text-slate-800">/election</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Ephemeral Sequential · DataWatch</div>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {electionContenders.length} кан.
            </span>
          </div>

          <div className="mt-3 space-y-2 flex-1">
            {electionContenders.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Дерево /election пусто
              </div>
            ) : (
              electionContenders.map((w, idx) => (
                <div key={w.id} className="relative">
                  {idx > 0 && (
                    <div className="flex items-center justify-center py-0.5 text-[10px] font-mono text-blue-700">
                      ↑ DataWatch на {w.watchingNode}
                    </div>
                  )}
                  <div
                    className={`p-2.5 rounded-lg border ${
                      idx === 0
                        ? 'bg-blue-50 border-blue-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {w.electionNode}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                          idx === 0
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {idx === 0 ? 'IDX 0 · LEADER' : `IDX ${idx} · FOLLOWER`}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-slate-600 flex items-center justify-between">
                      <span>владелец: {w.id}</span>
                      <span>{idx === 0 ? 'координатор' : 'ожидает'}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Column 3: /tasks/queue (Sequential Queue) */}
        <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <div className="font-mono text-xs font-semibold text-slate-800">/tasks/queue</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Sequential FIFO · get & delete</div>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {snapshot.stats.queuedTasks} в очереди
            </span>
          </div>

          <div className="mt-3 space-y-2 flex-1">
            {activeTasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Очередь /tasks/queue пуста (выполнено: {snapshot.stats.completedTasks})
              </div>
            ) : (
              activeTasks.map((t) => (
                <div
                  key={t.nodeName}
                  className={`p-2.5 rounded-lg border ${
                    t.status === 'processing'
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {t.nodeName}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${
                        t.status === 'processing'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {t.status === 'processing'
                        ? `RUNNING · ${t.assignedWorker}`
                        : 'QUEUED'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-500 tabular-nums">
                    {`{"task_id": ${t.taskId}, "work": "${t.work}", "value": ${t.value}}`}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Visual ZooKeeper Consensus Flow Bar */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        <svg
          viewBox="0 0 920 74"
          className="w-full h-auto"
          role="img"
          aria-label="Схема координации узлов через Apache ZooKeeper ZAB"
        >
          <rect x="2" y="8" width="210" height="58" rx="8" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="16" y="30" fill="#0F172A" fontSize="12" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            ZooKeeper Server
          </text>
          <text x="16" y="49" fill="#475569" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            {snapshot.serverRunning ? `ZAB · port ${snapshot.port}` : 'OFFLINE'}
          </text>

          <line x1="212" y1="37" x2="262" y2="37" stroke="#1D4ED8" strokeWidth="1.5" strokeDasharray="4 3" />
          <polygon points="262,33 270,37 262,41" fill="#1D4ED8" />

          <rect x="270" y="8" width="195" height="58" rx="8" fill="#EFF6FF" stroke="#93C5FD" />
          <text x="284" y="30" fill="#1E3A8A" fontSize="12" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            Лидер кластера
          </text>
          <text x="284" y="49" fill="#1D4ED8" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            {snapshot.leaderId || 'Не выбран'}
          </text>

          <line x1="465" y1="37" x2="515" y2="37" stroke="#64748B" strokeWidth="1.5" />
          <polygon points="515,33 523,37 515,41" fill="#64748B" />

          <rect x="523" y="8" width="185" height="58" rx="8" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="537" y="30" fill="#0F172A" fontSize="12" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            Реестр и DataWatch
          </text>
          <text x="537" y="49" fill="#475569" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            {snapshot.stats.activeWorkers} акт. / {snapshot.stats.failedWorkers} отказ
          </text>

          <line x1="708" y1="37" x2="758" y2="37" stroke="#64748B" strokeWidth="1.5" />
          <polygon points="758,33 766,37 758,41" fill="#64748B" />

          <rect x="766" y="8" width="152" height="58" rx="8" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="780" y="30" fill="#0F172A" fontSize="12" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
            Очередь задач
          </text>
          <text x="780" y="49" fill="#475569" fontSize="11" fontFamily="IBM Plex Mono, monospace">
            очередь: {snapshot.stats.queuedTasks} · гот: {snapshot.stats.completedTasks}
          </text>
        </svg>
      </div>
    </div>
  );
};
