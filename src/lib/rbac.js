// Role-based access control helpers for the tenant CRM.
// Source of truth: the backend `requireRole(...)` middleware + `allowed_tabs` returned by /auth/login.
// We mirror those checks on the client to hide unauthorized UI; the backend is the real enforcer.

import { auth } from './api';

// ---------- Role buckets (matches the image) ----------
// Institute Owners → super_admin
// Sales Managers   → sales_manager
// Counsellors      → counsellor
// (Students/Leads are external, not application users.)
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  // Branch head. Admin-like access, scoped to their branch (enforced
  // server-side). Reports to the tenant super_admin; the user form disables
  // the "Reporting To" picker for this role.
  BRANCH_MANAGER: 'branch_manager',
  SALES_MANAGER: 'sales_manager',
  COUNSELLOR: 'counsellor',
  // ---- Telecalling side of the front line ----
  // Runs a team of telecallers under a sales manager. Same surfaces and same
  // team-subtree scoping as a sales_manager, one tier down.
  TELECALLER_LEAD: 'telecaller_lead',
  // Works a personal queue of assigned leads, exactly like a counsellor — and
  // like a counsellor, a valid lead owner.
  TELECALLER: 'telecaller',
  // Tenant-level role for post-conversion account management. No team —
  // reports to their branch manager (or the tenant super_admin). Visibility
  // scope: every converted lead in the tenant (enforced server-side).
  ACCOUNT_MANAGER: 'account_manager',
  // ---- LMS / Trainer module ----
  // Owns a course (modules, trainer roster, batches) + teaches.
  HEAD_TRAINER: 'head_trainer',
  // Teaches assigned module(s) of a course.
  TRAINER: 'trainer',
  // Authenticated learner. NOTE: students authenticate via a separate
  // student JWT (type:'student'); this role value is what their /student-auth
  // session reports, used to gate the /student/* layout.
  STUDENT: 'student',
  // ---- Operations departments ----
  // Call-quality reviewer: scores counsellors' matched call recordings
  // against the QA rubric. Read-only everywhere else.
  QA: 'qa',
  // HR: mock-interview soft-skill scoring + certificate issuance.
  HR: 'hr',
  // Placement: companies, job openings, applications, criteria firing.
  PLACEMENT: 'placement',
  // ---- MoM HR/placement tiers ----
  // hr_team_lead runs HR *and* placement and reports to the branch manager;
  // the other two report to it. Deliberately absent from LEAD_OWNER_ROLES and
  // TEAM_SCOPED_MANAGER_ROLES — they carry no leads and manage no lead team.
  HR_TEAM_LEAD: 'hr_team_lead',
  HR_RECRUITER: 'hr_recruiter',
  PLACEMENT_OFFICER: 'placement_officer',
};

// Role → set of tabs the bucket can access (used for safety; final source is backend's allowed_tabs).
const ROLE_ALL_TABS = ['*'];
const ROLE_MANAGER_TABS = [
  'dashboard', 'leads', 'lead_pool', 'raw_data', 'failed_leads', 'bulk_upload', 'followups',
  'whatsapp', 'bulk_marketing', 'drip_marketing', 'automation',
  'connected_accounts',
  'settings.email_templates', 'settings.sms_templates', 'settings.whatsapp_templates',
  'settings.assignment_rules',
  'lead_transfer_report',
  'stale_handovers',
  'missed_leads',
];
const ROLE_COUNSELLOR_TABS = [
  // Duplicate finder. Scoped server-side to groups where they own EVERY lead,
  // so they tidy their own list and can never merge a colleague's lead away.
  'duplicates',
  'dashboard', 'leads', 'lead_pool', 'raw_data', 'failed_leads', 'followups', 'whatsapp',
  'admissions.my_students',
  // Their own broken follow-up promises — the surface is scoped server-side,
  // so a lead owner only ever sees their own.
  'missed_leads',
  // The 6-day/7-day rule takes leads AWAY from front-line owners, so they need
  // to see it: what they lost, what landed on them, and what is about to go.
  // Server-side scoping (selfOnly in modules/sla/routes.js) forces a lead owner
  // to their own rows regardless of what the client asks for.
  'stale_handovers',
];
// Account managers get a dedicated Accounts module — separate sidebar
// entirely from counsellors / managers. They never see /leadlist or
// /followupmanager (those are sales-team surfaces).
const ROLE_ACCOUNT_MANAGER_TABS = [
  'whatsapp', // accounts team gets full WhatsApp visibility (all conversations)
  'accounts.dashboard',
  'accounts.pending_admissions',
  'accounts.this_month_admissions',
  'accounts.total_admissions',
  'accounts.approvals',
  'accounts.attendings',
  'accounts.break',
  'accounts.report',
  'accounts.pay_schedule',
  'accounts.collection_receipt_wise',
  'accounts.payment_details',
  'accounts.bulk_import',
];

