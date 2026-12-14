import React from 'react';
import { Trophy, RotateCcw, Users, Home } from 'lucide-react';
import { RaceResultEntry } from '../types/controller';
import { formatRaceTime } from '../services/playerManager';
import { getVehicleSpec } from '../game/vehicles/vehicleCatalog';
import { getTrackDefinition } from '../game/tracks/trackDefinitions';

interface ResultPageProps {
  results: RaceResultEntry[];
  trackId: string;
  onRaceAgain: () => void;
  onBackToLobby: () => void;
  onExitHome: () => void;
}

export const ResultPage: React.FC<ResultPageProps> = ({
  results,
  trackId,
  onRaceAgain,
  onBackToLobby,
  onExitHome,
}) => {
  const track = getTrackDefinition(trackId);
  const winner = results[0];

  return (
    <div className="min-h-dvh w-full console-grid-bg text-white flex flex-col items-center justify-center p-5 sm:p-8">
      <div className="w-full max-w-4xl rounded-3xl bg-[#111827] border border-slate-700/80 p-6 sm:p-8 space-y-6 shadow-2xl">
        {/* Header Podium Banner */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-[#FACC15]/15 border-2 border-[#FACC15] text-[#FACC15] flex items-center justify-center mx-auto">
            <Trophy className="w-8 h-8" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wider text-white">
            RACE FINISHED!
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Sirkuit <strong className="text-[#00E5FF]">{track.name}</strong>
            {winner ? ` · Pemenang: ${winner.name}` : ''}
          </p>
        </div>

        {/* Standings Table */}
        <div className="space-y-3">
          {results.map((entry) => {
            const spec = getVehicleSpec(entry.vehicleId);
            const isFirst = entry.position === 1;
            return (
              <div
                key={entry.controllerId}
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                  isFirst
                    ? 'bg-[#FACC15]/10 border-[#FACC15]'
                    : 'bg-[#080B14] border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-xl font-display font-bold text-lg flex items-center justify-center border ${
                      isFirst
                        ? 'bg-[#FACC15] text-[#080B14] border-white'
                        : 'bg-[#111827] text-white border-slate-700'
                    }`}
                  >
                    #{entry.position}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-display font-bold px-2 py-0.5 rounded"
                        style={{
                          color: entry.colorHex,
                          backgroundColor: `${entry.colorHex}22`,
                        }}
                      >
                        P{entry.slot}
                      </span>
                      <span className="font-display text-base font-bold text-white">
                        {entry.name}
                      </span>
                    </div>
                    <span className="text-xs text-[#94A3B8] block mt-0.5">
                      {spec.name} · {entry.lapsCompleted} Laps
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-6 font-mono-tabular text-right">
                  <div>
                    <span className="block text-[10px] text-[#94A3B8]">BEST LAP</span>
                    <span className="text-sm font-semibold text-[#00E5FF]">
                      {formatRaceTime(entry.bestLapMs)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#94A3B8]">TOTAL TIME</span>
                    <span className="text-base font-bold text-[#A3FF12]">
                      {formatRaceTime(entry.totalTimeMs)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <button
            type="button"
            onClick={onRaceAgain}
            className="min-h-[52px] px-5 rounded-2xl bg-[#A3FF12] hover:bg-[#B8FF47] text-[#080B14] font-display font-bold text-sm flex items-center justify-center gap-2 glow-lime cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>RACE AGAIN</span>
          </button>

          <button
            type="button"
            onClick={onBackToLobby}
            className="min-h-[52px] px-5 rounded-2xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF] text-[#00E5FF] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>BACK TO LOBBY</span>
          </button>

          <button
            type="button"
            onClick={onExitHome}
            className="min-h-[52px] px-5 rounded-2xl bg-[#080B14] hover:bg-slate-900 border border-slate-700 text-slate-200 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>MAIN MENU</span>
          </button>
        </div>
      </div>
    </div>
  );
};
