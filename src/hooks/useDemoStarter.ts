import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { WorkspaceConfig, WorkspaceType } from '../types';
import type { DemoView } from '../components/public/DemoSelectionModal';
import { DEMO_ROLE_FOR_VIEW } from '../lib/demoSession';

/**
 * useDemoStarter — self-sufficient demo workspace bootstrap.
 *
 * Creates a real, org-typed demo workspace (DEMO_<TYPE>_<ts>), seeds it with
 * sample records, logs in as Trustee (or Devotee for devotee preview), and
 * routes into the app shell. Used by the public landing + contact pages,
 * which are rendered by the router WITHOUT the MainAppView demo props — so
 * they cannot rely on a parent-provided onDemoStart.
 */
export const useDemoStarter = () => {
  const navigate = useNavigate();
  const { addWorkspace, switchWorkspace, loginAsRole, isAuthenticated, firebaseUser, exitDemo } = useAuthWorkspace();
  const { seedDemoData } = useData();
  const { showToast } = useToast();

  return useCallback(
    (type: WorkspaceType = 'Mandir', view: DemoView = 'trustee') => {
      // FIX (2026-10-17): Demo is for anonymous exploration only. If a
      // signed-in user somehow triggers a demo start (stale landing tab,
      // deep link), clear any existing demo state first and refuse to
      // enter demo mode — they should use the real org flow.
      //
      // F3 (Test #3 finding #6): the refusal used to read the bare
      // isAuthenticated flag — but a demo session itself IS
      // "authenticated" (loginAsRole signs in anonymously), so a visitor
      // already exploring one demo who tapped a demo door again was told
      // "Demo unavailable — You are signed in…" while the app carried on
      // around them: the message lied about the session AND about what
      // happened. The refusal is honest only for a REAL (non-anonymous)
      // account. An anonymous session is a demo session: exit the old
      // sandbox cleanly first, then enter the new one — the closures
      // below still see the OLD demo workspace id this tick, so
      // switchWorkspace's demo quarantine and loginAsRole's demo guard
      // both pass exactly as they do on a first entry.
      const isAnonymousSession = !!firebaseUser?.isAnonymous;
      if (isAuthenticated && !isAnonymousSession) {
        exitDemo();
        showToast(
          'You are signed in — the demo is for exploring before you join. Use "Organisation view" for your real spaces.',
          'info',
          'Demo unavailable'
        );
        navigate('/app/orgs');
        return;
      }
      if (isAnonymousSession) {
        exitDemo();
      }
      const demoId = `DEMO_${type.toUpperCase()}_${Date.now()}`;
      const demoWorkspace: WorkspaceConfig = {
        id: demoId,
        name: `${type} Demo Sandbox`,
        type,
        // C-6: demo sandboxes are plan 'DEMO' — governed by the separate
        // 5/module demo quota + demo upsell, not by paid-plan limits.
        planId: 'DEMO',
        tagline: 'Interactive Test Environment',
        address: 'Virtual Demo Environment',
        city: 'Kashi',
        state: 'Uttar Pradesh',
        country: 'Bharat (India)',
        currency: 'INR',
        currencySymbol: '₹',
        phone: '+91 99999 00000',
        email: `demo@${type.toLowerCase()}.org`,
        // Batch 8: sampradaya / kuladevata stay UNSET ('') on a demo
        // workspace — the config desk previously displayed the
        // placeholder strings 'Demo Mode' / 'Demo' as if they were
        // the organisation's real tradition and deity. Empty renders
        // the honest unset state everywhere (config form blank,
        // display surfaces use their designed fallbacks).
        sampradaya: '',
        kuladevata: '',
        pinRequired: false,
        // SECURITY: demo workspaces never carry a real admin PIN. This field is inert.
        adminPin: '',
      };

      addWorkspace(demoWorkspace);
      // switchWorkspace is async; the login below does not depend on its result.
      void switchWorkspace(demoId);
      // Explicit view choice (2026-10-15 audit P1-4): the chosen role drives
      // loginAsRole so the app shell renders that role's experience —
      // trustee console, devotee experience, or a staff role's desks.
      // Demo-only: production RBAC is never weakened by this.
      const demoRole = DEMO_ROLE_FOR_VIEW[view] || 'Trustee';
      loginAsRole(demoRole, view === 'devotee' ? 'Demo Devotee' : 'Demo User');
      seedDemoData(demoId, type);
      // FIX (2026-10-18): the "sandbox ready" toast must only ever render
      // inside the actual demo context — never on the public landing page.
      // Stash a handoff flag; DemoBanner (demo-workspace-only) consumes it
      // and announces the welcome after navigation.
      try {
        sessionStorage.setItem('sb_demo_welcome_pending', type);
      } catch {
        /* storage unavailable — the banner welcome is best-effort */
      }
      // '/app' matches no explicit route → MainAppView → AppContent (app shell).
      navigate('/app');
    },
    [navigate, addWorkspace, switchWorkspace, loginAsRole, seedDemoData, showToast, isAuthenticated, firebaseUser, exitDemo]
  );
};