// LMS trainer surfaces (head_trainer additionally gets courses.manage).
const ROLE_TRAINER_TABS = [
  // 'trainer.performance' is granted by the SERVER (TRAINER_TAB_KEYS) and seeded
  // into every tenant's role rows, but was missing here — so this fallback list
  // disagreed with the authority. Sidebar.jsx and App.jsx both reference the
  // key, so the drift would have hidden a page the role is entitled to.
  'trainer.classes', 'trainer.performance', 'trainer.attendance', 'trainer.recordings',
  'trainer.announcements', 'trainer.forum', 'trainer.tests',
  'trainer.projects', 'trainer.interviews', 'trainer.leaderboard',
  'trainer.materials',
];
const ROLE_HEAD_TRAINER_TABS = ['courses.manage', ...ROLE_TRAINER_TABS, 'placement.students'];
const ROLE_STUDENT_TABS = [
  'student.home', 'student.classes', 'student.forum', 'student.tests',
  'student.projects', 'student.leaderboard', 'student.catalog',
  'student.materials', 'student.certificate', 'student.jobs',
];
const ROLE_QA_TABS = ['qa.reviews'];
const ROLE_HR_TABS = ['hr.dashboard', 'hr.interviews', 'hr.certificates'];
// Self-service HR. Every STAFF role gets these — leave is personal, and the
// backing routes resolve the caller's own id with no role gate, so the tab is
// navigation rather than authority. Students are excluded: they are not
// employees and their attendance is a course record, not a staff register.
// Granted to essentially every staff role. 'hiring.my_interviews' belongs
// here rather than in ROLE_HIRING_TABS: anyone can be invited onto an
// interview panel, and the page shows ONLY the interviews the viewer sits on,
// never the candidate pipeline that the HR-gated hiring tabs expose.
const ROLE_SELF_SERVICE_TABS = ['hr.my_leave', 'hr.leave_calendar', 'payroll.my_payslips', 'hiring.my_interviews'];
// Roles that can actually decide on someone else's leave.
const ROLE_LEAVE_APPROVER_TABS = ['hr.leave_approvals'];
// Quotas, approval chains and the holiday calendar.
const ROLE_LEAVE_ADMIN_TABS = ['hr.leave_admin'];
// Payroll administration mirrors the server's PAYROLL_ADMIN_ROLES
// (super_admin + hr_team_lead + hr_recruiter). branch_manager is deliberately
// absent: salary is money and that role sees none beyond registration amounts.
// Salary is additionally gated per ROW server-side, so these tabs are
// navigation rather than authority.
// Declared HERE, not further down: FALLBACK_TABS consumes it, and a const
// defined after that object throws on module load (temporal dead zone).
const ROLE_PAYROLL_ADMIN_TABS = ['payroll.runs', 'payroll.structures'];
// Speedup Hiring — internal staff recruitment. hr_recruiter + hr_team_lead
// only: candidate rows carry salary expectations and personal contact details
// for people who do not work here.
const ROLE_HIRING_TABS = [
  'hiring.dashboard', 'hiring.positions', 'hiring.candidates',
  'hiring.interviews', 'hiring.statuses', 'hiring.imports',
];
const ROLE_PLACEMENT_TABS = ['placement.dashboard', 'placement.companies', 'placement.openings', 'placement.applications', 'placement.students'];

