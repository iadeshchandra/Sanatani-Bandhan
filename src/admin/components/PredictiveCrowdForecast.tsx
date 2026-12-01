/**
 * AUDIT BATCH 7 — SAMPLE PANEL, NO AI CLAIM. This GodMode widget used
 * to present itself as "Gemini 2.5 … Real-Time AI" with a hardcoded
 * 96.4% confidence, an invented +380% / 280,000-devotee surge, and
 * buttons that pretended to dispatch sevadars and prasad. None of
 * that exists. The app's real forecast is src/lib/festivalForecast.ts
 * — plain rules over ONE institution's own festival registers,
 * computed inside that institution's desks. This platform panel has
 * no institution register in scope, so it cannot show the engine's
 * output; it is labelled SAMPLE and the fake actions are removed.
 */
import React from 'react';
import {
  BrainCircuit,
  TrendingUp,
  Calendar,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import { SampleBadge } from '../../components/common/SampleBadge';

export const PredictiveCrowdForecast: React.FC = () => {
  return (
    <div className="bg-white border border-temple-200 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between text-temple-900">
      {/* Background Ambience */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div>
        {/* Header Tag & Title */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-700">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-temple-900 tracking-wide uppercase">
                  Panchang & Surge Forecast
                </h3>
                <SampleBadge />
              </div>
              <p className="text-[11px] text-temple-500">
                Sample panel &bull; the working forecast runs inside each institution&rsquo;s own festival planning
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-temple-100 border border-temple-200 text-[11px] font-mono text-amber-700">
            <Calendar className="w-3.5 h-3.5 text-temple-500" />
            <span>Vikram Samvat 2083</span>
          </div>
        </div>

        {/* Sample scenario — illustrative only, nothing computed here */}
        <div className="p-4 rounded-xl bg-temple-50 border border-amber-500/30 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-amber-700 uppercase tracking-wider text-[11px]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              Sample scenario: a major Ekadashi approaches
            </span>
            <span className="text-[11px] font-mono text-temple-500">SAMPLE</span>
          </div>

          <p className="text-xs sm:text-sm text-temple-600 leading-relaxed font-sans">
            This panel shows the shape of a festival-surge briefing. No forecast has been computed
            here: in a real institution, expected footfall, peak darshan windows and prasad
            quantities are worked out from that institution&rsquo;s own festival registers by
            plain rules &mdash; never by an AI model, and never with invented precision.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PredictiveCrowdForecast;
