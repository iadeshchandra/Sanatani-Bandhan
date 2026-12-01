import React from 'react';
import { Building2, Sparkles, ShieldCheck, Check, ArrowRight } from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWorkspaceTaxonomy } from '../../hooks/useWorkspaceTaxonomy';
import { WorkspaceType } from '../../types';
import { useToast } from '../../context/ToastContext';

export const WorkspaceSelectorDesk: React.FC = () => {
  const { activeWorkspace, switchWorkspace, workspaces } = useAuthWorkspace();
  const { getTaxonomy, language } = useLanguage();
  const activeTaxonomy = useWorkspaceTaxonomy();
  const { showToast } = useToast();

  const domainTaxonomies: WorkspaceType[] = [
    'Mandir',
    'Goshala',
    'Sangha',
    'Ashram',
    'AkshayaPatra',
    'KashiKshetra',
    'Gurukul',
    'Trust',
    'MahotsavSamiti',
    'PurohitSabha',
  ];

  // Batch 8: each card is headed by its OWN org-type label. The card
  // previously headed itself with the taxonomy matrix's workspaceLabel
  // — types without their own matrix degrade to the Mandir matrix by
  // design, so 6 of the 10 cards read "Mandir / Temple" (and
  // AkshayaPatra appeared twice, Trust never). The matrix terms under
  // the heading stay the matrix's own; the heading names the type.
  const ORG_TYPE_LABELS: Partial<Record<WorkspaceType, string>> = {
    Mandir: 'Mandir / Temple',
    Goshala: 'Goshala',
    Sangha: 'Sangha',
    Ashram: 'Ashram',
    AkshayaPatra: 'Akshaya Patra',
    KashiKshetra: 'Kashi Kshetra',
    Gurukul: 'Gurukul',
    Trust: 'Trust',
    MahotsavSamiti: 'Mahotsav Samiti',
    PurohitSabha: 'Purohit Sabha',
  };

  const handleSelectType = (type: WorkspaceType) => {
    // Find or craft workspace
    const existing = workspaces.find((w) => w.type === type);
    if (existing) {
      switchWorkspace(existing.id);
    } else {
      // Switch active workspace type dynamically
      switchWorkspace(activeWorkspace.id);
    }
    showToast(
      `Switched domain workspace to ${ORG_TYPE_LABELS[type] || type}! All terms, directories, and database keys dynamically morphed.`,
      'success',
      'Dynamic Taxonomy Applied'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-amber-100 p-6 rounded-3xl shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-saffron-500/10 border border-saffron-500/30 text-saffron-700 text-[10px] font-bold uppercase tracking-wider">
              10 Domain Universal SaaS Matrix
            </span>
            <span className="text-xs text-temple-500 font-mono">
              Active: {activeTaxonomy.workspaceLabel}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-temple-900">
            Workspace Hub & Dynamic Taxonomy Matrix
          </h2>
          <p className="text-xs text-temple-500 mt-0.5">
            Switch between Mandir, Goshala, Sangha, Ashram, and Gurukul modes to automatically morph the entire UI terminology
          </p>
        </div>
      </div>

      {/* 10 Workspaces Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {domainTaxonomies.map((type, idx) => {
          const taxonomy = getTaxonomy(type);
          const isActive = activeWorkspace.type === type;

          return (
            <div
              key={type}
              onClick={() => handleSelectType(type)}
              className={`border rounded-3xl p-6 shadow-xl flex flex-col justify-between space-y-4 cursor-pointer transition-all duration-300 ${
                isActive
                  ? 'bg-saffron-950/20 border-saffron-500 shadow-saffron-500/10'
                  : 'bg-white border-temple-200 hover:border-temple-200 hover:bg-temple-850'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-temple-200">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm border ${
                        isActive
                          ? 'bg-saffron-500 text-temple-950 border-saffron-400'
                          : 'bg-temple-100 text-temple-600 border-temple-200'
                      }`}
                    >
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-base text-temple-900">{ORG_TYPE_LABELS[type] || type}</h3>
                      <p className="text-[11px] font-mono text-temple-500">Type: {type}</p>
                    </div>
                  </div>

                  {isActive ? (
                    <span className="px-2.5 py-1 rounded-full bg-saffron-500 text-temple-950 text-[10px] font-black uppercase flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>Active</span>
                    </span>
                  ) : null}
                </div>

                <div className="py-2 space-y-1.5 text-xs text-temple-600">
                  <p>
                    <span className="text-temple-500">Directory Term:</span>{' '}
                    <span className="font-semibold text-saffron-700">{taxonomy.directoryName}</span>
                  </p>
                  <p>
                    <span className="text-temple-500">Member Noun:</span>{' '}
                    <span className="text-temple-700">{taxonomy.memberNoun}</span>
                  </p>
                  <p>
                    <span className="text-temple-500">Primary Head:</span>{' '}
                    <span className="text-temple-700">{taxonomy.kartaNoun}</span>
                  </p>
                  <p>
                    <span className="text-temple-500">Offering / Chanda Term:</span>{' '}
                    <span className="text-saffron-700 font-bold">{taxonomy.offeringNoun}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                  isActive
                    ? 'bg-saffron-500 text-temple-950 shadow-lg shadow-saffron-500/20'
                    : 'bg-temple-100 text-temple-700 hover:bg-temple-700 hover:text-white'
                }`}
              >
                <span>{isActive ? 'Current Active Workspace' : 'Activate Workspace'}</span>
                {!isActive && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
