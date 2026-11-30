import React, { useEffect, useState } from 'react';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useSolo } from './SoloContext';
import { useToast } from '../context/ToastContext';
import { BecomePurohitModal } from '../components/purohit/BecomePurohitModal';
import { BecomeJyotishModal } from '../jyotish/BecomeJyotishModal';
import { useMyPurohitIdentity } from '../components/purohit/useMyPurohitIdentity';
import { useMyJyotishIdentity } from '../jyotish/useMyJyotishIdentity';
import { Card, T, Btn } from './ui';

/* JoinUpgrade — progressive joining from the solo account.
 * =====================================================================
 * Three one-tap upgrades, no new account, no data loss. Personal data
 * (sadhana, saved, giving) lives in the solo store and survives every
 * upgrade by construction — these flows never touch it.
 *
 *  - Join an Organisation → the public org directory (/orgs); the existing
 *    join-request flow (MembershipContext.requestToJoin) handles approval.
 *  - Become a Purohit → the existing BecomePurohitModal (devotee_upgrade
 *    path); mints PUR-XXXXXX and attaches it to the Sanatani ID.
 *  - Become a Jyotishi → BecomeJyotishModal (devotee_upgrade path);
 *    mints JYO-XXXXXX and attaches it to the Sanatani ID.
 */

export const JoinUpgrade: React.FC = () => {
  const { profile, attachRole } = useSolo();
  const { exitSoloSession } = useAuthWorkspace();
  const { showToast } = useToast();
  const { identity: purohitIdentity, refresh: refreshPurohit } = useMyPurohitIdentity();
  const { identity: jyotishIdentity, refresh: refreshJyotish } = useMyJyotishIdentity();
  const [purohitOpen, setPurohitOpen] = useState(false);
  const [jyotishOpen, setJyotishOpen] = useState(false);

  const hasPurohit = !!profile?.roles?.purohitId || !!purohitIdentity;
  const hasJyotish = !!profile?.roles?.jyotishId;

  // When the modal mints a PUR-XXXXXX, attach it to the Sanatani ID spine.
  useEffect(() => {
    if (purohitIdentity && profile && !profile.roles?.purohitId) {
      attachRole('purohit', purohitIdentity.id);
    }
  }, [purohitIdentity, profile, attachRole]);

  const closePurohitModal = async () => {
    setPurohitOpen(false);
    // Pick up a freshly minted identity and attach it to the Sanatani ID
    // spine. Runs even when the modal itself switched sessions, because the
    // attach is just an async call (no component state needed).
    try {
      const ident = await refreshPurohit();
      if (ident && !profile?.roles?.purohitId) {
        await attachRole('purohit', ident.id);
        showToast(`Purohit identity ${ident.id} attached to your Sanatani ID`, 'success');
      }
    } catch {
      /* attachment is best-effort; the PUR identity itself is already minted */
    }
  };

  const goJoinOrg = () => {
    // Leave the solo session; the public org directory + join-request flow
    // take over (trustee approval, workspace appears — existing machinery).
    exitSoloSession();
    window.location.href = '/orgs';
  };

  return (
    <Card>
      <h3 className="font-extrabold text-stone-900 mb-1">
        <T k="solo.labels.growYourJourney" />
      </h3>
      <p className="text-xs text-stone-500 mb-4">
        <T k="solo.labels.oneAccountManyRolesEverything" />
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-stone-200 p-4 flex flex-col">
          <div className="text-2xl mb-2">🏛️</div>
          <div className="font-bold text-sm text-stone-900">
            <T k="solo.labels.joinAnOrganisation" />
          </div>
          <p className="text-xs text-stone-500 mt-1 mb-3 flex-1">
            <T k="solo.labels.becomeAMemberDevoteeOf" />
          </p>
          <Btn variant="ghost" onClick={goJoinOrg}>
            <T k="solo.labels.browseOrganisations" />
          </Btn>
        </div>
        <div className="rounded-2xl border border-stone-200 p-4 flex flex-col">
          <div className="text-2xl mb-2">🕉️</div>
          <div className="font-bold text-sm text-stone-900">
            <T k="solo.labels.becomeAPurohit" />
          </div>
          <p className="text-xs text-stone-500 mt-1 mb-3 flex-1">
            {hasPurohit ? (
              <T
                en={`Attached: ${profile?.roles?.purohitId || purohitIdentity?.id}. Switch from the ⇄ menu anytime.`}
                bn={`${profile?.roles?.purohitId || purohitIdentity?.id} সংযুক্ত। ⇄ মেনু থেকে যেকোনো সময় বদলান।`}
                hi={`${profile?.roles?.purohitId || purohitIdentity?.id} जुड़ा है। ⇄ मेनू से कभी भी बदलें।`}
              />
            ) : (
              <T k="solo.labels.getYourUniversalPurohitId" />
            )}
          </p>
          {!hasPurohit && (
            <Btn variant="ghost" onClick={() => setPurohitOpen(true)}>
              <T k="solo.labels.startApplication" />
            </Btn>
          )}
        </div>
        <div className="rounded-2xl border border-dashed border-stone-300 p-4 flex flex-col bg-stone-50/50">
          <div className="text-2xl mb-2">🔮</div>
          <div className="font-bold text-sm text-stone-900">
            <T k="solo.labels.becomeAJyotishi" />
          </div>
          <p className="text-xs text-stone-500 mt-1 mb-3 flex-1">
            {hasJyotish ? (
              <T en={`Attached: ${profile?.roles?.jyotishId}.`} bn={`${profile?.roles?.jyotishId} সংযুক্ত।`} hi={`${profile?.roles?.jyotishId} जुड़ा है।`} />
            ) : (
              <T k="solo.labels.getYourUniversalJyotishId" />
            )}
          </p>
          {!hasJyotish && (
            <Btn variant="ghost" onClick={() => setJyotishOpen(true)}>
              <T k="solo.labels.startApplication" />
            </Btn>
          )}
        </div>
      </div>
      {purohitOpen && (
        <BecomePurohitModal
          isOpen={purohitOpen}
          onClose={closePurohitModal}
        />
      )}
      {jyotishOpen && (
        <BecomeJyotishModal
          isOpen={jyotishOpen}
          onClose={async () => {
            setJyotishOpen(false);
            try {
              const ident = await refreshJyotish();
              if (ident && !profile?.roles?.jyotishId) {
                await attachRole('jyotish', ident.id);
                showToast(`Jyotish identity ${ident.id} attached to your Sanatani ID`, 'success');
              }
            } catch {
              /* attachment is best-effort; the JYO identity itself is already minted */
            }
          }}
        />
      )}
    </Card>
  );
};
