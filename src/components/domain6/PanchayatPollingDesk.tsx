import React, { useState, useMemo } from 'react';
import { appLocale } from '../../lib/format';
import { Vote, Plus, Archive, Timer, CheckCircle2, XCircle, Clock, FileText, Search, UserCheck, ShieldAlert, BarChart3, Users, Lock, ChevronRight, Info } from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { openPlanUpgrade } from '../../billing/PlanUpgradeFlow';
import { TrusteeResolution } from '../../types';
import {
  resolutionEffectiveStatus, resolutionIsOpen, resolutionQuorumMet, hasUserVoted,
} from '../../lib/resolutionLogic';
import { usePlanGate } from '../../hooks/usePlanGate';
import { UpsellModal } from '../common/UpsellModal';
import { CommunityPollsTab } from './CommunityPollsTab';
import { LocalOnlyBadge } from '../common/LocalOnlyBadge';
import { SelectionPill } from '../common/ui/SelectionPill';

export const PanchayatPollingDesk: React.FC = () => {
  const { activeWorkspace, currentUser, currentRole, firebaseUser } = useAuthWorkspace();
  const { resolutions, addResolution, voteOnResolution, devotees } = useData();
  const { showToast } = useToast();
  const { checkGate, showUpsell, upsellModule, closeUpsell } = usePlanGate();
  
  const [deskMode, setDeskMode] = useState<'Resolutions' | 'CommunityPolls'>('Resolutions');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'Active' | 'Archived'>('Active');
  
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deadlineDays, setDeadlineDays] = useState(7);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [proposedBy, setProposedBy] = useState(currentUser?.name || 'Admin');
  const [secondedBy, setSecondedBy] = useState('');
  const [auditPoll, setAuditPoll] = useState<TrusteeResolution | null>(null);
  // EVENTS + POLLS P0: "have I voted" is read from the resolution's own
  // recorded voters map under my real uid — never from screen memory.
  const myUid = firebaseUser?.uid || '';

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkGate('events', resolutions.length)) return;
    if (!title.trim()) return showToast("Title is required", "error");

    // Next number in this year's series — from the highest number in
    // use, never from the list length (deleted drafts used to make the
    // length-based number collide with a surviving resolution).
    const year = new Date().getFullYear();
    const maxSuffix = resolutions.reduce((m, r) => {
      const match = new RegExp(`^RES-${year}-(\\d+)$`).exec(r.resolutionNumber || '');
      return match ? Math.max(m, parseInt(match[1], 10)) : m;
    }, 0);

    const newRes: Partial<TrusteeResolution> = {
      resolutionNumber: `RES-${year}-${String(maxSuffix + 1).padStart(3, '0')}`,
      date: new Date().toISOString(),
      title: title.trim(),
      description: description.trim(),
      proposedBy: proposedBy.trim(),
      secondedBy: secondedBy.trim(),
      votesInFavor: 1, // Proposer automatically votes in favor
      votesAgainst: 0,
      status: 'Pending Review',
      quorumMet: false,
      details: 'Awaiting board votes.',
      expiresAt: Date.now() + (deadlineDays * 24 * 60 * 60 * 1000)
    };

    // Defects batch (2026-12-11): addResolution returns false when the
    // quota gate refuses (it toasts the reason itself). The desk used
    // to ignore that, claim success, close the form and discard the
    // trustee's input. On refusal: stay open, keep the input, claim
    // nothing. On acceptance the settle toast comes from DataContext.
    if (!addResolution(newRes as Omit<TrusteeResolution, 'id'>)) return;
    setIsAddModalOpen(false);
    setTitle('');
    setDescription('');
    setSecondedBy('');
  };

  const handleVote = (res: TrusteeResolution, inFavor: boolean) => {
    if (!resolutionIsOpen(res, Date.now())) {
      showToast("Voting on this resolution has closed.", "error");
      return;
    }
    if (hasUserVoted(res, myUid)) {
      showToast("You have already cast your vote on this resolution.", "error");
      return;
    }
    voteOnResolution(res.id, inFavor ? 'favor' : 'against');
    showToast(inFavor ? "Vote Cast: IN FAVOR" : "Vote Cast: AGAINST", "success");
  };

  const filteredResolutions = useMemo(() => {
    const now = Date.now();
    return resolutions.filter(r => {
      const matchesSearch = r.title.toLowerCase().includes(searchTerm.toLowerCase()) || r.resolutionNumber.toLowerCase().includes(searchTerm.toLowerCase());
      // Derived status: an open resolution past its deadline counts as
      // concluded (its outcome follows from the record) even before
      // the persisted conclusion lands — voting is frozen either way.
      const isActive = resolutionEffectiveStatus(r, now) === 'Pending Review';
      const matchesView = viewMode === 'Active' ? isActive : !isActive;
      return matchesSearch && matchesView;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [resolutions, searchTerm, viewMode]);

  const stats = useMemo(() => {
    const now = Date.now();
    return {
      total: resolutions.length,
      passed: resolutions.filter(r => resolutionEffectiveStatus(r, now) === 'Passed').length,
      active: resolutions.filter(r => resolutionEffectiveStatus(r, now) === 'Pending Review').length
    };
  }, [resolutions]);

  // Real consensus figure, computed from the decided record — the old
  // card quoted a hard-coded "85% majority" that described nothing.
  const consensus = useMemo(() => {
    const now = Date.now();
    const decided = resolutions.filter(r => {
      const s = resolutionEffectiveStatus(r, now);
      return (s === 'Passed' || s === 'Rejected') && (r.votesInFavor + r.votesAgainst) > 0;
    });
    if (decided.length === 0) return null;
    const avg = decided.reduce((sum, r) => sum + (r.votesInFavor / (r.votesInFavor + r.votesAgainst)) * 100, 0) / decided.length;
    return { count: decided.length, avgMajority: Math.round(avg) };
  }, [resolutions]);

  const renderTimerProgress = (res: TrusteeResolution) => {
    if (!res.expiresAt) return null;
    const now = Date.now();
    const createdTime = new Date(res.date).getTime();
    const totalTime = res.expiresAt - createdTime;
    const timeLeft = res.expiresAt - now;
    
    if (timeLeft <= 0) return (
      <div className="mt-4 w-full">
         <span className="text-[10px] font-black uppercase tracking-widest text-red-500 bg-red-500/10 px-2 py-1 rounded border border-red-500/20">Voting Closed</span>
      </div>
    );

    const percentLeft = Math.max(0, Math.min(100, (timeLeft / totalTime) * 100));
    const isUrgent = timeLeft < 24 * 60 * 60 * 1000;
    
    const hoursLeft = Math.floor(timeLeft / (60 * 60 * 1000));
    const minsLeft = Math.floor((timeLeft % (60 * 60 * 1000)) / (60 * 1000));
    const daysLeft = Math.ceil(timeLeft / (24 * 60 * 60 * 1000));
    
    const timeText = isUrgent ? `${hoursLeft}h ${minsLeft}m remaining` : `${daysLeft} days remaining`;

    return (
      <div className="mt-4 w-full flex flex-col gap-1.5">
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-temple-500 flex items-center gap-1.5">
            <Timer size={12} className={isUrgent ? 'text-saffron-500 animate-pulse' : 'text-peacock-300'} />
            Deadline
          </span>
          <span className={`text-[10px] font-black tracking-wide ${isUrgent ? 'text-saffron-500' : 'text-temple-600'}`}>
            {timeText}
          </span>
        </div>
        <div className="w-full bg-temple-100 rounded-full h-1.5 overflow-hidden shadow-inner border border-temple-200">
          <div 
            className={`h-full rounded-full transition-all duration-1000 ${isUrgent ? 'bg-saffron-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]' : 'bg-peacock-500'}`}
            style={{ width: `${percentLeft}%` }}
          ></div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-temple-100 text-temple-700">
      {/* Header & Desk Switcher */}
      <div className="shrink-0 border-b border-temple-200 bg-white/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-temple-900 tracking-tight flex items-center gap-3">
                <Vote className="w-8 h-8 text-saffron-500" />
                Panchayat Polling & Quorum
              </h1>
              <p className="text-sm text-temple-500 mt-1 font-medium max-w-2xl">
                Board decision-making with a recorded vote for every member. Propose resolutions, track real consensus against the actual board, and launch community polls — every conclusion is written to the workspace history.
              </p>
            </div>
          </div>
          
          <div className="flex gap-1 bg-temple-100 p-1 rounded-xl w-fit mt-6 border border-temple-200 shadow-inner">
            <SelectionPill
              tone="light"
              selected={deskMode === 'Resolutions'}
              onClick={() => setDeskMode('Resolutions')}
              className="uppercase tracking-widest font-black"
            >
              Trust Board Resolutions
            </SelectionPill>
            <SelectionPill
              tone="light"
              selected={deskMode === 'CommunityPolls'}
              onClick={() => setDeskMode('CommunityPolls')}
              className="uppercase tracking-widest font-black"
            >
              Community Polls
            </SelectionPill>
          </div>
        </div>
      </div>

      {deskMode === 'Resolutions' ? (
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
          
          {/* AI Insights & Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
             <div className="md:col-span-2 bg-white border border-saffron-500/30 rounded-card shadow-card p-5 relative overflow-hidden flex items-center gap-4">
                <div className="absolute top-0 left-0 w-1 h-full bg-saffron-500"></div>
                <div className="w-10 h-10 rounded-full bg-saffron-500/15 flex items-center justify-center shrink-0">
                   <BarChart3 className="w-5 h-5 text-saffron-700" />
                </div>
                <div>
                   <h3 className="text-sm font-black text-temple-900">Panchayat AI Assistant</h3>
                   <p className="text-xs text-temple-600 mt-0.5 leading-relaxed">
                     {consensus
                       ? <>Across the {consensus.count} concluded resolutions on record, the winning side held an average {consensus.avgMajority}% majority.</>
                       : <>No concluded resolutions yet — once the board decides, the real consensus record will be summarised here.</>}
                     {stats.active > 0 && <span className="text-saffron-700 ml-1">You have {stats.active} active proposals requiring a vote.</span>}
                   </p>
                </div>
             </div>
             <div className="bg-white border border-temple-200 rounded-card shadow-card p-5 flex flex-col justify-center items-center text-center">
                <span className="text-3xl font-black text-temple-900">{stats.active}</span>
                <span className="text-[10px] font-black uppercase tracking-widest text-temple-500 mt-1">Active Polling</span>
             </div>
             <div className="bg-white border border-temple-200 rounded-card shadow-card p-5 flex flex-col justify-center items-center text-center">
                <span className="text-3xl font-black text-emerald-600">{stats.passed}</span>
                <span className="text-[10px] font-black uppercase tracking-widest text-temple-500 mt-1">Passed Resolutions</span>
             </div>
          </div>

          {/* Controls */}
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white/50 p-4 rounded-card border border-temple-200">
            <div className="flex items-center bg-temple-100 rounded-xl p-1 border border-temple-200 w-full sm:w-auto shrink-0">
              <button
                onClick={() => setViewMode('Active')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewMode === 'Active' ? 'bg-cta text-white shadow-sm' : 'text-temple-500 hover:text-temple-600'}`}
              >
                Active Voting
              </button>
              <button
                onClick={() => setViewMode('Archived')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${viewMode === 'Archived' ? 'bg-cta text-white shadow-sm' : 'text-temple-500 hover:text-temple-600'}`}
              >
                Concluded Log
              </button>
            </div>
            
            <div className="flex-1 w-full relative">
              <Search className="w-4 h-4 text-temple-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search resolutions by title or number..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-temple-100 border border-temple-200 rounded-xl text-sm text-temple-700 placeholder-temple-600 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all"
              />
            </div>
            
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="w-full sm:w-auto px-5 py-2.5 bg-cta hover:bg-cta-hover text-white rounded-xl text-sm font-bold shadow-lg shadow-saffron-700/20 transition-all flex items-center justify-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" /> Propose Resolution
            </button>
          </div>

          {/* Resolution Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredResolutions.map(res => {
              const totalVotes = res.votesInFavor + res.votesAgainst;
              const favorWidth = totalVotes > 0 ? (res.votesInFavor / totalVotes) * 100 : 0;
              const againstWidth = totalVotes > 0 ? (res.votesAgainst / totalVotes) * 100 : 0;
              const effStatus = resolutionEffectiveStatus(res, Date.now());
              const quorum = resolutionQuorumMet(res);
              const myVote = myUid ? res.voters?.[myUid] : undefined;
              const open = resolutionIsOpen(res, Date.now());

              return (
                <div key={res.id} className="bg-white border border-temple-200 rounded-card shadow-card p-5 hover:border-saffron-500/30 transition-all shadow-sm flex flex-col group relative">
                  <div className="flex justify-between items-start gap-4 mb-4">
                     <div>
                       <div className="flex items-center gap-2 mb-1.5">
                         <span className="text-[10px] font-mono text-peacock-300 bg-peacock-500/10 px-1.5 py-0.5 rounded border border-peacock-500/30">{res.resolutionNumber}</span>
                         <span className="text-[10px] text-temple-500 font-bold">{new Date(res.date).toLocaleDateString(appLocale())}</span>
                       </div>
                       <h3 className="font-black text-lg text-temple-900 leading-tight">{res.title}</h3>
                     </div>
                     <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest shrink-0 border ${
                        effStatus === 'Passed' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                        effStatus === 'Pending Review' ? 'bg-saffron-500/10 text-saffron-500 border-saffron-500/20' :
                        effStatus === 'Rejected' ? 'bg-red-500/10 text-red-600 border-red-500/20' :
                        'bg-temple-100 text-temple-500 border-temple-200'
                      }`}>
                        {effStatus}
                      </span>
                  </div>

                  {res.description && (
                    <p className="text-sm text-temple-500 mb-4 line-clamp-3 leading-relaxed">
                      {res.description}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 mb-5 p-3 bg-temple-50 rounded-xl border border-temple-200/50">
                     <div>
                       <p className="text-[9px] font-black uppercase tracking-widest text-temple-500 mb-0.5">Proposed By</p>
                       <p className="text-xs font-bold text-temple-600 truncate">{res.proposedBy}</p>
                     </div>
                     {res.secondedBy && (
                       <div>
                         <p className="text-[9px] font-black uppercase tracking-widest text-temple-500 mb-0.5">Seconded By</p>
                         <p className="text-xs font-bold text-temple-600 truncate">{res.secondedBy}</p>
                       </div>
                     )}
                  </div>

                  <div className="mt-auto space-y-4">
                     {/* Voting Bar */}
                     <div className="space-y-1.5">
                       <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest">
                          <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 size={12}/> {res.votesInFavor} In Favor</span>
                          <span className="text-red-600 flex items-center gap-1">{res.votesAgainst} Against <XCircle size={12}/></span>
                       </div>
                       <div className="w-full h-2 flex rounded-full overflow-hidden bg-temple-100">
                          {totalVotes > 0 ? (
                            <>
                              <div className="bg-emerald-500 transition-all" style={{ width: `${favorWidth}%` }}></div>
                              <div className="bg-red-500 transition-all" style={{ width: `${againstWidth}%` }}></div>
                            </>
                          ) : (
                            <div className="w-full bg-temple-100"></div>
                          )}
                       </div>
                       <div className="text-center">
                         <span className="text-[9px] font-bold text-temple-500 uppercase tracking-widest">{totalVotes} Total Votes Cast</span>
                         <span className="block text-[9px] font-bold text-temple-500 uppercase tracking-widest mt-0.5">
                           {res.boardSize
                             ? `${totalVotes} of ${res.boardSize} board members · ${quorum ? 'quorum met' : 'quorum not yet met'}`
                             : 'Board size not recorded for this resolution'}
                         </span>
                       </div>
                     </div>

                     {/* Progress Timer */}
                     {viewMode === 'Active' && renderTimerProgress(res)}

                     {/* Action Buttons */}
                     <div className="flex items-center gap-2 pt-2 border-t border-temple-200">
                        {viewMode === 'Active' ? (
                          myVote ? (
                            <p className="w-full text-center text-xs font-black text-temple-600 bg-temple-100 border border-temple-200 py-2 rounded-xl">
                              ✓ Your vote is recorded: {myVote === 'favor' ? 'IN FAVOR' : 'AGAINST'}
                            </p>
                          ) : (
                            <>
                              <button
                                onClick={() => handleVote(res, true)}
                                disabled={!open || !myUid}
                                className="flex-1 bg-temple-100 hover:bg-emerald-500/10 text-emerald-700 border border-temple-200 hover:border-emerald-500/50 py-2 rounded-xl text-xs font-black transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Vote In Favor
                              </button>
                              <button
                                onClick={() => handleVote(res, false)}
                                disabled={!open || !myUid}
                                className="flex-1 bg-temple-100 hover:bg-red-500/10 text-red-600 border border-temple-200 hover:border-red-500/50 py-2 rounded-xl text-xs font-black transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Vote Against
                              </button>
                            </>
                          )
                        ) : (
                          <button
                            onClick={() => setAuditPoll(res)}
                            className="w-full bg-peacock-500/10 hover:bg-peacock-500/20 text-peacock-300 py-2 rounded-xl text-xs font-black transition-all border border-peacock-500/30 flex items-center justify-center gap-2"
                          >
                            <ShieldAlert size={14} />
                            View Voting Record
                          </button>
                        )}
                     </div>
                  </div>
                </div>
              );
            })}
            
            {filteredResolutions.length === 0 && (
              <div className="col-span-1 lg:col-span-2 py-16 flex flex-col items-center justify-center bg-white/30 border border-temple-200 border-dashed rounded-card">
                <div className="w-16 h-16 rounded-2xl bg-temple-100 flex items-center justify-center mb-4">
                  <Archive className="w-8 h-8 text-temple-600" />
                </div>
                <h3 className="text-temple-600 font-bold text-lg">No {viewMode.toLowerCase()} resolutions found</h3>
                <p className="text-temple-500 text-sm mt-1 max-w-sm text-center">
                  {viewMode === 'Active' 
                    ? "There are currently no proposals awaiting board votes. Click 'Propose Resolution' to start a new consensus." 
                    : "No historical resolutions match your current filters."}
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <CommunityPollsTab />
      )}

      {/* Propose Resolution Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/80 backdrop-blur-sm">
          <div className="bg-white border border-temple-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full flex flex-col overflow-hidden text-temple-900 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-temple-200 px-6 pt-5 shrink-0">
              <h3 className="text-xl font-black text-temple-900 flex items-center gap-2">
                 <Vote className="text-saffron-500 w-6 h-6"/> Propose Resolution <LocalOnlyBadge />
              </h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-temple-500 hover:text-temple-600 p-1 bg-temple-100 rounded-full transition-colors">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreatePoll} className="flex flex-col min-h-0 grow">
              <div className="overflow-y-auto min-h-0 px-6 py-4 space-y-4">
              <div>
                <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5">Resolution Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Annual Mandir Renovation Budget"
                  className="w-full bg-temple-100 border border-temple-200 rounded-xl px-4 py-3 text-sm text-temple-700 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all placeholder:text-temple-600"
                />
              </div>
              
              <div>
                <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5">Detailed Abstract</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain the purpose and expected outcome of this resolution..."
                  rows={4}
                  className="w-full bg-temple-100 border border-temple-200 rounded-xl px-4 py-3 text-sm text-temple-700 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all custom-scrollbar placeholder:text-temple-600"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5">Proposed By *</label>
                  <input
                    type="text"
                    required
                    value={proposedBy}
                    onChange={(e) => setProposedBy(e.target.value)}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-4 py-3 text-sm text-temple-700 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5">Seconded By</label>
                  <input
                    type="text"
                    value={secondedBy}
                    onChange={(e) => setSecondedBy(e.target.value)}
                    placeholder="Optional Name"
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl px-4 py-3 text-sm text-temple-700 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all placeholder:text-temple-600"
                  />
                </div>
              </div>
              
              <div>
                <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5">Voting Window (Days)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="1"
                    max="30"
                    value={deadlineDays}
                    onChange={(e) => setDeadlineDays(Number(e.target.value))}
                    className="flex-1 accent-saffron-600"
                  />
                  <span className="bg-temple-100 border border-temple-200 px-4 py-2 rounded-xl text-sm font-bold text-temple-600 min-w-[80px] text-center">
                    {deadlineDays} Days
                  </span>
                </div>
              </div>
              
              </div>
              <div className="flex items-center justify-end gap-3 shrink-0 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-sm text-temple-500 hover:text-temple-700 hover:bg-temple-100 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-white font-bold text-sm shadow-lg shadow-saffron-700/20 transition-all flex items-center gap-2"
                >
                  <CheckCircle2 size={16}/> Launch Resolution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Voting Record Modal — the REAL record: who voted (board
          resolutions are named votes), the tally, quorum against the
          actual board size, and the conclusion. Nothing here is
          simulated; resolutions that predate recorded ballots say so. */}
      {auditPoll && (() => {
        const voterEntries = Object.entries(auditPoll.voters || {}) as [string, 'favor' | 'against'][];
        const favorVoters = voterEntries.filter(([, c]) => c === 'favor');
        const againstVoters = voterEntries.filter(([, c]) => c === 'against');
        const nameFor = (uid: string) => {
          const m = devotees.find(d => d.id === uid || (d as any).userId === uid);
          return (m as any)?.fullName || (m as any)?.name || 'Board member';
        };
        const effStatus = resolutionEffectiveStatus(auditPoll, Date.now());
        const quorum = resolutionQuorumMet(auditPoll);
        return (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/80 backdrop-blur-sm">
          <div className="bg-white border border-temple-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            <div className="p-6 border-b border-temple-200 flex justify-between items-center bg-temple-100">
              <div>
                <h3 className="text-xl font-black text-temple-900 flex items-center gap-2">
                  <ShieldAlert className="text-peacock-300 w-6 h-6"/> Voting Record
                </h3>
                <p className="text-[10px] font-black text-temple-500 uppercase tracking-widest mt-1">Recorded ballots & conclusion</p>
              </div>
              <button onClick={() => setAuditPoll(null)} className="text-temple-500 hover:text-temple-600 bg-temple-100 p-1.5 rounded-full transition-colors">
                 <XCircle className="w-5 h-5"/>
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-5 custom-scrollbar">
               <div className="bg-temple-100 p-5 rounded-2xl border border-temple-200 shadow-inner">
                 <p className="text-[9px] font-black text-peacock-300 uppercase tracking-widest mb-1">Target Resolution</p>
                 <p className="text-sm font-bold text-temple-700 leading-snug">{auditPoll.title}</p>
                 <p className="text-[10px] font-mono text-temple-500 mt-2">{auditPoll.resolutionNumber}</p>
                 <div className="flex flex-wrap gap-2 mt-3">
                   <span className="text-[10px] font-black bg-temple-100 px-2.5 py-1 rounded-lg border border-temple-200 text-temple-600 uppercase tracking-widest">{effStatus}</span>
                   <span className="text-[10px] font-black bg-temple-100 px-2.5 py-1 rounded-lg border border-temple-200 text-temple-600 uppercase tracking-widest">
                     {auditPoll.boardSize
                       ? `${auditPoll.votesInFavor + auditPoll.votesAgainst} of ${auditPoll.boardSize} board · quorum ${quorum ? 'met' : 'not met'}`
                       : 'Board size not recorded'}
                   </span>
                   {auditPoll.concludedAt && (
                     <span className="text-[10px] font-black bg-temple-100 px-2.5 py-1 rounded-lg border border-temple-200 text-temple-600 uppercase tracking-widest">
                       Concluded {new Date(auditPoll.concludedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                     </span>
                   )}
                 </div>
                 {auditPoll.concludedAt ? (
                   <p className="text-[11px] text-temple-500 leading-relaxed mt-3">This conclusion is recorded in the workspace History (the audit chain), where it cannot be edited or deleted.</p>
                 ) : effStatus !== 'Pending Review' ? (
                   <p className="text-[11px] text-temple-500 leading-relaxed mt-3">The deadline has passed, so this outcome is final; the persisted conclusion and its History entry are written by the first device that opens the workspace.</p>
                 ) : null}
               </div>

               {voterEntries.length === 0 ? (
                 <div className="border border-temple-200 rounded-2xl bg-white p-5">
                   <p className="text-xs font-medium text-temple-500 leading-relaxed text-center">
                     This resolution predates recorded ballots, so only the totals survive: {auditPoll.votesInFavor} in favor, {auditPoll.votesAgainst} against. Resolutions proposed now record every ballot by name.
                   </p>
                 </div>
               ) : (
                 <>
                   <div className="border border-temple-200 rounded-card overflow-hidden bg-white shadow-card">
                      <div className="bg-temple-50 p-4 border-b border-temple-200 flex justify-between items-center">
                        <span className="text-sm font-black text-emerald-600 flex items-center gap-2"><CheckCircle2 size={16}/> Votes In Favor</span>
                        <span className="text-xs font-black bg-temple-100 px-3 py-1 rounded-lg border border-temple-200 text-temple-600">{auditPoll.votesInFavor}</span>
                      </div>
                      <div className="p-3 space-y-1">
                         {favorVoters.length > 0 ? favorVoters.map(([uid]) => (
                           <p key={uid} className="text-xs font-bold text-temple-600 px-2 py-1.5">{nameFor(uid)}</p>
                         )) : <p className="text-xs text-temple-500 px-2 py-1.5">None recorded.</p>}
                      </div>
                   </div>

                   <div className="border border-temple-200 rounded-card overflow-hidden bg-white shadow-card">
                      <div className="bg-temple-50 p-4 border-b border-temple-200 flex justify-between items-center">
                        <span className="text-sm font-black text-red-600 flex items-center gap-2"><XCircle size={16}/> Votes Against</span>
                        <span className="text-xs font-black bg-temple-100 px-3 py-1 rounded-lg border border-temple-200 text-temple-600">{auditPoll.votesAgainst}</span>
                      </div>
                      <div className="p-3 space-y-1">
                         {againstVoters.length > 0 ? againstVoters.map(([uid]) => (
                           <p key={uid} className="text-xs font-bold text-temple-600 px-2 py-1.5">{nameFor(uid)}</p>
                         )) : <p className="text-xs text-temple-500 px-2 py-1.5">None recorded.</p>}
                      </div>
                   </div>
                 </>
               )}
            </div>
          </div>
        </div>
        );
      })()}

      <UpsellModal 
        isOpen={showUpsell}
        onClose={closeUpsell}
        onUpgrade={() => { openPlanUpgrade(); }}
        module={upsellModule}
      />
    </div>
  );
};