// Front-line roles that carry a personal queue of leads. Mirrors the server's
// LEAD_OWNER_ROLES — these are the buckets a lead can be assigned to, and the
// ones whose views are scoped to "mine only".
// Mirrors the backend's LEAD_OWNER_ROLES. telecaller_lead is deliberately in
// BOTH this list and TEAM_SCOPED_MANAGER_ROLES: it runs a team of telecallers
// and carries its own queue of leads. Anywhere the UI branches "owner vs
// manager" (isLeadOwnerRole) check the manager tiers first.
export const LEAD_OWNER_ROLES = [ROLES.COUNSELLOR, ROLES.TELECALLER, ROLES.TELECALLER_LEAD];
// Query value for the very common "list everyone who can own a lead" fetch:
// GET /users?role=counsellor,telecaller.
export const LEAD_OWNER_ROLES_PARAM = LEAD_OWNER_ROLES.join(',');
// Manager tiers whose visibility is their own downstream subtree.
export const TEAM_SCOPED_MANAGER_ROLES = [
  ROLES.SALES_MANAGER, ROLES.BRANCH_MANAGER, ROLES.TELECALLER_LEAD,
];

// Branch manager: lead/CRM oversight, no money. Mirrors the server's
// BRANCH_MANAGER_TAB_KEYS — keep the two in step. Deliberately omits every
// accounts.* key except approvals, 'payments' and the payroll group.
const ROLE_BRANCH_MANAGER_TABS = [
  'dashboard', 'leads', 'lead_pool', 'raw_data', 'failed_leads', 'bulk_upload',
  'followups', 'whatsapp', 'bulk_marketing', 'drip_marketing', 'remarketing',
  'automation', 'connected_accounts', 'third_party_integration',
  'settings.email_templates', 'settings.sms_templates',
  'settings.whatsapp_templates', 'settings.lead_score',
  'settings.assignment_rules',
  'advanced.dropdowns', 'advanced.users_roles', 'advanced.communications',
  'reports', 'analytics', 'lead_transfer_report', 'stale_handovers',
  'missed_leads', 'unmatched_recordings', 'qa.feedback', 'lms.analytics',
  'duplicates',
  // Admission approvals + the admission detail page behind it, which is the
  // only route to a student's registration receipt. Money on both surfaces is
  // withheld per-field, not by hiding the route.
  'accounts.approvals',
  // Admissions pipeline — read-back on what the branch converted. Money is
  // stripped per-field server-side (stripMoney / stripAdmissionMoney), so the
  // page shows the registration figures only.
  'admissions.pipeline',
  // Course + batch management. Create/edit only; DELETE /classes is blocked
  // by branchManagerReadOnly on the server.
  'courses.manage',
  'hr.dashboard', 'hr.interviews', 'hr.certificates',
  'hr.my_leave', 'hr.leave_calendar', 'hr.leave_approvals',
  'placement.dashboard', 'placement.companies', 'placement.openings',
  'placement.applications', 'placement.students',
];

