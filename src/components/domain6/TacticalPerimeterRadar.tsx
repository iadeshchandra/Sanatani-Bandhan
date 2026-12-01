import React, { useState } from 'react';
import {
  Map,
  ShieldAlert,
  Lock,
  Unlock,
  Wifi,
  Siren,
  PowerOff,
  Users,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Eye,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';

export const TacticalPerimeterRadar: React.FC = () => {
  const { showToast } = useToast();
  const { t } = useLanguage();
  const { currentRole } = useAuthWorkspace();
  const [isLockdownActive, setIsLockdownActive] = useState<boolean>(false);
  const [csoPinInput, setCsoPinInput] = useState<string>('');
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const [selectedNode, setSelectedNode] = useState<string>('corridor-alpha');

  const handleInitiateLockdown = () => {
    setIsLockdownActive(true);
    showToast(
      t('surfaces.tacticalRadar.toastLockdownMsg'),
      'error',
      t('surfaces.tacticalRadar.toastLockdownTitle')
    );
  };

  const handleDisengageLockdown = () => {
    if (csoPinInput !== '9999' && csoPinInput !== '1234' && csoPinInput.length < 4) {
      showToast(t('surfaces.tacticalRadar.toastPinMsg'), 'error', t('surfaces.tacticalRadar.toastPinTitle'));
      return;
    }

    setIsLockdownActive(false);
    setCsoPinInput('');
    setShowPinModal(false);
    showToast(t('surfaces.tacticalRadar.toastDisengagedMsg'), 'success', t('surfaces.tacticalRadar.toastDisengagedTitle'));
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* UI Section 1: Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase bg-rose-500/20 text-rose-500 border border-rose-500/30 flex items-center gap-1">
              <Siren className="w-3 h-3 text-rose-500 animate-pulse" />
              <span>{t('surfaces.tacticalRadar.badge')}</span>
            </span>
            <span className="text-xs text-temple-500 font-mono">
              {t('surfaces.tacticalRadar.stationLine')}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-8 h-8 text-rose-600" />
            <span>{t('surfaces.tacticalRadar.title')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-temple-500 mt-1">
            {t('surfaces.tacticalRadar.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* H-6: was "Mesh Meshnet: 16 Nodes Active" — a hardcoded fake. No live
              mesh exists; show honest connectivity state instead. */}
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold text-slate-600 shadow-xs">
            <Wifi className="w-3.5 h-3.5 text-emerald-500" />
            <span>{typeof navigator !== 'undefined' && navigator.onLine ? t('surfaces.tacticalRadar.online') : t('surfaces.tacticalRadar.offlineLocal')}</span>
          </span>
        </div>
      </div>

      {/* AUDIT BATCH 7: permanent simulation banner — no sensor,
          turnstile or gate is connected to this desk; the lockdown
          control below rehearses the drill inside the simulation. */}
      <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-2.5">
        <p className="text-[11px] sm:text-xs font-bold text-amber-800">
          {t('surfaces.tacticalRadar.simBanner')}
        </p>
      </div>

      {/* UI Section 2: The Emergency Perimeter Lockdown Switch */}
      {currentRole === 'SuperAdmin' ? (
        !isLockdownActive ? (
          <div className="p-6 rounded-3xl bg-emerald-950 border-2 border-emerald-500/40 text-emerald-100 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-600 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-black uppercase bg-emerald-500/30 text-emerald-700">
                    {t('surfaces.tacticalRadar.secureBadge')}
                  </span>
                  <span className="text-xs font-mono text-emerald-600">{t('surfaces.tacticalRadar.safeFlow')}</span>
                </div>
                <h3 className="text-xl font-black text-temple-900 mt-1">
                  {t('surfaces.tacticalRadar.normalIngress')}
                </h3>
                <p className="text-xs text-emerald-700/80 mt-0.5">
                  {t('surfaces.tacticalRadar.statusLine')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleInitiateLockdown}
              className="px-6 py-4 rounded-2xl bg-rose-600 hover:bg-rose-700 active:scale-98 text-white font-black text-xs sm:text-sm shadow-xl shadow-rose-600/30 transition-all cursor-pointer flex items-center justify-center gap-2.5 shrink-0"
            >
              <PowerOff className="w-4 h-4" />
              <span>{t('surfaces.tacticalRadar.initiateBtn')}</span>
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-7 rounded-3xl bg-rose-950 border-2 border-rose-500/80 text-rose-100 shadow-2xl animate-pulse space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/30 text-rose-600 border border-rose-500/60 flex items-center justify-center shrink-0 shadow-lg">
                  <Siren className="w-8 h-8 animate-spin" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-0.5 rounded-full text-[11px] font-mono font-black uppercase bg-rose-500 text-slate-950 animate-bounce">
                      {t('surfaces.tacticalRadar.lockdownBadge')}
                    </span>
                    <span className="text-xs font-mono text-rose-600">{t('surfaces.tacticalRadar.redAlert')}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-temple-900 tracking-tight mt-1">
                    {t('surfaces.tacticalRadar.lockdownTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-rose-200 mt-1 max-w-2xl font-sans">
                    {t('surfaces.tacticalRadar.lockdownSub')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPinModal(true)}
                className="px-6 py-3.5 rounded-2xl bg-white hover:bg-slate-100 active:scale-98 text-rose-950 font-black text-xs sm:text-sm shadow-2xl transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
              >
                <Unlock className="w-4 h-4 text-rose-700" />
                <span>{t('surfaces.tacticalRadar.disengageBtn')}</span>
              </button>
            </div>

            {/* CSO PIN Verification Popover / Inline */}
            {showPinModal && (
              <div className="p-5 rounded-2xl bg-temple-100 border border-rose-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-temple-700">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span className="text-xs font-mono font-bold">
                    {t('surfaces.tacticalRadar.pinPrompt')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    maxLength={4}
                    value={csoPinInput}
                    onChange={(e) => setCsoPinInput(e.target.value)}
                    placeholder={t('surfaces.tacticalRadar.pinPlaceholder')}
                    className="w-28 px-3 py-2 bg-white border border-rose-500/40 rounded-xl text-center font-mono font-black text-temple-900 text-sm focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleDisengageLockdown}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    {t('surfaces.tacticalRadar.verifyUnlock')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPinModal(false)}
                    className="px-3 py-2 rounded-xl border border-temple-200 hover:bg-temple-100 text-xs text-temple-500 cursor-pointer"
                  >
                    {t('surfaces.tacticalRadar.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        <div className="p-6 rounded-3xl bg-slate-100 border border-slate-300 text-temple-500 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 opacity-75">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-temple-500 shrink-0" />
            <span className="text-xs sm:text-sm font-mono font-bold text-slate-600">
              {t('surfaces.tacticalRadar.restrictedLine')}
            </span>
          </div>
          <span className="text-[10px] font-mono uppercase bg-slate-200 border border-slate-300 px-2.5 py-1 rounded-lg text-slate-600 font-bold shrink-0">
            {t('surfaces.tacticalRadar.clearanceChip')}
          </span>
        </div>
      )}

      {/* UI Section 3: The Vector Radar Map */}
      <div className="bg-temple-100 border border-temple-200 rounded-3xl p-6 sm:p-8 shadow-2xl text-temple-900 space-y-6 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-temple-200 pb-4">
          <div>
            <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
              <Map className="w-4 h-4 text-amber-700" />
              {t('surfaces.tacticalRadar.blueprintTitle')}
            </span>
            <p className="text-xs text-temple-500 mt-0.5">
              {t('surfaces.tacticalRadar.blueprintSub')}
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="flex items-center gap-1 text-emerald-600">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> {t('surfaces.tacticalRadar.legendNormal')}
            </span>
            <span className="flex items-center gap-1 text-amber-700">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> {t('surfaces.tacticalRadar.legendHeavy')}
            </span>
            <span className="flex items-center gap-1 text-rose-600">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> {t('surfaces.tacticalRadar.legendChoke')}
            </span>
          </div>
        </div>

        {/* Tactical Schematic Blueprint Canvas */}
        <div className="bg-white rounded-2xl border border-temple-200 p-6 sm:p-8 relative min-h-[380px] flex flex-col justify-between">
          {/* Outer Perimeter Ring: Gates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {/* Gate 1 */}
            <div
              onClick={() => setSelectedNode('gate-1')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                selectedNode === 'gate-1'
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-temple-200 bg-temple-50 hover:border-temple-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-bold text-temple-600">{t('surfaces.tacticalRadar.gate1Name')}</span>
                <span className="text-emerald-600 font-bold">—/min</span>
              </div>
              <p className="text-[11px] text-temple-500">{t('surfaces.tacticalRadar.gate1Desc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-700">
                {t('surfaces.tacticalRadar.chipFluid')}
              </span>
            </div>

            {/* Gate 2 Sugam - The Choke Point Node */}
            <div
              onClick={() => setSelectedNode('gate-2')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative overflow-hidden ${
                selectedNode === 'gate-2'
                  ? 'border-rose-500 bg-rose-950/60 shadow-lg shadow-rose-500/20'
                  : 'border-rose-500/60 bg-rose-950/30 hover:border-rose-400'
              }`}
            >
              <div className="absolute top-2 right-2">
                <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping inline-block" />
              </div>
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-bold text-rose-600">{t('surfaces.tacticalRadar.gate2Name')}</span>
                <span className="text-rose-600 font-black animate-pulse">—/min</span>
              </div>
              <p className="text-[11px] text-temple-600">{t('surfaces.tacticalRadar.gate2Desc')}</p>
              <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-rose-500 text-white animate-pulse">
                {t('surfaces.tacticalRadar.chipChoke')}
              </span>
            </div>

            {/* Gate 3 Logistics */}
            <div
              onClick={() => setSelectedNode('gate-3')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                selectedNode === 'gate-3'
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-temple-200 bg-temple-50 hover:border-temple-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-bold text-temple-600">{t('surfaces.tacticalRadar.gate3Name')}</span>
                <span className="text-emerald-600 font-bold">—/min</span>
              </div>
              <p className="text-[11px] text-temple-500">{t('surfaces.tacticalRadar.gate3Desc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-700">
                {t('surfaces.tacticalRadar.chipOperational')}
              </span>
            </div>
          </div>

          {/* Intermediate Corridors & Connecting Lines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {/* Corridor Alpha - Pulsing Alert Node */}
            <div
              onClick={() => setSelectedNode('corridor-alpha')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                selectedNode === 'corridor-alpha'
                  ? 'border-amber-400 bg-amber-50 shadow-md shadow-amber-500/20'
                  : 'border-amber-500/60 bg-amber-50 hover:border-amber-400'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-black text-amber-700">{t('surfaces.tacticalRadar.corridorName')}</span>
                <span className="text-amber-700 font-mono font-bold animate-pulse">—/min</span>
              </div>
              <p className="text-[11px] text-temple-600">{t('surfaces.tacticalRadar.corridorDesc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/30 text-amber-700 font-bold">
                {t('surfaces.tacticalRadar.chipHighDensity')}
              </span>
            </div>

            {/* Holding Pen B */}
            <div
              onClick={() => setSelectedNode('holding-pen-b')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                selectedNode === 'holding-pen-b'
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-temple-200 bg-temple-50 hover:border-temple-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-bold text-temple-600">{t('surfaces.tacticalRadar.penName')}</span>
                <span className="text-emerald-600 font-bold">{t('surfaces.tacticalRadar.penCapacity').replace('{n}', '1,500')}</span>
              </div>
              <p className="text-[11px] text-temple-500">{t('surfaces.tacticalRadar.penDesc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-700">
                {t('surfaces.tacticalRadar.chipReady')}
              </span>
            </div>
          </div>

          {/* Sanctum Core & Egress Gate 4 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={() => setSelectedNode('sanctum-core')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                selectedNode === 'sanctum-core'
                  ? 'border-amber-400 bg-amber-50'
                  : 'border-temple-200 bg-temple-50 hover:border-temple-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-black text-amber-800">{t('surfaces.tacticalRadar.sanctumName')}</span>
                <span className="text-amber-700 font-bold">—/min</span>
              </div>
              <p className="text-[11px] text-temple-500">{t('surfaces.tacticalRadar.sanctumDesc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-700">
                {t('surfaces.tacticalRadar.chipControlled')}
              </span>
            </div>

            <div
              onClick={() => setSelectedNode('gate-4')}
              className={`p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                selectedNode === 'gate-4'
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-temple-200 bg-temple-50 hover:border-temple-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1">
                <span className="font-bold text-temple-600">{t('surfaces.tacticalRadar.gate4Name')}</span>
                <span className="text-emerald-600 font-bold">—/min</span>
              </div>
              <p className="text-[11px] text-temple-500">{t('surfaces.tacticalRadar.gate4Desc')}</p>
              <span className="inline-block mt-2 px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-700">
                {t('surfaces.tacticalRadar.chipEgress')}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Telemetry */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono text-temple-500 pt-2 border-t border-temple-200">
          <span className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
            <span>{t('surfaces.tacticalRadar.telemetryLine')}</span>
          </span>
          <span>
            {t('surfaces.tacticalRadar.selectedZone')} <strong className="text-amber-700 uppercase">{selectedNode}</strong>
          </span>
        </div>
      </div>
    </div>
  );
};

export default TacticalPerimeterRadar;
