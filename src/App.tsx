import { useCallback, useEffect, useState } from 'react';
import type { ZkClusterSnapshot } from './types/zk';
import { SimulationWorkspace } from './components/SimulationWorkspace';
import { WebMonitorView } from './components/WebMonitorView';

type ActiveTab = 'simulation' | 'monitor';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulation');
  const [snapshot, setSnapshot] = useState<ZkClusterSnapshot | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/zk/state');
      if (!res.ok) throw new Error('Не удалось получить состояние кластера ZooKeeper');
      const data: ZkClusterSnapshot = await res.json();
      setSnapshot(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка соединения с сервером');
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();
    const interval = setInterval(fetchSnapshot, 900);
    return () => clearInterval(interval);
  }, [fetchSnapshot]);

  const postAction = async (
    endpoint: string,
    actionKey: string,
    body?: Record<string, unknown>
  ) => {
    setLoadingAction(actionKey);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Ошибка выполнения команды');
      }
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      } else {
        await fetchSnapshot();
      }
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка выполнения команды');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRunVariant8 = () => {
    setActiveTab('simulation');
    postAction('/api/zk/scenario/variant8', 'variant8');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Brand wordmark — 4 concise nav links — 1 primary CTA */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#simulation"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('simulation');
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ZooKeeper Lab 05
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'simulation', label: 'Симуляция кластера' },
                { id: 'monitor', label: 'Веб-монитор' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  activeTab === item.id
                    ? 'text-blue-700 border-blue-700'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleRunVariant8}
              disabled={loadingAction !== null}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Запустить вариант 8
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 py-6">
        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800 flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-700 underline cursor-pointer shrink-0"
            >
              Скрыть
            </button>
          </div>
        )}

        {!snapshot ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
            Подключение к координационному движку Apache ZooKeeper...
          </div>
        ) : (
          <>
            {activeTab === 'simulation' && (
              <SimulationWorkspace
                snapshot={snapshot}
                loadingAction={loadingAction}
                onRunVariant8={handleRunVariant8}
                onAddWorker={() => postAction('/api/zk/workers/add', 'addWorker')}
                onKillWorker={(id) =>
                  postAction(`/api/zk/workers/${encodeURIComponent(id)}/kill`, `kill-${id}`)
                }
                onPushTasks={(count) => postAction('/api/zk/tasks/push', 'pushTasks', { count })}
                onToggleServer={() => postAction('/api/zk/server/toggle', 'toggleServer')}
                onReset={() => postAction('/api/zk/reset', 'reset')}
              />
            )}

            {activeTab === 'monitor' && (
              <WebMonitorView
                snapshot={snapshot}
                onRefresh={fetchSnapshot}
                onAddWorker={() => postAction('/api/zk/workers/add', 'addWorker')}
                onKillWorker={(id) =>
                  postAction(`/api/zk/workers/${encodeURIComponent(id)}/kill`, `kill-${id}`)
                }
                onPushTasks={(count) => postAction('/api/zk/tasks/push', 'pushTasks', { count })}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