const FALLBACK_TABS = {
  [ROLES.SUPER_ADMIN]: ROLE_ALL_TABS,
  // branch_manager is NOT a wildcard role. The wildcard used to be here "so
  // the sidebar isn't starved", and it quietly granted every money surface:
  // the Accounts module, the Payments Ledger and payroll. A branch manager
  // approves registration amounts and nothing else — real money is for
  // super_admin and the accounts team. The server sends the same explicit list
  // (BRANCH_MANAGER_TAB_KEYS in config/constants.js); this mirrors it so a
  // missing allowed_tabs cannot fail open onto a money tab.
  [ROLES.BRANCH_MANAGER]: ROLE_BRANCH_MANAGER_TABS,
  [ROLES.SALES_MANAGER]: ROLE_MANAGER_TABS,
  [ROLES.COUNSELLOR]: ROLE_COUNSELLOR_TABS,
  // The telecalling pair mirrors its sales-side counterpart exactly.
  // Same surfaces as a sales manager, plus the QA scoring queue — a telecaller
  // lead reviews its own telecallers' calls (server: qa-reviews REVIEWER_ROLES
  // + applyReviewScope). NOT 'qa.feedback': the aggregate scorecard report
  // belongs to the tiers above it.
  [ROLES.TELECALLER_LEAD]: [...ROLE_MANAGER_TABS, 'qa.reviews'],
  [ROLES.TELECALLER]: ROLE_COUNSELLOR_TABS,
  [ROLES.ACCOUNT_MANAGER]: ROLE_ACCOUNT_MANAGER_TABS,
  [ROLES.HEAD_TRAINER]: ROLE_HEAD_TRAINER_TABS,
  [ROLES.TRAINER]: ROLE_TRAINER_TABS,
  [ROLES.STUDENT]: ROLE_STUDENT_TABS,
  [ROLES.QA]: ROLE_QA_TABS,
  [ROLES.HR]: [...ROLE_HR_TABS, 'placement.students'],
  [ROLES.PLACEMENT]: ROLE_PLACEMENT_TABS,
  // HR team lead oversees both HR and placement, plus the LMS analytics the
  // MoM's student/drop reports need.
  [ROLES.HR_TEAM_LEAD]: [...ROLE_HR_TABS, ...ROLE_PLACEMENT_TABS, ...ROLE_HIRING_TABS, 'lms.analytics'],
  // Recruitment & staffing: hiring pipeline, onboarding, then the leave and
  // payroll admin for the people they hire. Mirrors the server's
  // HR_RECRUITER_TAB_KEYS — keep the two in step.
  [ROLES.HR_RECRUITER]: [
    ...ROLE_HR_TABS,
    ...ROLE_HIRING_TABS,
    ...ROLE_LEAVE_APPROVER_TABS, ...ROLE_LEAVE_ADMIN_TABS,
    ...ROLE_PAYROLL_ADMIN_TABS,
  ],
  // The placement officer assigns mock interviews, which lives on the HR side.
  [ROLES.PLACEMENT_OFFICER]: [...ROLE_PLACEMENT_TABS, 'hr.interviews'],
};

// Fold the self-service tabs into every staff bundle rather than repeating them
// on sixteen lines. ROLE_ALL_TABS already covers the admin tiers; student is
// skipped because a student is not an employee. branch_manager is skipped too:
// its list is explicit and deliberately payroll-free, and ROLE_SELF_SERVICE_TABS
// carries payroll.my_payslips, which would put the Payroll item back on its
// sidebar — the exact thing the explicit list exists to prevent. It keeps its
// own leave tabs, which are already named in ROLE_BRANCH_MANAGER_TABS.
for (const [role, tabs] of Object.entries(FALLBACK_TABS)) {
  if (role === ROLES.STUDENT || role === ROLES.BRANCH_MANAGER || tabs === ROLE_ALL_TABS) continue;
  FALLBACK_TABS[role] = [...new Set([...tabs, ...ROLE_SELF_SERVICE_TABS])];
}
for (const role of [ROLES.SALES_MANAGER, ROLES.TELECALLER_LEAD, ROLES.HEAD_TRAINER,
  ROLES.HR, ROLES.HR_TEAM_LEAD]) {
  FALLBACK_TABS[role] = [...new Set([...(FALLBACK_TABS[role] || []), ...ROLE_LEAVE_APPROVER_TABS])];
}
// Policy/quota/holiday administration mirrors the server's LEAVE_ADMIN set
// (ADMIN_TIER_ROLES + hr_team_lead). The flat `hr` role is deliberately absent:
// granting it here would render a Leave Settings link that 403s on open.
for (const role of [ROLES.HR_TEAM_LEAD]) {
  FALLBACK_TABS[role] = [...new Set([...(FALLBACK_TABS[role] || []),
    ...ROLE_LEAVE_ADMIN_TABS, ...ROLE_PAYROLL_ADMIN_TABS])];
}

// ---------- Public helpers ----------
export const currentRole = () => auth.getUser()?.role || null;

export const isRole = (...roles) => roles.includes(currentRole());

