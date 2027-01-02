import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import DashboardIcon from '@mui/icons-material/Dashboard';
import SummarizeIcon from '@mui/icons-material/SummarizeOutlined';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import GroupsIcon from '@mui/icons-material/GroupsOutlined';
import CalendarViewWeekIcon from '@mui/icons-material/CalendarViewWeekOutlined';
import WorkOutlineIcon from '@mui/icons-material/WorkOutlineOutlined';
import EventAvailableIcon from '@mui/icons-material/EventAvailableOutlined';
import TuneIcon from '@mui/icons-material/TuneOutlined';
import MergeTypeIcon from '@mui/icons-material/MergeTypeOutlined';
import FolderIcon from '@mui/icons-material/Folder';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SettingsIcon from '@mui/icons-material/Settings';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { colors } from '../../theme/colors';
import RaiseTicketModal from './RaiseTicketModal';
import './Sidebar.css';
import CampaignIcon from '@mui/icons-material/Campaign';
import Person4Icon from '@mui/icons-material/Person4';
import AdjustIcon from '@mui/icons-material/Adjust';
import AutoModeIcon from '@mui/icons-material/AutoMode';
import SettingsSuggestIcon from '@mui/icons-material/SettingsSuggest';
import { BotIcon } from '../Ask/Bot';
import { openPanel, useAsk } from '../Ask/store';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SchoolIcon from '@mui/icons-material/School';
import ChecklistIcon from '@mui/icons-material/Checklist';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import PauseCircleIcon from '@mui/icons-material/PauseCircle';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import AssessmentIcon from '@mui/icons-material/Assessment';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import HourglassBottomIcon from '@mui/icons-material/HourglassBottom';
import HistoryEduIcon from '@mui/icons-material/HistoryEduOutlined';
import EventBusyIcon from '@mui/icons-material/EventBusyOutlined';
import PaymentsIcon from '@mui/icons-material/Payments';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import RateReviewIcon from '@mui/icons-material/RateReview';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonthOutlined';
import CoPresentIcon from '@mui/icons-material/CoPresent';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import { useTrainerCrm } from '../../lib/useTrainerCrm';
import { hasTab, currentRole, ROLES, LEAD_OWNER_ROLES, canApproveDiscountChange } from '../../lib/rbac';
import { admissionsApi, leadDiscountsApi, whatsappApi } from '../../lib/endpoints';
import { onNotification, onSocketEvent } from '../../lib/socket';

// ---------------------------------------------------------------------------
// Sidebar navigation model
// ---------------------------------------------------------------------------
// The sidebar is built from three kinds of entry, all driven off this one
// array so adding a future role (Trainer / Student / HR) is a matter of
// dropping a new `section` block in — no render changes required:
//
//   • pinned item   — a flat, always-visible top-level link (no `section`,
//                     no `children`). Used for the two most-used surfaces.
//   • section        — a collapsible, role-named group (`section: true`) with
//                     `children`. Behaves as an accordion (one open at a time).
//   • child          — a link inside a section's `children`.
//
// Every link still declares the `tab` key it maps to (matches
// DEFAULT_TAB_KEYS on the backend) and is filtered against the user's
// allowed_tabs from /auth/login. A section with zero visible children is
// hidden entirely, so role-gating happens automatically.
// ---------------------------------------------------------------------------

