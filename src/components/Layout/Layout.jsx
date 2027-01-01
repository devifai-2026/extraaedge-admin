import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMediaQuery } from '@mui/material';
import Header from './Header';
import UnendedClassPrompt from '../../pages/Trainer/UnendedClassPrompt';
import OverdueModulePrompt from '../../pages/Trainer/OverdueModulePrompt';
import BatchDatesPrompt from '../../pages/Trainer/BatchDatesPrompt';
import { LmsStyles } from '../../lib/lmsUi';
import { CourseScopeProvider } from '../../pages/Trainer/CourseScope';
import GlobalWatermark from '../DataProtection/GlobalWatermark';
import Sidebar from './Sidebar';
import BranchSetupDialog from '../BranchSetupDialog/BranchSetupDialog';
import PhoneCaptureDialog from '../PhoneCaptureDialog/PhoneCaptureDialog';
import ClockInGate from './ClockInGate';
import LocationGate from './LocationGate';
import FeedbackPopup from '../FeedbackPopup/FeedbackPopup';
import GlobalErrorToast from './GlobalErrorToast';
import ChatRoot from '../Chat/ChatRoot';
import AskRoot from '../Ask/AskRoot';
import ViewAsBanner from '../ViewAsBanner/ViewAsBanner';
import { auth } from '../../lib/api';
import { authApi } from '../../lib/endpoints';
import { ROLES } from '../../lib/rbac';
import { useTrainerCrm } from '../../lib/useTrainerCrm';
import './Layout.css';

// Routes where the sidebar is force-collapsed regardless of user preference.
const COLLAPSED_ROUTES = ['/followupmanager'];
const STORAGE_KEY = 'ee_sidebar_collapsed';