// Trainers and head trainers: they work with students and batches, not leads.
export const isTrainingRole = () => isRole(ROLES.TRAINER, ROLES.HEAD_TRAINER);

// True when the logged-in user is PURE front line — a counsellor or a
// telecaller. Use this instead of isRole(ROLES.COUNSELLOR) for any "does this
// user carry a personal queue and nothing more" check: a telecaller works
// leads exactly as a counsellor does, so a bare COUNSELLOR test would show
// them manager-only UI.
//
// telecaller_lead owns leads too, but it also runs a team, so it is
// deliberately EXCLUDED here — every call site uses `!isLeadOwnerRole()` to
// decide whether to show manager affordances (bulk reassign, the counsellor
// picker), and a team lead must keep those. Use
// LEAD_OWNER_ROLES.includes(role) directly for a plain "can hold a lead" test.
// Branch managers are READ-ONLY across the CRM (server: middleware/
// branchManagerReadOnly.js). They oversee a branch; they do not operate it.
// The server is the real enforcer — this exists so the UI doesn't offer
// buttons that are guaranteed to 403, which is how the restriction was first
// reported as "not working": every write control was still on screen.
//
// The narrow exceptions (approving a discount, admission approve/reject, bulk
// import) are opted back in at their own call sites, not here.
// Who gives the second approval when an approved discount is changed.
// Mirrors DISCOUNT.REVISION_APPROVER_ROLES on the server.
export const canApproveDiscountChange = () => isRole(ROLES.SUPER_ADMIN, ROLES.BRANCH_MANAGER);
// Who can request that change (own leads / team enforced by the server).
export const canRequestDiscountChange = () => isRole(ROLES.SUPER_ADMIN, ROLES.SALES_MANAGER, ...LEAD_OWNER_ROLES);

// Who may overrule placement eligibility. HR and branch managers only view.
// Mirrors overrideGate in the server's placement/routes.js.
export const canOverrideReadiness = () => isRole(
  ROLES.SUPER_ADMIN, ROLES.PLACEMENT, ROLES.PLACEMENT_OFFICER, ROLES.HR_TEAM_LEAD, ROLES.HEAD_TRAINER,
);

export const isReadOnlyRole = () => currentRole() === ROLES.BRANCH_MANAGER;

export const isLeadOwnerRole = () => {
  const r = currentRole();
  return LEAD_OWNER_ROLES.includes(r) && !TEAM_SCOPED_MANAGER_ROLES.includes(r);
};

// Check if the logged-in user has access to a tab key (matches DEFAULT_TAB_KEYS on backend).
//
// Two sources of truth, in order:
//   1. `allowed_tabs` from /auth/login or /auth/me — the explicit list the
//      backend computed from the user's role's tab_permissions. We trust it
//      whenever the backend has populated it (even if empty — an empty list
//      means "this user has had their tabs custom-restricted to nothing").
//   2. Role buckets — only used when the backend hasn't populated allowed_tabs
//      at all (legacy users without a custom role row).
//
// Previously this function fell back to the role bucket whenever
// `allowed_tabs` was an empty array, which silently undid an admin's "hide
// dashboard" choice for a counsellor with all tabs hidden.
export const hasTab = (tabKey) => {
  if (!tabKey) return true;
  // An ARRAY means "any of these grants access". Used where one page is
  // reachable by two different roles holding different keys — /trainer/courses
  // is both the head_trainer's course home (trainer.classes) and the branch
  // manager's batch scheduling (courses.manage).
  if (Array.isArray(tabKey)) return tabKey.some((k) => hasTab(k));
  const allowed = auth.getAllowedTabs();
  if (Array.isArray(allowed)) {
    // `'*'` is a wildcard the backend may return for super_admin. Honor
    // it so new tabs added to the codebase work without forcing a
    // re-seed of the role's stored tab_permissions JSON.
    return allowed.includes('*') || allowed.includes(tabKey);
  }
  // No allowed_tabs at all → fall back to the bucket for the role.
  const role = currentRole();
  const tabs = FALLBACK_TABS[role];
  if (!tabs) return false;
  return tabs.includes('*') || tabs.includes(tabKey);
};