// Pinned, ungrouped links shown above all sections. These are the two
// highest-traffic surfaces, kept one click away regardless of which
// section is open.
const pinnedItems = [
  { id: 1, label: 'Analytics Dashboard', icon: DashboardIcon, path: '/dashboard', tab: 'dashboard' },
  { id: 2, label: 'Lead Manager', icon: PeopleAltIcon, path: '/leadlist', tab: 'leads' },
  // The assistant. Hidden until it is switched on for the institute.
  { id: 52, label: 'Ask CloseFlow', icon: BotIcon, action: 'ask' },
  // Staff chat. No `tab` — every staff member can chat, so it's unconditional.
  // `action: 'chat'` opens the global chat overlay (full-window on web) rather
  // than navigating; the badge mirrors the SAME server-authoritative unread the
  // floating launcher shows (fed via the 'ee:chat-unread' window event below).
  { id: 50, label: 'Chat', icon: ChatBubbleOutlineIcon, action: 'chat', badgeKey: 'chat' },
  // Tenant-wide read-only lookup. `tab: 'lead_pool'` is granted to every
  // sales-team role by default, so counsellors get it too.
  { id: 23, label: 'Lead Pool', icon: TravelExploreIcon, path: '/lead-pool', tab: 'lead_pool' },
  // Pinned because two teams use it: sales books demos, trainers teach them.
  { id: 51, label: 'Demo Classes', icon: CoPresentIcon, path: '/demo-classes', tab: ['leads', 'trainer.classes', 'courses.manage'] },
  // Counsellor-facing admissions: their own converted students. Gated on
  // 'admissions.my_students' (seeded to counsellor), so only they see it.
  { id: 24, label: 'My Students', icon: SchoolIcon, path: '/my-students', tab: 'admissions.my_students', roles: LEAD_OWNER_ROLES },
  // In-depth payments ledger. `tab: 'payments'` resolves true only for
  // super_admin (allowed_tabs:['*']); all other roles never see this row.
  { id: 19, label: 'Payments Ledger', icon: AccountBalanceWalletIcon, path: '/payments', tab: 'payments' },
  // Self-service leave + payslip. Pinned rather than buried under HR because
  // every staff role has it — a telecaller applies for leave as often as a
  // manager does.
  //
  // Hidden from super_admin: they are the institute OWNER, not an employee.
  // They do not request leave from anyone and do not draw a payslip, so both
  // rows are dead weight on their sidebar. hideForRoles (not the tab check)
  // because super_admin holds the '*' wildcard, which hasTab() can never
  // filter.
  { id: 27, label: 'My Leave', icon: EventBusyIcon, path: '/hr/my-leave', tab: 'hr.my_leave', hideForRoles: [ROLES.SUPER_ADMIN] },
  { id: 28, label: 'My Payslips', icon: ReceiptLongIcon, path: '/payroll/my-payslips', tab: 'payroll.my_payslips', hideForRoles: [ROLES.SUPER_ADMIN] },
  // Sits here, NOT inside the Hiring group: that group is HR-only, while
  // anyone in the tenant can be invited onto an interview panel. The page
  // itself only ever shows interviews the viewer is on.
  { id: 29, label: 'My Interviews', icon: EventAvailableIcon, path: '/hiring/my-interviews', tab: 'hiring.my_interviews' },
];

