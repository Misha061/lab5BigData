import React from 'react';
import { RefreshCw, Send, Skull, Plus } from 'lucide-react';
import type { ZkClusterSnapshot } from '../types/zk';

interface WebMonitorViewProps {
  snapshot: ZkClusterSnapshot;
  onRefresh: () => void;
  onAddWorker: () => void;
  onKillWorker: (id: string) => void;
  onPushTasks: (count: number) => void;
}

export const WebMonitorView: React.FC<WebMonitorViewProps> = ({
  snapshot,
  onRefresh,
  onAddWorker,
  onKillWorker,
  onPushTasks,
}) => {
  const activeWorkers = snapshot.workers.filter((w) => w.status !== 'failed');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Веб-монитор кластера ZooKeeper
          </div>
          <h1 className="text-xl font-semibold text-slate-900 mt-1">
            Активные worker-узлы и очередь задач
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddWorker}
            disabled={!snapshot.serverRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Добавить worker
          </button>
          <button
            type="button"
            onClick={() => onPushTasks(10)}
            disabled={!snapshot.serverRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Добавить 10 задач
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Обновить
          </button>
        </div>
      </div>

      {/* 4-column KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Активные worker (/services/workers)</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {snapshot.stats.activeWorkers}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            остановлено: {snapshot.stats.failedWorkers}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Задач в очереди (/tasks/queue)</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {snapshot.stats.queuedTasks}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            в обработке: {snapshot.stats.processingTasks}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Выполнено задач</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">
            {snapshot.stats.completedTasks}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            последовательный разбор FIFO
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Текущий лидер (/election)</div>
          <div className="text-2xl font-bold text-blue-700 mt-1 font-mono truncate">
            {snapshot.leaderId || 'Не выбран'}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            кандидатов: {snapshot.stats.electionNodes}
          </div>
        </div>
      </div>

      {/* Active Workers Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Список активных worker-узлов
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              ServiceRegistry.list_workers() · /services/workers
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            Всего: {activeWorkers.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-medium">ID узла</th>
                <th className="py-2.5 px-4 font-medium">Session ID</th>
                <th className="py-2.5 px-4 font-medium">Роль</th>
                <th className="py-2.5 px-4 font-medium">Election Node</th>
                <th className="py-2.5 px-4 font-medium">DataWatch</th>
                <th className="py-2.5 px-4 font-medium">Состояние</th>
                <th className="py-2.5 px-4 font-medium text-right">Выполнено</th>
                <th className="py-2.5 px-4 font-medium text-right">Действие</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshot.workers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    Список worker-узлов пуст. Добавьте worker или запустите сценарий Варианта 8.
                  </td>
                </tr>
              ) : (
                snapshot.workers.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900">
                      {w.id}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {w.sessionId}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      {w.status === 'failed' ? (
                        <span className="text-slate-400">—</span>
                      ) : w.isLeader ? (
                        <span className="font-mono font-semibold text-blue-700">LEADER</span>
                      ) : (
                        <span className="font-mono text-slate-600">FOLLOWER</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                      {w.electionNode || '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                      {w.watchingNode || '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs">
                      <span
                        className={
                          w.status === 'failed'
                            ? 'text-red-700 font-semibold'
                            : w.status === 'processing'
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        {w.status === 'failed'
                          ? 'STOPPED'
                          : w.status === 'processing'
                          ? `BUSY (${w.currentTaskNode})`
                          : 'IDLE'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-right text-slate-900 tabular-nums">
                      {w.completedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {w.status !== 'failed' ? (
                        <button
                          type="button"
                          onClick={() => onKillWorker(w.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded transition-colors cursor-pointer"
                        >
                          <Skull className="w-3 h-3" />
                          Остановить
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Отключён</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Task Queue Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Распределённая очередь задач
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              /tasks/queue · Sequential ZNodes (task-0000000000 ...)
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            В очереди: {snapshot.stats.queuedTasks} · Всего: {snapshot.tasks.length}
          </span>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-medium">ZNode</th>
                <th className="py-2.5 px-4 font-medium">Task ID</th>
                <th className="py-2.5 px-4 font-medium">Payload (JSON)</th>
                <th className="py-2.5 px-4 font-medium">Исполнитель</th>
                <th className="py-2.5 px-4 font-medium">Статус</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {snapshot.tasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center font-sans text-slate-500">
                    Задач пока нет. Нажмите «Добавить 10 задач» чтобы запустить Producer.
                  </td>
                </tr>
              ) : (
                snapshot.tasks.map((t) => (
                  <tr key={t.nodeName} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 text-slate-900 font-medium">{t.nodeName}</td>
                    <td className="py-2 px-4 text-slate-700 tabular-nums">{t.taskId}</td>
                    <td className="py-2 px-4 text-slate-600">
                      {`{"task_id": ${t.taskId}, "work": "${t.work}", "value": ${t.value}}`}
                    </td>
                    <td className="py-2 px-4 text-slate-700">{t.assignedWorker || '—'}</td>
                    <td className="py-2 px-4">
                      <span
                        className={
                          t.status === 'completed'
                            ? 'text-emerald-700 font-semibold'
                            : t.status === 'processing'
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-600 font-semibold'
                        }
                      >
                        {t.status === 'completed'
                          ? 'COMPLETED'
                          : t.status === 'processing'
                          ? 'PROCESSING'
                          : 'QUEUED'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