// Map of tab key → the route the sidebar uses for it. When we need to
// redirect a user away from a forbidden route we use this to find a page
// they can actually access.
const TAB_TO_ROUTE = {
  dashboard: '/dashboard',
  leads: '/leadlist',
  lead_pool: '/lead-pool',
  // super_admin-only standalone payments ledger.
  payments: '/payments',
  raw_data: '/rawdata',
  failed_leads: '/failedleads',
  bulk_upload: '/bulkuploadlist',
  followups: '/followupmanager',
  whatsapp: '/whatsapplist',
  bulk_marketing: '/bulkmarketingcampaign',
  drip_marketing: '/dripmarketingcampaign',
  remarketing: '/remarketing',
  automation: '/automations',
  reports: '/dashboard',
  lead_transfer_report: '/reports/lead-transfers',
  // super_admin-only audit of manual lead moves.
  reassign_logs: '/reports/reassign-logs',
  daily_report: '/reports/daily-report',
  stale_handovers: '/reports/stale-leads',
  missed_leads: '/missed-leads',
  // Accounts module — account_manager only
  'accounts.dashboard':              '/accounts/dashboard',
  'accounts.pending_admissions':     '/accounts/pending-admissions',
  'accounts.this_month_admissions':  '/accounts/this-month-admissions',
  'accounts.total_admissions':       '/accounts/total-admissions',
  'accounts.approvals':              '/accounts/approvals',
  'accounts.attendings':             '/accounts/attendings',
  'accounts.break':                  '/accounts/break',
  'accounts.report':                 '/accounts/report',
  'accounts.pay_schedule':           '/accounts/pay-schedule',
  'accounts.collection_receipt_wise':'/accounts/collection-receipt-wise',
  'accounts.bulk_import':            '/accounts/import-admissions',
  // Counsellor scoped admissions.
  'admissions.my_students':          '/my-students',
  // ---- QA call reviews ----
  'qa.reviews':                      '/qa/reviews',
  'qa.feedback':                     '/qa/feedback',
  // ---- LMS trainer surfaces (admin app, role-gated) ----
  'courses.manage':        '/trainer/courses',
  // Today, not the class list: a trainer logging in wants the next thing they
  // teach, not a course-filtered table. Both live behind the same tab.
  'trainer.classes':       '/trainer/today',
  'trainer.attendance':    '/trainer/attendance',
  'trainer.recordings':    '/trainer/recordings',
  'trainer.announcements': '/trainer/announcements',
  'trainer.forum':         '/trainer/forum',
  'trainer.tests':         '/trainer/tests',
  'trainer.projects':      '/trainer/projects',
  'trainer.interviews':    '/trainer/interviews',
  'trainer.leaderboard':   '/trainer/leaderboard',
  'trainer.materials':     '/trainer/materials',
  'lms.analytics':         '/lms/analytics',
  // ---- HR department ----
  'hr.dashboard':          '/hr/dashboard',
  'hr.interviews':         '/hr/interviews',
  'hr.certificates':       '/hr/certificates',
  'hr.my_leave':           '/hr/my-leave',
  'hiring.my_interviews':  '/hiring/my-interviews',
  'hr.leave_calendar':     '/hr/leave-calendar',
  'hr.leave_approvals':    '/hr/leave-approvals',
  'hr.leave_admin':        '/hr/leave-admin',
  'payroll.my_payslips':   '/payroll/my-payslips',
  'payroll.runs':          '/payroll/runs',
  'payroll.structures':    '/payroll/structures',
  // ---- Placement department ----
  'placement.dashboard':   '/placement/dashboard',
  'placement.companies':   '/placement/companies',
  'placement.openings':    '/placement/openings',
  'placement.applications': '/placement/applications',
  'placement.students':    '/placement/students',
  // ---- Student panel (separate /student/* layout) ----
  'student.home':          '/student/home',
  'student.classes':       '/student/classes',
  'student.forum':         '/student/forum',
  'student.tests':         '/student/tests',
  'student.projects':      '/student/projects',
  'student.leaderboard':   '/student/leaderboard',
  'student.catalog':       '/student/catalog',
  'student.materials':     '/student/materials',
  'student.certificate':   '/student/certificate',
  'student.jobs':          '/student/jobs',
};

