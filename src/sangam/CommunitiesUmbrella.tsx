import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useSangam, type AuthorInfo } from './sangamStore';
import { Card } from './ui';
import { useLanguage } from '../context/LanguageContext';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useGroup, useGroupList } from '../chat/groups/useGroups';
import { GroupThread } from '../chat/groups/GroupThread';
import { GroupInfoSheet } from '../chat/groups/GroupInfoSheet';

/**
 * sangam/CommunitiesUmbrella.tsx — WAVE 3 (W3.1): the communities home.
 * =====================================================================
 * Before Wave 3 the person's communities lived in three different
 * places: organisations under Personal → My Organisations, satsang
 * circles here in the Social pillar, and chat groups inside Messages.
 * This card groups all three in ONE place at the head of the Circles
 * tab — every row is a door into the surface that already exists
 * (org list, the circle's group-chat bridge, the group thread itself).
 * Nothing is duplicated and nothing is re-ranked: sections appear in
 * a fixed order, rows in each source's own order. Counts are plain
 * membership facts, never popularity signals.
 */

const Row: React.FC<{
  icon: string;
  title: string;
  sub?: string;
  onOpen: () => void;
}> = ({ icon, title, sub, onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    className="w-full flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-3.5 py-3 text-left hover:border-amber-300 transition-colors min-h-[56px]"
  >
    <span className="w-10 h-10 rounded-2xl bg-amber-100 flex items-center justify-center text-xl shrink-0" aria-hidden>
      {icon}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-extrabold text-stone-800 text-sm truncate">{title}</span>
      {sub && <span className="block text-[11px] text-stone-500 truncate">{sub}</span>}
    </span>
    <span className="text-stone-300 font-black shrink-0" aria-hidden>›</span>
  </button>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[11px] font-black uppercase tracking-widest text-amber-800 mt-3 first:mt-0 mb-1.5">
    {children}
  </div>
);

export const CommunitiesUmbrella: React.FC<{
  author: AuthorInfo;
  /** Opens the circle's existing group-chat bridge in CirclesTab. */
  onOpenCircleChat: (circle: { id: string; name: string }) => void;
}> = ({ author, onOpenCircleChat }) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { workspaces } = useAuthWorkspace();
  const { circles } = useSangam();
  const { groups } = useGroupList(author.uid);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const { group: openGroup } = useGroup(openGroupId);
  const [infoOpen, setInfoOpen] = useState(false);

  const joinedCircles = circles.filter((c) => (c.members || []).includes(author.uid));
  const total = workspaces.length + groups.length + joinedCircles.length;

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-extrabold text-stone-800">🪔 {t('surfaces.wave3.communitiesTitle')}</h3>
        {total > 0 && (
          <span className="text-[11px] font-bold text-stone-400">
            {total} {t('surfaces.wave3.communitiesCount')}
          </span>
        )}
      </div>
      <p className="text-xs text-stone-500 mt-0.5">{t('surfaces.wave3.communitiesSub')}</p>

      {total === 0 ? (
        <p className="text-sm text-stone-500 mt-3 leading-relaxed">
          {t('surfaces.wave3.communitiesEmpty')}
        </p>
      ) : (
        <div className="mt-2">
          {workspaces.length > 0 && (
            <>
              <SectionTitle>🏛️ {t('surfaces.wave3.myOrgs')}</SectionTitle>
              <div className="space-y-2">
                {workspaces.map((ws) => (
                  <Row
                    key={ws.id}
                    icon="🏛️"
                    title={ws.name}
                    sub={[ws.type, ws.city].filter(Boolean).join(' · ') || undefined}
                    onOpen={() => navigate('/app/orgs')}
                  />
                ))}
              </div>
            </>
          )}

          {groups.length > 0 && (
            <>
              <SectionTitle>💬 {t('surfaces.wave3.myGroups')}</SectionTitle>
              <div className="space-y-2">
                {groups.map((g) => (
                  <Row
                    key={g.id}
                    icon="💬"
                    title={g.name}
                    sub={g.description}
                    onOpen={() => setOpenGroupId(g.id)}
                  />
                ))}
              </div>
            </>
          )}

          {joinedCircles.length > 0 && (
            <>
              <SectionTitle>⭕ {t('surfaces.wave3.myCircles')}</SectionTitle>
              <div className="space-y-2">
                {joinedCircles.map((c) => (
                  <Row
                    key={c.id}
                    icon="⭕"
                    title={c.name}
                    sub={c.description}
                    onOpen={() => onOpenCircleChat({ id: c.id, name: c.name })}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* A group opened from the umbrella renders the real GroupThread
          in a body portal (portal law), exactly as Messages does. */}
      {openGroupId &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#faf7f2] flex flex-col"
            role="dialog"
            aria-label={openGroup?.name ?? 'Group'}
            style={{ colorScheme: 'light' }}
          >
            <GroupThread
              uid={author.uid}
              groupId={openGroupId}
              group={openGroup}
              onBack={() => setOpenGroupId(null)}
              onInfo={() => setInfoOpen(true)}
            />
            {infoOpen && openGroup && (
              <GroupInfoSheet
                uid={author.uid}
                group={openGroup}
                onClose={() => setInfoOpen(false)}
                onLeftOrDeleted={() => {
                  setInfoOpen(false);
                  setOpenGroupId(null);
                }}
              />
            )}
          </div>,
          document.body,
        )}
    </Card>
  );
};
