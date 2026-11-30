import React, { useMemo, useState } from 'react';
import {
  Play,
  Plus,
  RotateCcw,
  Send,
  Power,
  Skull,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { LogCategory, Variant8Phase, ZkClusterSnapshot } from '../types/zk';
import { ClusterTopologySvg } from './ClusterTopologySvg';

interface SimulationWorkspaceProps {
  snapshot: ZkClusterSnapshot;
  loadingAction: string | null;
  onRunVariant8: () => void;
  onAddWorker: () => void;
  onKillWorker: (id: string) => void;
  onPushTasks: (count: number) => void;
  onToggleServer: () => void;
  onReset: () => void;
}

const VARIANT8_STEPS: Array<{ phase: Variant8Phase; label: string; detail: string }> = [
  {
    phase: 'zk_ready',
    label: '1. Сервер ZooKeeper',
    detail: 'Порт 2181 открыт',
  },
  {
    phase: 'workers_electing',
    label: '2. 4 узла в /election',
    detail: 'Созданы node-0..3',
  },
  {
    phase: 'fault_injected',
    label: '3. Отказ worker-3',
    detail: 'Ephemeral удалён',
  },
  {
    phase: 'leader_elected_queue_active',
    label: '4. Лидер и 10 задач',
    detail: 'Очередь работает',
  },
  {
    phase: 'completed',
    label: '5. Завершено',
    detail: 'Без потерь задач',
  },
];

const PHASE_ORDER: Variant8Phase[] = [
  'idle',
  'zk_ready',
  'workers_electing',
  'fault_injected',
  'leader_elected_queue_active',
  'completed',
];

export const SimulationWorkspace: React.FC<SimulationWorkspaceProps> = ({
  snapshot,
  loadingAction,
  onRunVariant8,
  onAddWorker,
  onKillWorker,
  onPushTasks,
  onToggleServer,
  onReset,
}) => {
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'ALL' | LogCategory>('ALL');
  const [showTreeRaw, setShowTreeRaw] = useState(false);

  const activeWorkers = useMemo(
    () => snapshot.workers.filter((w) => w.status !== 'failed'),
    [snapshot.workers]
  );

  const nonLeaderCandidate = useMemo(
    () => activeWorkers.find((w) => !w.isLeader) || null,
    [activeWorkers]
  );

  const currentPhaseIndex = PHASE_ORDER.indexOf(snapshot.variant8Phase);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'ALL') return snapshot.logs;
    return snapshot.logs.filter((l) => l.category === logFilter);
  }, [snapshot.logs, logFilter]);

  return (
    <div className="space-y-6">
      {/* Variant 8 Stage Progress & Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 text-balance">
              Отказ одного worker во время выборов лидера
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRunVariant8}
              disabled={loadingAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {snapshot.variant8Running ? 'Сценарий выполняется...' : 'Воспроизвести Вариант 8'}
            </button>
            <button
              type="button"
              onClick={onReset}
              disabled={loadingAction !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Сбросить кластер
            </button>
          </div>
        </div>

        {/* 5-Stage Progression Indicator */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {VARIANT8_STEPS.map((st) => {
            const stIdx = PHASE_ORDER.indexOf(st.phase);
            const isActive = snapshot.variant8Phase === st.phase;
            const isDone = currentPhaseIndex > stIdx && currentPhaseIndex > 0;
            return (
              <div
                key={st.phase}
                className={`p-3 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-blue-50 border-blue-300'
                    : isDone
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      isActive
                        ? 'text-blue-900'
                        : isDone
                        ? 'text-emerald-900'
                        : 'text-slate-700'
                    }`}
                  >
                    {st.label}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {isActive ? 'ТЕКУЩ.' : isDone ? 'ГОТОВО' : 'ОЖИД.'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-1">{st.detail}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Zone Sandbox Layout (65% Stage / 35% Control & Log Deck) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left/Top Zone: Interactive Visual Stage + Controls */}
        <div className="xl:col-span-8 space-y-6">
          <ClusterTopologySvg
            snapshot={snapshot}
            selectedWorkerId={selectedWorkerId}
            onSelectWorker={setSelectedWorkerId}
          />

          {/* Interactive Manual Control Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Ручное управление узлами и очередью
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Проверяйте поведение ephemeral-узлов, выборов лидера и очереди задач в реальном времени
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleServer}
                disabled={loadingAction !== null}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  snapshot.serverRunning
                    ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                    : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {snapshot.serverRunning ? 'Остановить ZooKeeper' : 'Запустить ZooKeeper'}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onAddWorker}
                disabled={!snapshot.serverRunning || loadingAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить worker
              </button>

              <button
                type="button"
                onClick={() => onPushTasks(10)}
                disabled={!snapshot.serverRunning || loadingAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Добавить 10 задач (Producer)
              </button>

              <button
                type="button"
                onClick={() => onPushTasks(1)}
                disabled={!snapshot.serverRunning || loadingAction !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                +1 задача
              </button>

              {nonLeaderCandidate && (
                <button
                  type="button"
                  onClick={() => onKillWorker(nonLeaderCandidate.id)}
                  disabled={!snapshot.serverRunning || loadingAction !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Skull className="w-3.5 h-3.5" />
                  Остановить не-лидера ({nonLeaderCandidate.id})
                </button>
              )}

              {snapshot.leaderId && (
                <button
                  type="button"
                  onClick={() => onKillWorker(snapshot.leaderId!)}
                  disabled={!snapshot.serverRunning || loadingAction !== null}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Skull className="w-3.5 h-3.5" />
                  Остановить лидера ({snapshot.leaderId})
                </button>
              )}
            </div>

            {/* Collapsible Raw ZNode Tree Inspector (zkCli ls/get equivalent) */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowTreeRaw((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                {showTreeRaw ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
                Инспектор дерева ZNode ({snapshot.znodes.length} узлов)
              </button>

              {showTreeRaw && (
                <div className="mt-3 overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-3 font-medium">Путь ZNode</th>
                        <th className="py-2 px-3 font-medium">Тип</th>
                        <th className="py-2 px-3 font-medium">ephemeralOwner</th>
                        <th className="py-2 px-3 font-medium">Данные</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {snapshot.znodes.map((z) => (
                        <tr key={z.path} className="hover:bg-slate-50">
                          <td className="py-1.5 px-3 text-slate-900">{z.path}</td>
                          <td className="py-1.5 px-3 text-slate-600">{z.type}</td>
                          <td className="py-1.5 px-3 text-slate-500 tabular-nums">
                            {z.ephemeralOwner || '0x0'}
                          </td>
                          <td className="py-1.5 px-3 text-slate-700 truncate max-w-xs">
                            {z.data || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Zone: Live Kazoo Event & Watcher Log Deck */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:sticky xl:top-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Журнал событий Kazoo</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Записей: {filteredLogs.length}
              </p>
            </div>
          </div>

          {/* Log Category Segmented Filter */}
          <div className="mt-3 flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'Все' },
                { id: 'ELECTION', label: 'Выборы' },
                { id: 'REGISTRY', label: 'Реестр' },
                { id: 'QUEUE', label: 'Очередь' },
                { id: 'FAULT', label: 'Сбои' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLogFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  logFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Log Entries */}
          <div className="mt-3 space-y-2 max-h-[540px] overflow-y-auto pr-1 font-mono text-[11px]">
            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-slate-500 font-sans text-xs">
                Нет событий для выбранного фильтра
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className={`p-2.5 rounded-lg border ${
                    log.category === 'FAULT'
                      ? 'bg-red-50/70 border-red-200 text-red-950'
                      : log.category === 'ELECTION'
                      ? 'bg-blue-50/60 border-blue-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-700">
                      [{log.category}] {log.source}
                    </span>
                    <span className="tabular-nums">{log.timestamp}</span>
                  </div>
                  <div className="mt-1 leading-relaxed break-words">{log.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