// First route the current user is allowed to land on. Used by login and
// "denied access" redirects so we never bounce a user to a page they
// don't have permission for.
export const firstAllowedRoute = () => {
  const allowed = auth.getAllowedTabs();
  // Empty / unset allowed_tabs: use the role bucket (back-compat).
  const candidates = (Array.isArray(allowed) && allowed.length)
    ? allowed
    : (FALLBACK_TABS[currentRole()] || []);

  // Walk the canonical sidebar order so the user lands on the most
  // dashboard-y thing they can access. Accounts-module keys are listed
  // first because account_managers have NO overlap with sales tabs —
  // their landing page is their own dashboard, not /leadlist.
  //
  // NOTE: students never use THIS (staff) login/route flow — they have their
  // own /student/login + studentApi session — so no student.* route ever
  // belongs here. And a wildcard ('*') admin must land on the CRM dashboard,
  // NOT a trainer surface: trainer homes are matched ONLY by an explicit tab
  // grant (a dedicated trainer/head_trainer user), never via '*'.
  const has = (key) => candidates.includes(key);              // explicit grant only
  const hasOrWild = (key) => candidates.includes('*') || has(key);

  // 1. A dedicated trainer/head_trainer (explicit trainer tab, no wildcard)
  //    lands on their own home.
  //
  // 'courses.manage' is deliberately NOT a landing key on its own. It used to
  // be first in this list, back when head_trainer was the only role that held
  // it. A branch_manager now holds it too (batch scheduling) while holding no
  // other trainer tab, and a branch manager has no '*' — so matching on it
  // alone sent them to /trainer/courses on every login instead of their own
  // dashboard. It still lands a head_trainer there, but only alongside a real
  // trainer tab, which is what actually identifies a trainer-shaped user.
  // 0. Anyone who can see the main CRM dashboard starts there, even if they
  //    also hold a department home (HR, trainer, placement).
  if (hasOrWild('dashboard')) return TAB_TO_ROUTE.dashboard || '/dashboard';

  if (!candidates.includes('*')) {
    const isTrainerShaped = ['trainer.classes', 'trainer.attendance'].some(has);
    for (const key of ['courses.manage', 'trainer.classes', 'trainer.attendance', 'hr.dashboard', 'placement.dashboard']) {
      if (key === 'courses.manage' && !isTrainerShaped) continue;
      // Home in the Trainer CRM, the course list without it.
      if (key === 'courses.manage' && has(key)) return '/trainer/start';
      if (has(key)) return TAB_TO_ROUTE[key];
    }
  }

  // 2. Everyone else (incl. wildcard admins) → the most dashboard-y CRM/accounts
  //    surface they can access.
  const order = [
    'accounts.dashboard',
    'dashboard', 'leads', 'raw_data', 'failed_leads',
    'followups', 'whatsapp', 'bulk_upload',
    // trainer fallback for a wildcard admin who somehow has nothing above
    'lms.analytics',
  ];
  for (const key of order) {
    if (hasOrWild(key)) {
      const route = TAB_TO_ROUTE[key];
      if (route) return route;
    }
  }
  // Nothing matched — last resort the user is "logged in but has no
  // accessible page". Send them to the profile page (open to all roles)
  // so they aren't stuck on a blank screen.
  return '/profile';
};

// Render-prop / wrapper: <Gate tab="leads">...</Gate>  or  <Gate role="super_admin">...</Gate>
// Accepts: tab (string), role (string), anyRole (array), allRoles (array), fallback (node)
export const Gate = ({ tab, role, anyRole, allRoles, fallback = null, children }) => {
  if (tab && !hasTab(tab)) return fallback;
  if (role && !isRole(role)) return fallback;
  if (Array.isArray(anyRole) && !anyRole.some((r) => isRole(r))) return fallback;
  if (Array.isArray(allRoles) && !allRoles.every((r) => isRole(r))) return fallback;
  return children;
};
