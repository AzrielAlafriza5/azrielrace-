import React from 'react';
import { Wifi, WifiOff, RefreshCw, Unplug } from 'lucide-react';
import { WebSocketStateSnapshot } from '../../types/controller';

interface ConnectionStatusProps {
  state: WebSocketStateSnapshot;
  compact?: boolean;
  onDisconnect?: () => void;
  onReconnect?: () => void;
}

export const ConnectionStatus: React.FC<ConnectionStatusProps> = ({
  state,
  compact = false,
  onDisconnect,
  onReconnect,
}) => {
  const isConnected = state.status === 'connected';
  const isConnecting = state.status === 'connecting' || state.status === 'reconnecting';

  const statusText = isConnected
    ? 'CONNECTED'
    : state.status === 'reconnecting'
      ? 'RECONNECTING'
      : state.status === 'connecting'
        ? 'CONNECTING'
        : 'DISCONNECTED';

  const statusTextColor = isConnected
    ? 'text-emerald-400'
    : isConnecting
      ? 'text-amber-300'
      : 'text-rose-400';

  const statusDotColor = isConnected
    ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
    : isConnecting
      ? 'bg-amber-400 shadow-[0_0_10px_#fbbf24]'
      : 'bg-rose-500 shadow-[0_0_10px_#f43f5e]';

  const statusBorderColor = isConnected
    ? 'border-emerald-500/35 bg-emerald-500/8'
    : isConnecting
      ? 'border-amber-500/35 bg-amber-500/8'
      : 'border-rose-500/35 bg-rose-500/8';

  if (compact) {
    return (
      <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0F1629]/95 border border-slate-700/60">
        <div className="flex items-center gap-2 shrink-0">
          <span className={`w-2.5 h-2.5 rounded-full ${statusDotColor}`} aria-hidden="true" />
          <span className={`font-display text-xs font-bold tracking-wider ${statusTextColor}`}>
            {statusText}
          </span>
        </div>

        <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
          |
        </span>

        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono-tabular text-slate-300">
          {state.assignedSlot ? (
            <span
              className="font-bold px-1.5 py-0.5 rounded"
              style={{
                color: state.assignedPlayer?.colorHex || '#00E5FF',
                backgroundColor: `${state.assignedPlayer?.colorHex || '#00E5FF'}22`,
              }}
            >
              PLAYER {state.assignedSlot}
            </span>
          ) : (
            <span className="text-[#00E5FF]">{state.controllerId || 'NO-ID'}</span>
          )}
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className={state.latencyMs !== null ? 'text-emerald-300' : 'text-slate-500'}>
            {state.latencyMs !== null ? `${state.latencyMs} ms` : '-- ms'}
          </span>
        </div>

        {!isConnected && onReconnect && state.host && (
          <button
            type="button"
            onClick={onReconnect}
            className="ml-1 px-2.5 py-1 rounded-lg bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/40 text-[#00E5FF] text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reconnect</span>
          </button>
        )}

        {isConnected && onDisconnect && (
          <button
            type="button"
            onClick={onDisconnect}
            className="ml-1 p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 transition-colors shrink-0 cursor-pointer"
            title="Disconnect"
            aria-label="Disconnect controller"
          >
            <Unplug className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border p-4 transition-colors ${statusBorderColor}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              isConnected
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-400'
                : isConnecting
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-400'
            }`}
          >
            {isConnected ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${statusDotColor}`} aria-hidden="true" />
              <span className={`font-display text-base font-bold tracking-wider ${statusTextColor}`}>
                {statusText}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isConnected
                ? 'Terhubung real-time ke konsol laptop'
                : isConnecting
                  ? 'Menghubungkan ke server WebSocket...'
                  : state.lastError || 'Belum terhubung ke laptop'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isConnected && state.host && onReconnect && (
            <button
              type="button"
              onClick={onReconnect}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/40 text-[#00E5FF] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reconnect</span>
            </button>
          )}
          {(isConnected || isConnecting) && onDisconnect && (
            <button
              type="button"
              onClick={onDisconnect}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>DISCONNECT</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3 border-t border-slate-700/50">
        <div>
          <span className="block text-[11px] text-slate-400">Host Laptop</span>
          <span className="font-mono-tabular text-sm font-medium text-slate-100 truncate block">
            {state.host ? `${state.host}:${state.port}` : '—'}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-400">Connection ID</span>
          <span className="font-mono-tabular text-sm font-medium text-[#00E5FF] block">
            {state.connectionId || '—'}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-400">Slot / ID</span>
          <span className="font-mono-tabular text-sm font-medium text-purple-300 block">
            {state.assignedSlot ? `PLAYER ${state.assignedSlot}` : state.controllerId || 'player1'}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-400">Ping / Latency</span>
          <span
            className={`font-mono-tabular text-sm font-semibold block ${
              state.latencyMs === null
                ? 'text-slate-500'
                : state.latencyMs < 35
                  ? 'text-emerald-400'
                  : state.latencyMs < 90
                    ? 'text-amber-300'
                    : 'text-rose-400'
            }`}
          >
            {state.latencyMs !== null ? `${state.latencyMs} ms` : '— ms'}
          </span>
        </div>
      </div>
    </div>
  );
};
