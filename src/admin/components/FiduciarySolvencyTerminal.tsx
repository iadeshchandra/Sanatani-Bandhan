/**
 * AUDIT BATCH 7 — ILLUSTRATIVE PANEL. Every figure in this component
 * is hardcoded sample data: the platform has no aggregate solvency
 * data source (no cross-tenant collection exists, and none may be
 * invented). The panel therefore carries a permanent SAMPLE label and
 * makes no solvency, statutory or compliance claim. If a real
 * platform aggregate is ever built, it must be computed from real
 * tenant records and this banner removed in the same change.
 */
import React from 'react';
import { SampleBadge } from '../../components/common/SampleBadge';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import {
  Landmark,
  TrendingUp,
  Percent,
  ArrowUpRight,
  Clock,
  Globe,
} from 'lucide-react';

const SOLVENCY_DATA = [
  { month: 'Apr', expense: 1850000, corpusGrowth: 4800000 },
  { month: 'May', expense: 2100000, corpusGrowth: 5400000 },
  { month: 'Jun', expense: 1950000, corpusGrowth: 6100000 },
  { month: 'Jul', expense: 2600000, corpusGrowth: 7800000 }, // Shravan Peak
  { month: 'Aug', expense: 2400000, corpusGrowth: 8900000 },
  { month: 'Sep', expense: 2200000, corpusGrowth: 9600000 },
];

export const FiduciarySolvencyTerminal: React.FC = () => {
  return (
    <div className="bg-white border border-temple-200 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between text-temple-900">
      {/* Background Ambience */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-temple-900 tracking-wide uppercase">
                  Institutional Fiduciary Solvency & Corpus Lock
                </h3>
                <SampleBadge />
              </div>
              <p className="text-[11px] text-temple-500">
                Illustrative layout only — no live platform accounts are connected to this panel, and every figure below is sample data.
              </p>
            </div>
          </div>
        </div>

        {/* Sub-Metrics Band */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          {/* Stat 1: Burn Rate */}
          <div className="p-3 rounded-xl bg-temple-50 border border-temple-200">
            <span className="text-[10px] text-temple-500 font-bold uppercase tracking-wider block">
              Current Burn Rate
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-base font-black font-mono text-temple-900">₹22.0L</span>
              <span className="text-[10px] text-temple-500 font-medium">/ month</span>
            </div>
            <span className="text-[10px] text-temple-500 mt-1 block">
              Annadanam & Staff Payroll
            </span>
          </div>

          {/* Stat 2: Operational Runway */}
          <div className="p-3 rounded-xl bg-temple-50 border border-temple-200">
            <span className="text-[10px] text-temple-500 font-bold uppercase tracking-wider block">
              Operational Runway
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-base font-black font-mono text-emerald-600">38.4 Months</span>
            </div>
            <span className="text-[10px] text-temple-500 font-semibold mt-1 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Illustrative figure
            </span>
          </div>

          {/* Stat 3: FCRA vs Domestic Split */}
          <div className="p-3 rounded-xl bg-temple-50 border border-temple-200">
            <span className="text-[10px] text-temple-500 font-bold uppercase tracking-wider block">
              FCRA vs Domestic Split
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-base font-black font-mono text-indigo-700">14%</span>
              <span className="text-xs text-temple-500">/ 86%</span>
            </div>
            <span className="text-[10px] text-temple-500 mt-1 block">
              Illustrative split
            </span>
          </div>
        </div>

        {/* ComposedChart: Expenses (Bar) vs Corpus Growth (Area) */}
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={SOLVENCY_DATA} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="corpusGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                tickFormatter={(val) => `₹${(val / 100000).toFixed(0)}L`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#fff',
                  fontSize: '11px',
                }}
                formatter={(val: any, name: any) => [`₹${Number(val).toLocaleString('en-IN')}`, name]}
              />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                iconType="circle"
              />
              <Bar dataKey="expense" name="Operational Expenses (sample)" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={22} />
              <Area
                type="monotone"
                dataKey="corpusGrowth"
                name="Corpus Growth (sample)"
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#corpusGrad)"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="pt-3 border-t border-temple-200 flex items-center justify-between text-[11px] text-temple-500 font-mono">
        <span>Sample panel — figures are illustrative, not live accounts</span>
        <span className="font-bold">SAMPLE</span>
      </div>
    </div>
  );
};

export default FiduciarySolvencyTerminal;