function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const forcedCollapse = COLLAPSED_ROUTES.includes(location.pathname);
  const [userCollapsed, setUserCollapsed] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, userCollapsed ? '1' : '0'); } catch { /* ignore */ }
  }, [userCollapsed]);

  // On mount, refresh /auth/me for EVERY role. This (a) caches the full user
  // incl. branch_name so the navbar can show it (login doesn't carry it), and
  // (b) when the tenant has no branches yet, surfaces the branch-setup gate.
  // super_admin gets the actionable "create your first branch" form; every
  // other role gets a BLOCKING modal that just says "ask your admin to set up
  // a branch" — they can't proceed until the admin does it.
  const isAdmin = auth.getUser()?.role === ROLES.SUPER_ADMIN;
  const [needsBranchSetup, setNeedsBranchSetup] = useState(false);
  // Mandatory phone capture: any tenant user without a phone must set one so
  // their mobile-app call recordings attribute to them. Optimistic from cache,
  // then confirmed by the /auth/me fetch below.
  const [needsPhone, setNeedsPhone] = useState(() => !auth.getUser()?.phone);
  // Resolved once LocationGate either isn't active for this tenant or has
  // successfully captured a GPS fix — gates ClockInGate so the two blocking
  // screens never show stacked at once.
  const [locationResolved, setLocationResolved] = useState(true);
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const reveal = (needs) => {
      if (cancelled || !needs) return;
      // Small delay so the dashboard renders first, then the gate appears.
      timer = setTimeout(() => { if (!cancelled) setNeedsBranchSetup(true); }, 2500);
    };
    // Optimistic from cache, then confirm with the server.
    if (auth.getTenantSetup()?.needs_branch_setup) reveal(true);
    authApi.me()
      .then((res) => {
        if (cancelled) return;
        // api client returns the full envelope { data, meta }.
        const me = res?.data ?? res;
        // Cache the fresh user (carries branch_name, branch_id) + allowed_tabs
        // so the navbar / role checks reflect the latest server state.
        // During a view-as session the token still identifies the BRANCH
        // MANAGER (only a viewAsUserId claim is added), so /auth/me returns
        // their own user and their own allowed_tabs — caching it is correct
        // and the banner keeps saying whose screens are on display. The guard
        // is on the phone/branch-setup gates further down instead: nagging
        // someone to set a phone number mid-look is noise, and they cannot
        // act on it without leaving the session.
        if (me?.user) auth.setSession({ user: me.user });
        if (me?.tenant) auth.setSession({ tenant: me.tenant });
        if (me?.allowed_tabs) auth.setSession({ allowed_tabs: me.allowed_tabs });
        if (me?.tenant_setup) auth.setTenantSetup(me.tenant_setup);
        if (me?.tenant_setup?.needs_branch_setup) { if (!timer) reveal(true); }
        else setNeedsBranchSetup(false);
        // Confirm the phone gate against the freshest user record.
        if (me?.user) setNeedsPhone(!auth.isViewingAs() && !me.user.phone);
        // Let the navbar re-read the cached user without a reload.
        try { window.dispatchEvent(new CustomEvent('ee:user-updated')); } catch { /* no-op */ }
      })
      .catch(() => { /* leave whatever the cache said */ });
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, []);

  // On a phone the open menu covers the page, so it starts closed and closes
  // again after a choice. The saved preference is for wide screens only.
  const phone = useMediaQuery('(max-width: 768px)');
  const [menuAt, setMenuAt] = useState(null); // the page the phone menu was opened on
  const phoneOpen = phone && menuAt === location.key;
  const collapsed = phone ? !phoneOpen : forcedCollapse || userCollapsed;
  const trainerCrm = useTrainerCrm().enabled;
  const trainerFull = location.pathname === '/demo-classes' || (trainerCrm && location.pathname.startsWith('/trainer/'));

  return (
    // --lms-accent + LmsStyles were set ONLY in StudentLayout, so every
    // lmsUi-based page rendered inside the ADMIN layout (the whole trainer
    // portal, Hiring, HR, Payroll) fell back to a hardcoded red and its
    // Skeletons never shimmered — the keyframes were never injected.
    //
    // Sourced from the same CSS var the rest of the admin theme uses, so the
    // tenant's theme picker now drives lmsUi too instead of only MUI.
    <div className="layout-wrapper" style={{ '--lms-accent': 'var(--primary, #2F5D9B)' }}>
      <LmsStyles />
      {/* Identity watermark over every authenticated staff page AND every
          modal. Self-gating: renders nothing for super_admin, the trainer
          tiers, or the student portal. */}
      <GlobalWatermark />
      {/* Nags the trainer about classes they started and never ended. Gated to
          the teaching roles: the endpoint 403s for everyone else, and polling
          it from a sales user's session would be noise. */}
      {['trainer', 'head_trainer'].includes(auth.getUser()?.role) && <UnendedClassPrompt />}
      {/* Modules past their end date: complete, or extend with a reason. */}
      {['trainer', 'head_trainer'].includes(auth.getUser()?.role) && <OverdueModulePrompt />}
      {/* Backfill prompt for batches created before dates were used. Only the
          people who own the course calendar are asked. */}
      {['head_trainer', 'super_admin', 'branch_manager'].includes(auth.getUser()?.role) && <BatchDatesPrompt />}
      {/* Sticky bar while a branch manager is looking at a staff member's
          screens. Renders nothing otherwise. Above <Header /> so it is the
          first thing on the page and cannot be scrolled past. */}
      <ViewAsBanner />
      <Header />
      <div className="layout-container">
        <Sidebar
          collapsed={collapsed}
          canToggle={phone || !forcedCollapse}
          onToggle={() => (phone ? setMenuAt(phoneOpen ? null : location.key) : setUserCollapsed((v) => !v))}
        />
        <main onClickCapture={phoneOpen ? (e) => { e.preventDefault(); e.stopPropagation(); setMenuAt(null); } : undefined} className={`layout-content ${collapsed ? 'sidebar-collapsed' : ''} ${trainerFull ? 'trainer-full' : ''}`}>
          {/* One course selection shared by every trainer page. Mounted here
              rather than around the trainer routes because those are
              interleaved with other modules in App.jsx; the provider is inert
              for pages that never call useCourseScope. */}
          <CourseScopeProvider>{children}</CourseScopeProvider>
        </main>
      </div>
      <BranchSetupDialog
        open={needsBranchSetup}
        isAdmin={isAdmin}
        onDone={() => setNeedsBranchSetup(false)}
        onManage={() => { setNeedsBranchSetup(false); navigate('/advancedsettings/branches'); }}
      />
      {/* Phone gate only surfaces once branch setup (if any) is resolved. */}
      <PhoneCaptureDialog
        open={needsPhone && !needsBranchSetup}
        onDone={() => setNeedsPhone(false)}
      />
      {/* Location gate surfaces once branch/phone setup are resolved, before
          the clock-in gate — the two never show stacked (see locationResolved). */}
      <LocationGate
        enabled={!needsBranchSetup && !needsPhone}
        onResolvedChange={setLocationResolved}
      />
      {/* Clock-in gate only surfaces once branch/phone/location are resolved —
          same stacking rule as the phone gate above. */}
      <ClockInGate enabled={!needsBranchSetup && !needsPhone && locationResolved} />
      {/* Recurring feedback popup — only once the blocking gates are cleared,
          so it never stacks on top of branch/phone/location/clock-in setup. */}
      {!needsBranchSetup && !needsPhone && locationResolved ? <FeedbackPopup /> : null}
      {/* App-wide "you're not allowed to do that" toast. Unconditional and
          last: a 403 can fire during setup gates too, and it never blocks. */}
      <GlobalErrorToast />
      {/* Staff chat: floating launcher + sidebar-tab-opened drawer/full-window,
          with the server-authoritative unread badge. Self-gates to staff
          principals (renders nothing for students). */}
      <ChatRoot />
      {/* Ask CloseFlow, the assistant. Renders nothing unless it is on for this person. */}
      <AskRoot />
    </div>
  );
}

export default Layout;