// Collapsible, role-named sections. Order here is the display order. New
// roles slot in as additional blocks: e.g. a `Trainer` / `Student` / `HR`
// section with its own children + tab keys.
const menuSections = [
  {
    id: 'sales',
    label: 'Sales',
    icon: PeopleAltIcon,
    section: true,
    children: [
      { id: 3, label: 'Raw Data Manager', icon: FolderIcon, path: '/rawdata', tab: 'raw_data' },
      { id: 4, label: 'WhatsApp Chat', icon: WhatsAppIcon, path: '/whatsapplist', tab: 'whatsapp', badgeKey: 'whatsapp' },
      { id: 5, label: 'Follow-ups Manager', icon: CalendarTodayIcon, path: '/followupmanager', tab: 'followups' },
      // Broken follow-up promises. Sits beside the Follow-ups Manager because
      // it is the same commitment seen from the other end. Front-line roles see
      // their own; manager tiers see their team's (scoped server-side).
      { id: 29, label: 'Missed Leads', icon: EventBusyIcon, path: '/missed-leads', tab: 'missed_leads' },
      { id: 6, label: 'Upload Failed Leads', icon: UploadFileIcon, path: '/failedleads', tab: 'failed_leads' },
      { id: 7, label: 'Bulk Action Stage', icon: SettingsIcon, path: '/bulkuploadlist', tab: 'bulk_upload' },
      // super_admin only (own tab key): the saved report of every team's day.
      { id: 'daily-report', label: 'Daily Report', icon: SummarizeIcon, path: '/reports/daily-report', tab: 'daily_report' },
      { id: 20, label: 'Lead Report', icon: AssessmentIcon, path: '/reports/lead-transfers', tab: 'lead_transfer_report' },
      // Audit of manual lead moves — super_admin only (own tab key), so the
      // people being audited can't see it. Sits next to Lead Report because
      // both read the lead_assignments ledger.
      { id: 25, label: 'Reassign Logs', icon: SwapHorizIcon, path: '/reports/reassign-logs', tab: 'reassign_logs' },
      // The 6-day/7-day stale-lead auto-handover, made visible. Managers see
      // it too (they're the ones notified on day 6), each within their scope.
      { id: 26, label: 'Stale Leads', icon: HourglassBottomIcon, path: '/reports/stale-leads', tab: 'stale_handovers' },
      { id: 21, label: 'Discount Approvals', icon: ChecklistIcon, path: '/discount-approvals', tab: 'lead_transfer_report', badgeKey: 'discount_approvals' },
      { id: 32, label: 'Duplicate Leads', icon: MergeTypeIcon, path: '/duplicates', tab: 'duplicates' },
      { id: 22, label: 'Call Recordings', icon: GraphicEqIcon, path: '/unmatched-recordings', tab: 'unmatched_recordings' },
      // QA: the review queue is the reviewer's surface, the feedback report is
      // the manager read-back. Each is gated by its own tab key.
      { id: 23, label: 'Call Reviews', icon: RateReviewIcon, path: '/qa/reviews', tab: 'qa.reviews' },
      { id: 24, label: 'QA Feedback', icon: FactCheckIcon, path: '/qa/feedback', tab: 'qa.feedback' },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    icon: CampaignIcon,
    section: true,
    children: [
      { id: 8, label: 'Bulk Marketing Campaign', icon: CampaignIcon, path: '/bulkmarketingcampaign', tab: 'bulk_marketing' },
      { id: 9, label: 'Drip Marketing Campaign', icon: Person4Icon, path: '/dripmarketingcampaign', tab: 'drip_marketing' },
      { id: 10, label: 'Remarketing', icon: AdjustIcon, path: '/remarketing', tab: 'remarketing' },
      { id: 11, label: 'Workflow Automation', icon: AutoModeIcon, path: '/automations', tab: 'automation' },
    ],
  },
  {
    // ---------- Admissions & Accounts ----------
    // Tenant-wide post-conversion surfaces. `Admission Pipeline` is the
    // super_admin view; the rest are the account_manager Accounts module.
    // They share a section so post-conversion work lives in one place.
    // `badgeKey: 'pending_admissions'` flags the item whose badge we pull
    // live from the API + socket (see Sidebar() below); when the section
    // is collapsed that badge bubbles up to the section header row.
    id: 'admissions',
    label: 'Admissions',
    icon: SchoolIcon,
    section: true,
    children: [
      { id: 18, label: 'Admission Pipeline',      icon: SchoolIcon,          path: '/admission-pipeline',                  tab: 'admissions.pipeline' },
      { id: 100, label: 'Accounts Dashboard',     icon: DashboardIcon,       path: '/accounts/dashboard',                  tab: 'accounts.dashboard' },
      { id: 109, label: 'Pending Admissions',     icon: PendingActionsIcon,  path: '/accounts/pending-admissions',         tab: 'accounts.pending_admissions', badgeKey: 'pending_admissions' },
      { id: 101, label: 'This Month Admissions',  icon: SchoolIcon,          path: '/accounts/this-month-admissions',      tab: 'accounts.this_month_admissions' },
      { id: 102, label: 'Total Admissions',       icon: SchoolIcon,          path: '/accounts/total-admissions',           tab: 'accounts.total_admissions' },
      { id: 103, label: 'Approvals',              icon: ChecklistIcon,       path: '/accounts/approvals',                  tab: 'accounts.approvals' },
      { id: 104, label: 'Attendings',             icon: HowToRegIcon,        path: '/accounts/attendings',                 tab: 'accounts.attendings' },
      { id: 105, label: 'Break',                  icon: PauseCircleIcon,     path: '/accounts/break',                      tab: 'accounts.break' },
      { id: 111, label: 'Drop Candidates',        icon: PersonOffIcon,       path: '/accounts/drop-candidates',            tab: 'accounts.drop_candidates' },
      { id: 106, label: 'Report',                 icon: AssessmentIcon,      path: '/accounts/report',                     tab: 'accounts.report' },
      { id: 107, label: 'Pay Schedule',           icon: PaymentsIcon,        path: '/accounts/pay-schedule',               tab: 'accounts.pay_schedule' },
      { id: 108, label: 'Collection Receipt-wise',icon: ReceiptLongIcon,     path: '/accounts/collection-receipt-wise',    tab: 'accounts.collection_receipt_wise' },
      { id: 110, label: 'Payment Details',        icon: PaymentsIcon,        path: '/accounts/payment-details',            tab: 'accounts.payment_details' },
      // Migration tool: bulk-import a previous CRM's admission + payment
      // history. Last in the section because it's a one-off setup task, not
      // part of the day-to-day accounts workflow above.
      { id: 112, label: 'Import Past Admissions', icon: UploadFileIcon,      path: '/accounts/import-admissions',          tab: 'accounts.bulk_import' },
    ],
  },
  {
    id: 'configuration',
    label: 'Configuration',
    icon: SettingsSuggestIcon,
    section: true,
    // NOTE: this section used to carry hideForRoles: [BRANCH_MANAGER], on the
    // reasoning that the role was read-only so every screen here was noise it
    // could not act on. That is no longer true — a branch manager now creates
    // and edits USERS and lead STAGES, both of which live under Advanced
    // Settings. The blanket hide made the server-side grant unreachable: the
    // tab was held, the route guard passed, and there was simply no link.
    //
    // Per-item `tab` gating is left to do the work instead, which is what the
    // rest of the sidebar relies on. The role holds advanced.users_roles,
    // advanced.dropdowns, advanced.communications, connected_accounts,
    // third_party_integration and the settings.*_templates keys, so it sees
    // the items behind those and nothing else. Screens it still cannot change
    // are gated server-side by branchManagerReadOnly regardless.
    children: [
      { id: 13, label: 'Basic Settings', icon: SettingsIcon, path: '/settings', tab: 'settings.email_templates' },
      { id: 14, label: 'Advanced Settings', icon: SettingsSuggestIcon, path: '/advancedsettings', tab: 'advanced.users_roles' },
      // Chat oversight — read-only, audited. super_admin only (gated on the
      // super_admin-only 'payments' tab + roles allowlist; the server also
      // enforces super_admin on every /chat/peek endpoint).
      { id: 16, label: 'Chat Oversight', icon: ChatBubbleOutlineIcon, path: '/chat-oversight', tab: 'payments', roles: [ROLES.SUPER_ADMIN] },
    ],
  },
  // ---- LMS / Trainer module. Each child is gated by its trainer.* tab, which
  //      is granted only to the trainer + head_trainer role bundles, so this
  //      whole section is invisible to other roles. (Students use a separate
  //      /student/* layout, not this sidebar.) ----
  {
    id: 'training',
    label: 'Training',
    icon: SchoolIcon,
    section: true,
    children: [
      // The Trainer CRM's seven pages, shown when its switch is on.
      { id: 230, label: 'Home',        icon: CalendarTodayIcon,    path: '/trainer/home',        tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 231, label: 'Calendar',    icon: CalendarViewWeekIcon, path: '/trainer/calendar',    tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 232, label: 'Batches',     icon: GroupsIcon,           path: '/trainer/batches',     tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 233, label: 'Courses',     icon: SchoolIcon,           path: '/trainer/courses',     tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 234, label: 'Assignments', icon: ChecklistIcon,        path: '/trainer/assignments', tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 235, label: 'Students',    icon: PeopleAltIcon,        path: '/trainer/students',    tab: ['trainer.classes', 'courses.manage'], crm: true },
      { id: 236, label: 'Reports',     icon: AssessmentIcon,       path: '/trainer/reports',     tab: ['trainer.classes', 'courses.manage'], crm: true },
      // With it off, the menu below is used as before.
      // Today first: it is the page a trainer should land on and the only one
      // that answers "what now". Dashboard stays as the analytics view.
      // Ordered by how often a trainer touches it, not by when it was built.
      // TEACH (daily) -> PEOPLE -> CONTENT -> COURSEWORK -> reference.
      // Everything keeps its route and tab, so bookmarks and grants survive.

      // -- Teach: the daily loop --
      { id: 198, label: 'Today',         icon: CalendarTodayIcon,    path: '/trainer/today',          tab: 'trainer.classes' },
      { id: 201, label: 'Classes',       icon: CalendarTodayIcon,    path: '/trainer/classes',        tab: 'trainer.classes' },
      { id: 217, label: 'Roster',        icon: CalendarViewWeekIcon, path: '/trainer/roster',         tab: 'trainer.classes' },
      // Was a second link to the class list; it is the attendance register now.
      { id: 202, label: 'Attendance',    icon: HowToRegIcon,         path: '/trainer/attendance',     tab: 'trainer.attendance' },

      // -- People --
      { id: 212, label: 'Students',      icon: PeopleAltIcon,        path: '/trainer/students',       tab: 'trainer.classes' },
      { id: 216, label: 'Batches',       icon: GroupsIcon,           path: '/trainer/batch-students', tab: 'trainer.classes' },
      { id: 200, label: 'My Courses',    icon: SchoolIcon,           path: '/trainer/courses',        tab: 'trainer.classes' },

      // -- Content a trainer publishes --
      { id: 203, label: 'Recordings',    icon: GraphicEqIcon,        path: '/trainer/recordings',     tab: 'trainer.recordings' },
      { id: 211, label: 'Materials',     icon: FolderIcon,           path: '/trainer/materials',      tab: 'trainer.materials' },
      { id: 204, label: 'Announcements', icon: CampaignIcon,         path: '/trainer/announcements',  tab: 'trainer.announcements' },
      { id: 205, label: 'Student Forum', icon: PeopleAltIcon,        path: '/trainer/forum',          tab: 'trainer.forum' },

      // -- Coursework --
      { id: 206, label: 'Mock Tests',    icon: ChecklistIcon,        path: '/trainer/tests',          tab: 'trainer.tests' },
      { id: 207, label: 'Projects',      icon: AssessmentIcon,       path: '/trainer/projects',       tab: 'trainer.projects' },
      { id: 215, label: 'Homework',      icon: HistoryEduIcon,       path: '/trainer/homework',       tab: 'trainer.projects' },
      { id: 208, label: 'Mock Interviews', icon: HowToRegIcon,       path: '/trainer/interviews',     tab: 'trainer.interviews' },

      // -- Reference: looked at occasionally, not worked in --
      { id: 209, label: 'Leaderboard',   icon: AssessmentIcon,       path: '/trainer/leaderboard',    tab: 'trainer.leaderboard' },
      { id: 213, label: 'Performance',   icon: AssessmentIcon,       path: '/trainer/performance',    tab: 'trainer.performance' },
      { id: 199, label: 'Dashboard',     icon: AssessmentIcon,       path: '/trainer/dashboard',      tab: 'trainer.classes' },
      { id: 214, label: 'Courses & Batches', icon: SchoolIcon,      path: '/trainer/courses',       tab: 'courses.manage', hideWhenTab: 'trainer.classes' },
      // Admin/branch-manager only (gated by the lms.analytics tab). `moved`: a tab of Reports in the Trainer CRM.
      { id: 210, label: 'LMS Analytics', icon: AssessmentIcon,      path: '/lms/analytics',         tab: 'lms.analytics', moved: true },
    ],
  },
  {
    id: 'hr',
    label: 'HR',
    icon: PeopleAltIcon,
    section: true,
    children: [
      { id: 220, label: 'Dashboard',        icon: AssessmentIcon,      path: '/hr/dashboard',        tab: 'hr.dashboard' },
      // Leave management. The calendar is granted to every staff role (knowing
      // who is away is ordinary team information); approvals and administration
      // carry their own tabs so a counsellor never sees an approvals inbox.
      { id: 223, label: 'Leave Calendar',   icon: CalendarMonthIcon,   path: '/hr/leave-calendar',   tab: 'hr.leave_calendar' },
      { id: 224, label: 'Leave Approvals',  icon: FactCheckIcon,       path: '/hr/leave-approvals',  tab: 'hr.leave_approvals' },
      { id: 225, label: 'Leave Settings',   icon: SettingsSuggestIcon, path: '/hr/leave-admin',      tab: 'hr.leave_admin' },
      { id: 221, label: 'Interviews',       icon: ChecklistIcon,       path: '/hr/interviews',       tab: 'hr.interviews' },
      { id: 222, label: 'Certificates',     icon: SchoolIcon,          path: '/hr/certificates',     tab: 'hr.certificates' },
    ],
  },
  {
    // Speedup Hiring — recruiting OUR OWN staff. Separate from Placement
    // (our students into other companies) and from HR → Interviews (student
    // mock-interview scoring), which are different populations entirely.
    id: 'hiring',
    label: 'Hiring',
    icon: WorkOutlineIcon,
    section: true,
    children: [
      { id: 240, label: 'Overview',   icon: WorkOutlineIcon,   path: '/hiring',            tab: 'hiring.dashboard' },
      { id: 241, label: 'Positions',  icon: WorkOutlineIcon,   path: '/hiring/positions',  tab: 'hiring.positions' },
      { id: 242, label: 'Candidates', icon: PeopleAltIcon,     path: '/hiring/candidates', tab: 'hiring.candidates' },
      { id: 243, label: 'Interviews', icon: EventAvailableIcon, path: '/hiring/interviews', tab: 'hiring.interviews' },
      { id: 244, label: 'Statuses',   icon: TuneIcon,          path: '/hiring/statuses',   tab: 'hiring.statuses' },
      { id: 245, label: 'Imports',    icon: UploadFileIcon,    path: '/hiring/imports',    tab: 'hiring.imports' },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    icon: PaymentsIcon,
    section: true,
    children: [
      { id: 230, label: 'Payroll Runs',       icon: PaymentsIcon,               path: '/payroll/runs',       tab: 'payroll.runs' },
      { id: 231, label: 'Salary Structures',  icon: AccountBalanceWalletIcon,   path: '/payroll/structures', tab: 'payroll.structures' },
    ],
  },
  {
    id: 'placement',
    label: 'Placement',
    icon: CampaignIcon,
    section: true,
    children: [
      { id: 230, label: 'Dashboard',    icon: AssessmentIcon,  path: '/placement/dashboard',    tab: 'placement.dashboard' },
      { id: 236, label: 'Students',     icon: PeopleAltIcon,   path: '/placement/students',     tab: 'placement.students' },
      { id: 231, label: 'Companies',    icon: SchoolIcon,      path: '/placement/companies',    tab: 'placement.companies' },
      { id: 232, label: 'Job Openings', icon: ChecklistIcon,   path: '/placement/openings',     tab: 'placement.openings' },
      { id: 233, label: 'Applications', icon: PeopleAltIcon,   path: '/placement/applications', tab: 'placement.applications' },
      { id: 234, label: 'Pipeline Stages', icon: ChecklistIcon, path: '/placement/stages',       tab: 'placement.applications' },
      { id: 235, label: 'Analytics',     icon: AssessmentIcon,  path: '/placement/analytics',    tab: 'placement.dashboard' },
    ],
  },
];

const bottomMenuItems = [
  { id: 16, label: 'Raise a Ticket', icon: SupportAgentIcon, action: 'modal' },
  { id: 17, label: 'My Tickets', icon: SupportAgentIcon, path: '/tickets' },
];

function Sidebar({ collapsed = false, canToggle = true, onToggle }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  // Live badge counters keyed by `badgeKey` on the menu item. Only one
  // counter today (pending_admissions) but the shape makes adding more
  // a one-line change. Skipped entirely when the user can't see the
  // corresponding tab so we don't probe the API as a counsellor.
  const [badges, setBadges] = useState({});
  // Which section accordion is currently open. Single value (not a map)
  // because sections behave as an accordion — opening one closes the rest.
  // `undefined` means "no explicit choice yet", in which case the section
  // containing the active route auto-opens. `null` means "explicitly all
  // closed". Persisted across renders but not across reloads.
  const [openSection, setOpenSection] = useState(undefined);
  useEffect(() => {
    if (!hasTab('accounts.pending_admissions')) return undefined;
    let alive = true;
    const refresh = async () => {
      try {
        const r = await admissionsApi.pendingAdmissionsCount();
        if (alive) setBadges((b) => ({ ...b, pending_admissions: r?.data?.pending || 0 }));
      } catch { /* ignore */ }
    };
    refresh();
    // Socket: backend emits 'admission.pending' on every lead conversion
    // / stub insert; bump count immediately for a snappy badge.
    const off = onNotification((evt) => {
      if (evt?.type === 'admission.pending') refresh();
    });
    // 10-second poll. Faster than the old 60s fallback because the socket
    // can drop quietly (e.g. on tab sleep / VPN reconnect) and accounts
    // managers actively watch this badge — staleness is more visible
    // than the bandwidth cost of one tiny COUNT query.
    const t = setInterval(refresh, 10_000);
    return () => { alive = false; off(); clearInterval(t); };
  }, []);

  // Chat unread badge. The ChatProvider owns the server-authoritative count and
  // broadcasts it on the 'ee:chat-unread' window event; we only mirror it here
  // so the sidebar "Chat" tab and the floating launcher always show the SAME
  // number. No polling/fetching from the sidebar — one source of truth.
  useEffect(() => {
    const apply = (total) => setBadges((b) => ({ ...b, chat: total || 0 }));
    apply(window.__eeChatUnread || 0);
    const on = (e) => apply(e.detail || 0);
    window.addEventListener('ee:chat-unread', on);
    return () => window.removeEventListener('ee:chat-unread', on);
  }, []);

  // Pending-discount-approvals badge (BM/SM/admin). Gated on the same tab as
  // the menu item so counsellors never probe the manager-only endpoint. Live
  // via the 'discount.requested'/'discount.decided' socket events + a poll.
  useEffect(() => {
    if (!hasTab('lead_transfer_report')) return undefined;
    let alive = true;
    const refresh = async () => {
      try {
        const [first, changes] = await Promise.all([
          leadDiscountsApi.pending(),
          // Only count changes for people who can decide them.
          canApproveDiscountChange() ? leadDiscountsApi.pendingChanges().catch(() => null) : null,
        ]);
        const total = (first?.data || []).length + (changes?.data || []).length;
        if (alive) setBadges((b) => ({ ...b, discount_approvals: total }));
      } catch { /* ignore */ }
    };
    refresh();
    const off = onNotification((evt) => {
      if (evt?.type === 'discount.requested' || evt?.type === 'discount.decided') refresh();
    });
    const offChanges = onSocketEvent('notification:new', (n) => { if (n?.type?.startsWith('discount_edit_')) refresh(); });
    const t = setInterval(refresh, 15_000);
    return () => { alive = false; off(); offChanges(); clearInterval(t); };
  }, []);

  // WhatsApp unread badge. Gated on the 'whatsapp' tab. Live via the
  // 'whatsapp_message' socket event (emitted on every inbound) + a poll.
  useEffect(() => {
    if (!hasTab('whatsapp')) return undefined;
    let alive = true;
    const refresh = async () => {
      try {
        const r = await whatsappApi.inbox.unreadCount();
        if (alive) setBadges((b) => ({ ...b, whatsapp: r?.data?.unread_chats || 0 }));
      } catch { /* ignore */ }
    };
    refresh();
    const off = onNotification((evt) => {
      if (evt?.type === 'whatsapp_message') refresh();
    });
    const t = setInterval(refresh, 15_000);
    return () => { alive = false; off(); clearInterval(t); };
  }, []);

  const handleMenuClick = (item) => {
    if (item.action === 'modal') {
      setTicketModalOpen(true);
    } else if (item.action === 'ask') {
      openPanel();
    } else if (item.action === 'chat') {
      // Open the global chat overlay (ChatProvider listens for this).
      try { window.dispatchEvent(new CustomEvent('ee:chat-open')); } catch { /* no-op */ }
    } else {
      navigate(item.path);
    }
  };

  // Hide items the user's role doesn't have access to (allowed_tabs from
  // /auth/login). For group items, also strip children the user can't see
  // and drop the group entirely if nothing's left under it.
  // An item may also carry `roles: [...]` to restrict it to specific roles
  // even when the tab is technically visible (e.g. super_admin's '*' wildcard).
  // `roles: [...]`      — allowlist: only these roles see the item.
  // `hideForRoles: [...]` — denylist: these roles never see it, even when the
  //                       tab check passes. Needed for branch_manager, whose
  //                       tab grant is the '*' wildcard, so hasTab() can never
  //                       hide anything from it.
  const roleOk = (item) => {
    const role = currentRole();
    if (item.hideForRoles?.includes(role)) return false;
    return !item.roles || item.roles.includes(role);
  };
  // `hideWhenTab` suppresses an item for anyone who ALSO holds that other key
  // — for one page reachable by two roles under different tab keys, where the
  // role holding both already has its own entry. Mirrors hideForRoles above.
  const askOn = !!useAsk().config?.enabled;
  const tabOk = (item) => {
    if (item.action === 'ask' && !askOn) return false;
    if (item.hideWhenTab && hasTab(item.hideWhenTab)) return false;
    return !item.tab || hasTab(item.tab);
  };
  // A Trainer CRM page stays lit for what opens under it, such as one batch.
  const onItem = (c) => location.pathname === c.path || (!!c.crm && (location.pathname.startsWith(`${c.path}/`) || (c.path === '/trainer/calendar' && location.pathname.startsWith('/trainer/class/'))));
  const crm = useTrainerCrm().enabled;
  // Old trainer links give way to the seven new ones, and the reverse.
  const crmOk = (c) => (c.crm ? crm : !(crm && (c.moved || c.path?.startsWith('/trainer/'))));
  const visibleItems = (items) =>
    items
      .map((item) => {
        if (!item.children) return item;
        const kids = item.children.filter((c) => tabOk(c) && roleOk(c) && crmOk(c));
        return kids.length ? { ...item, children: kids } : null;
      })
      .filter(Boolean)
      .filter((item) => (item.children || tabOk(item)) && roleOk(item));

  const liveBadge = (item) => {
    const live = item.badgeKey ? badges[item.badgeKey] : null;
    return item.badge ?? (live > 0 ? live : null);
  };

  // Sum of child badges — shown on the parent row when the group is
  // collapsed (or the sidebar is in mini mode), so pending counts don't
  // disappear behind a closed accordion.
  const groupBadge = (item) =>
    item.children?.reduce((sum, c) => {
      const v = liveBadge(c);
      return typeof v === 'number' ? sum + v : sum;
    }, 0) || null;

  const renderItemButton = (item, { isGroup = false, isOpen = false } = {}) => {
    const IconComponent = item.icon;
    const isActive = !item.action && !isGroup && onItem(item);
    const badgeValue = isGroup && (!isOpen || collapsed) ? groupBadge(item) : liveBadge(item);
    const onClick = () => {
      if (isGroup) {
        // In collapsed (mini) mode the accordion can't expand inline —
        // jump to the first visible child instead so the click isn't a
        // no-op. In expanded mode, accordion-toggle: open this section
        // (closing any other) or close it if it's already open.
        if (collapsed) {
          const first = item.children?.[0];
          if (first?.path) navigate(first.path);
          return;
        }
        setOpenSection((cur) => (cur === item.id ? null : item.id));
        return;
      }
      handleMenuClick(item);
    };
    return (
      <button
        className={`menu-item ${isActive ? 'active' : ''} ${collapsed ? 'collapsed' : ''} ${isGroup ? 'section-header' : ''}`}
        onClick={onClick}
        style={{
          backgroundColor: isActive ? colors.primary : 'transparent',
          color: isActive ? colors.white : colors.textDark,
          justifyContent: collapsed ? 'center' : 'flex-start',
          // Nesting indent for section children is handled by the
          // `.section-children` left-rail in CSS, so no inline padding here.
        }}
        title={collapsed ? item.label : ''}
      >
        <span className="menu-icon" style={{ position: 'relative' }}>
          <IconComponent />
          {/* When the sidebar is collapsed we still want the user to
              see something's pending — show a tiny red dot on the
              icon itself instead of the (hidden) right-side badge. */}
          {collapsed && badgeValue ? (
            <span style={{
              position: 'absolute', top: -2, right: -2,
              minWidth: 8, height: 8, borderRadius: '50%',
              background: '#dc2626',
              boxShadow: '0 0 0 2px white',
            }} />
          ) : null}
        </span>
        {!collapsed && <span className="menu-label">{item.label}</span>}
        {!collapsed && badgeValue != null && badgeValue !== 0 && (
          <span className="badge" style={{
            background: '#dc2626', color: '#fff',
            borderRadius: 10, padding: '2px 7px',
            fontSize: 11, fontWeight: 700, marginLeft: 'auto',
            fontVariantNumeric: 'tabular-nums',
          }}>{badgeValue}</span>
        )}
        {!collapsed && isGroup && (
          <span style={{ marginLeft: badgeValue ? 6 : 'auto', display: 'flex', alignItems: 'center' }}>
            {isOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </span>
        )}
      </button>
    );
  };

  const renderMenuItems = (items) => (
    <ul className="menu-list">
      {visibleItems(items).map((item) => {
        if (item.children) {
          // Accordion open state:
          //  • If the user has made an explicit choice this session
          //    (openSection is a string id or null), honour it.
          //  • Otherwise (undefined) auto-open the section that contains
          //    the active route so the current page is always visible.
          const onChildRoute = item.children.some(onItem);
          const isOpen = openSection === undefined ? onChildRoute : openSection === item.id;
          return (
            <li key={item.id}>
              {renderItemButton(item, { isGroup: true, isOpen })}
              {!collapsed && isOpen && (
                <ul className="menu-list section-children">
                  {item.children.map((child) => (
                    <li key={child.id}>{renderItemButton(child)}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        }
        return <li key={item.id}>{renderItemButton(item)}</li>;
      })}
    </ul>
  );

  // Render the role-named sections. When a user belongs to exactly ONE section
  // (trainer / head_trainer / hr / placement typically see only their own
  // department), a collapsible accordion is awkward — it hides their entire nav
  // behind a dropdown. In that case render the section's children as FLAT,
  // always-visible items under a static label instead. Multi-section users
  // (super_admin / branch_manager) keep the accordion.
  const renderSections = () => {
    const secs = visibleItems(menuSections);
    if (secs.length === 1 && secs[0].children) {
      const only = secs[0];
      return (
        <div className="single-section">
          {!collapsed && <div className="single-section-label">{only.label}</div>}
          <ul className="menu-list">
            {only.children.map((child) => (
              <li key={child.id}>{renderItemButton(child)}</li>
            ))}
          </ul>
        </div>
      );
    }
    return renderMenuItems(menuSections);
  };

  return (
    <>
      <div
        className={`sidebar ${collapsed ? 'sidebar-mini' : ''}`}
        style={{ backgroundColor: colors.white, borderRight: `1px solid ${colors.borderGrey}` }}
      >
        <div className="sidebar-top">
          {renderMenuItems(pinnedItems)}
          {!collapsed && <div className="sidebar-divider" />}
          {renderSections()}
        </div>
        <div className="sidebar-bottom">{renderMenuItems(bottomMenuItems)}</div>
      </div>
      {canToggle && (
        <button
          type="button"
          onClick={onToggle}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          style={{
            position: 'fixed',
            top: 84,
            left: collapsed ? 44 : 'var(--menu-edge, 268px)',
            width: 24,
            height: 24,
            borderRadius: '50%',
            border: `1px solid ${colors.borderGrey}`,
            background: colors.white,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
            boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
            padding: 0,
            transition: 'left 200ms ease',
          }}
        >
          {collapsed
            ? <ChevronRightIcon sx={{ fontSize: 16, color: colors.primary }} />
            : <ChevronLeftIcon sx={{ fontSize: 16, color: colors.primary }} />
          }
        </button>
      )}
      <RaiseTicketModal open={ticketModalOpen} onClose={() => setTicketModalOpen(false)} />
    </>
  );
}

export default Sidebar;
