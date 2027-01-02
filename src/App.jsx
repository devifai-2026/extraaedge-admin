import AskHost from './components/AskHost/AskHost';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './components/Login/Login'
import { auth } from './lib/api'
import { firstAllowedRoute } from './lib/rbac'
import Layout from './components/Layout/Layout'
import AnalyticsDashboard from './pages/Dashboard/AnalyticsDashboard'
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute'
import './App.css'
import LeadList from './pages/LeadList/LeadList'
import LeadPool from './pages/LeadPool/LeadPool'
import PaymentsTracker from './pages/Payments/PaymentsTracker'
import LeadTransferReport from './pages/Reports/LeadTransferReport'
import ReassignLogs from './pages/Reports/ReassignLogs'
import DailyReport from './pages/Reports/DailyReport'
import StaleHandovers from './pages/Reports/StaleHandovers'
import MissedLeads from './pages/MissedLeads/MissedLeads'
import RawDataManager from './pages/RawDataManager/RawDataManager'
import FailedLeads from './pages/FailedLeads/FailedLeads'
import UnmatchedRecordings from './pages/UnmatchedRecordings/UnmatchedRecordings'
import SudoLanding from './pages/SudoLanding/SudoLanding'
import QaReviewQueue from './pages/QaReviews/QaReviewQueue'
import QaFeedback from './pages/QaReviews/QaFeedback'
import BulkUploadList from './pages/BulkUplodList/BulkUploadList'
import FollowUpManager from './pages/FollowUpManager/FollowUpManager'
import WhatsAppList from './pages/WhatsAppList/WhatAppsList'
import BulkMarketingCampaign from './pages/BulkMarketingCampaign/BulkMarketingCampaign'
import DripMarketingCampaign from './pages/DripMarketingCampaign/DripMarketingCampaign'
import Remarketing from './pages/Remarketing/Remarketing'
import WorkflowAutomation from './pages/AutomationWorkflow/AutomationWorkflow'
import Settings from './pages/Settings/Settings'
import AdvancedSettings from './pages/AdvancedSettings/AdvancedSettings'
import DropdownsHub from './pages/AdvancedSettings/DropdownsHub'
import DropdownDetail from './pages/AdvancedSettings/DropdownDetail'
import UsersAndRoles from './pages/AdvancedSettings/UsersAndRoles'
import Branches from './pages/AdvancedSettings/Branches'
import TenantBranding from './pages/AdvancedSettings/TenantBranding'
import ReceiptSettings from './pages/AdvancedSettings/ReceiptSettings'
import RecorderSettings from './pages/AdvancedSettings/RecorderSettings'
import TrainerCrmSettings from './pages/AdvancedSettings/TrainerCrmSettings'
import WhatsAppSettings from './pages/AdvancedSettings/WhatsAppSettings'
import JustDialAssignment from './pages/AdvancedSettings/JustDialAssignment'
import LeadDistribution from './pages/AdvancedSettings/LeadDistribution'
import DiscountApprovals from './pages/DiscountApprovals/DiscountApprovals'
import Duplicates from './pages/Duplicates/Duplicates'
import TemplatesHub from './pages/AdvancedSettings/TemplatesHub'
import SubscriptionPage from './pages/AdvancedSettings/SubscriptionPage'
import AssignmentRules from './components/AssignmentRules/AssignmentRules'
import SearchResults from './pages/Search/SearchResults'
import UserProfile from './pages/UserProfile/UserProfile'
import Tickets from './pages/Tickets/Tickets'
import OrgTree from './pages/OrgTree/OrgTree'
import ChatPeek from './pages/ChatPeek/ChatPeek'
import Profile from './pages/Profile/Profile'
// Accounts module (account_manager role) — separate sidebar from the
// sales-team surfaces. All routes live under /accounts/*.
import AccountsDashboard from './pages/Accounts/AccountsDashboard'
import {
  ApprovalsPage,
  AttendingsPage,
  BreakPage,
  DropCandidatesPage,
  ThisMonthAdmissionsPage,
  TotalAdmissionsPage,
} from './pages/Accounts/AdmissionsList'
import MyStudents from './pages/Accounts/MyStudents'
import NewAdmission from './pages/Accounts/NewAdmission'
import AdmissionDetail from './pages/Accounts/AdmissionDetail'
import PaymentDetails from './pages/Accounts/PaymentDetails'
import ImportAdmissions from './pages/Accounts/ImportAdmissions'
import PendingAdmissions from './pages/Accounts/PendingAdmissions'
import {
  PaySchedulePage,
  CollectionReceiptWisePage,
  AdmissionsReportPage,
} from './pages/Accounts/Reports'
import AdmissionCenters from './pages/AdvancedSettings/AdmissionCenters'
import PaymentAccounts from './pages/AdvancedSettings/PaymentAccounts'
// Public, unauthenticated student-facing admission form. NOT wrapped in
// Layout/ProtectedRoute — the token in the URL is the credential.
import PublicAdmission from './pages/PublicAdmission/PublicAdmission'
import PublicReceipt from './pages/PublicReceipt/PublicReceipt'
import AdmissionPipeline from './pages/AdmissionPipeline/AdmissionPipeline'
// LMS student panel (separate layout + auth from the staff app).
import StudentLogin from './pages/Student/StudentLogin'
import StudentSetPassword from './pages/Student/StudentSetPassword'
import StudentLayout from './pages/Student/StudentLayout'
import StudentDashboard from './pages/Student/StudentDashboard'
import StudentProfile from './pages/Student/StudentProfile'
import StudentAttendance from './pages/Student/StudentAttendance'
import StudentHome from './pages/Student/StudentHome'
import StudentCatalog from './pages/Student/StudentCatalog'
import LmsAnalytics from './pages/LMS/LmsAnalytics'
// LMS trainer pages (staff app, role-gated).
import TrainerCourses from './pages/Trainer/TrainerCourses'
import TrainerCourseDetail from './pages/Trainer/TrainerCourseDetail'
import TrainerClasses from './pages/Trainer/TrainerClasses'
import TrainerPerformance from './pages/Trainer/TrainerPerformance'
import TrainerRecordings from './pages/Trainer/TrainerRecordings'
import TrainerAnnouncements from './pages/Trainer/TrainerAnnouncements'
import TrainerForum from './pages/Trainer/TrainerForum'
import TrainerTests from './pages/Trainer/TrainerTests'
import TrainerProjects from './pages/Trainer/TrainerProjects'
import TrainerHomework from './pages/Trainer/TrainerHomework'
import TrainerLeaderboard from './pages/Trainer/TrainerLeaderboard'
import TrainerInterviews from './pages/Trainer/TrainerInterviews'
import StudentClasses from './pages/Student/StudentClasses'
import StudentRecordings from './pages/Student/StudentRecordings'
import StudentAnnouncements from './pages/Student/StudentAnnouncements'
import StudentForum from './pages/Student/StudentForum'
import StudentPosts from './pages/Student/StudentPosts'
import StudentTests from './pages/Student/StudentTests'
import StudentProjects from './pages/Student/StudentProjects'
import StudentHomework from './pages/Student/StudentHomework'
import StudentLeaderboard from './pages/Student/StudentLeaderboard'
import StudentInterviews from './pages/Student/StudentInterviews'
import StudentMaterials from './pages/Student/StudentMaterials'
import StudentCertificate from './pages/Student/StudentCertificate'
import StudentCapstone from './pages/Student/StudentCapstone'
import StudentJobs from './pages/Student/StudentJobs'
import StudentPayments from './pages/Student/StudentPayments'
import StudentHowItWorks from './pages/Student/StudentHowItWorks'
import TrainerMaterials from './pages/Trainer/TrainerMaterials'
import TrainerDashboard from './pages/Trainer/TrainerDashboard'
import TrainerMyDay from './pages/Trainer/TrainerMyDay'
import TrainerBatchStudents from './pages/Trainer/TrainerBatchStudents'
import TrainerRoster from './pages/Trainer/TrainerRoster'
import TrainerAttendanceRegister from './pages/Trainer/TrainerAttendanceRegister'
import TrainerClassConsolePage from './pages/Trainer/TrainerClassConsolePage'
import TrainerStudents from './pages/Trainer/TrainerStudents'
import DemoClasses from './pages/DemoClasses/DemoClasses'
import CrmRoute from './pages/TrainerCRM/CrmRoute'
import HrDashboard from './pages/Hr/HrDashboard'
import HrInterviews from './pages/Hr/HrInterviews'
import HiringDashboard from './pages/Hiring/HiringDashboard'
import HiringPositions from './pages/Hiring/HiringPositions'
import HiringCandidates from './pages/Hiring/HiringCandidates'
import HiringInterviews from './pages/Hiring/HiringInterviews'
import MyInterviews from './pages/Hiring/MyInterviews'
import HiringStatuses from './pages/Hiring/HiringStatuses'
import HiringImports from './pages/Hiring/HiringImports'
import HrCertificates from './pages/Hr/HrCertificates'
import MyLeave from './pages/Leave/MyLeave'
import MyPayslips from './pages/Payroll/MyPayslips'
import PayrollRuns from './pages/Payroll/PayrollRuns'
import SalaryStructures from './pages/Payroll/SalaryStructures'
import LeaveCalendar from './pages/Leave/LeaveCalendar'
import LeaveApprovals from './pages/Leave/LeaveApprovals'
import LeaveAdmin from './pages/Leave/LeaveAdmin'
import PlacementDashboard from './pages/Placement/PlacementDashboard'
import PlacementCompanies from './pages/Placement/PlacementCompanies'
import PlacementOpenings from './pages/Placement/PlacementOpenings'
import PlacementApplications from './pages/Placement/PlacementApplications'
import PlacementStages from './pages/Placement/PlacementStages'
import PlacementStudentReport from './pages/Placement/PlacementStudentReport'
import PlacementStudents from './pages/Placement/PlacementStudents'
import PlacementAnalytics from './pages/Placement/PlacementAnalytics'

// Someone already signed in goes to their own first page, not the login form.
const LoginOrHome = () => (auth.isAuthed() ? <Navigate to={firstAllowedRoute()} replace /> : <Login />)

// Each route declares the backend tab key it requires.
// `<ProtectedRoute tab="...">` redirects to /dashboard if user lacks access.
function App() {
  return (
    <Router>
      <AskHost />
      <Routes>
        <Route path="/" element={<LoginOrHome />} />

        {/* Public student admission form — outside auth + outside Layout.
            The :token comes from the BE share-link generator. */}
        {/* Product-owner handoff: redeems a one-time code into a session. */}
        <Route path="/sudo" element={<SudoLanding />} />
        <Route path="/apply/:token" element={<PublicAdmission />} />

        {/* Public receipt view — share URL the accounts team copies. */}
        <Route path="/r/:token" element={<PublicReceipt />} />

        {/* ---- LMS student panel: separate auth + layout from the staff app ---- */}
        <Route path="/student/login" element={<StudentLogin />} />
        <Route path="/student/set-password" element={<StudentSetPassword />} />
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentDashboard />} />
          <Route path="home" element={<StudentDashboard />} />
          <Route path="course" element={<StudentHome />} />
          <Route path="classes" element={<StudentClasses />} />
          <Route path="attendance" element={<StudentAttendance />} />
          <Route path="recordings" element={<StudentRecordings />} />
          <Route path="announcements" element={<StudentAnnouncements />} />
          <Route path="posts" element={<StudentPosts />} />
          <Route path="forum" element={<StudentForum />} />
          <Route path="tests" element={<StudentTests />} />
          <Route path="projects" element={<StudentProjects />} />
          <Route path="homework" element={<StudentHomework />} />
          <Route path="leaderboard" element={<StudentLeaderboard />} />
          <Route path="interviews" element={<StudentInterviews />} />
          <Route path="materials" element={<StudentMaterials />} />
          <Route path="capstone" element={<StudentCapstone />} />
          <Route path="jobs" element={<StudentJobs />} />
          <Route path="payments" element={<StudentPayments />} />
          <Route path="certificate" element={<StudentCertificate />} />
          <Route path="how-it-works" element={<StudentHowItWorks />} />
          <Route path="catalog" element={<StudentCatalog />} />
          <Route path="profile" element={<StudentProfile />} />
        </Route>

        <Route path="/dashboard"            element={<ProtectedRoute tab="dashboard"><Layout><AnalyticsDashboard /></Layout></ProtectedRoute>} />
        <Route path="/leadlist"             element={<ProtectedRoute tab="leads"><Layout><LeadList /></Layout></ProtectedRoute>} />
        {/* Tenant-wide, read-only Lead Pool — any counsellor (and up) can look
            up ANY lead by name/phone. Gated by the `lead_pool` tab. */}
        <Route path="/lead-pool"            element={<ProtectedRoute tab="lead_pool"><Layout><LeadPool /></Layout></ProtectedRoute>} />
        <Route path="/demo-classes"         element={<ProtectedRoute tab={['leads', 'trainer.classes', 'courses.manage']}><Layout><DemoClasses /></Layout></ProtectedRoute>} />
        {/* Standalone, super_admin-only in-depth payments ledger. Sits below
            Lead Manager in the sidebar; reuses /admissions/payment-details. */}
        <Route path="/payments"             element={<ProtectedRoute tab="payments"><Layout><PaymentsTracker /></Layout></ProtectedRoute>} />
        {/* Lead Transfer Report — admin + sales_manager. Telecaller/Counsellor
            performance via the immutable assignment ledger + Excel export. */}
        <Route path="/reports/lead-transfers" element={<ProtectedRoute tab="lead_transfer_report"><Layout><LeadTransferReport /></Layout></ProtectedRoute>} />
        <Route path="/reports/daily-report" element={<ProtectedRoute tab="daily_report"><Layout><DailyReport /></Layout></ProtectedRoute>} />
        <Route path="/reports/reassign-logs" element={<ProtectedRoute tab="reassign_logs"><Layout><ReassignLogs /></Layout></ProtectedRoute>} />
        <Route path="/reports/stale-leads" element={<ProtectedRoute tab="stale_handovers"><Layout><StaleHandovers /></Layout></ProtectedRoute>} />
        <Route path="/missed-leads" element={<ProtectedRoute tab="missed_leads"><Layout><MissedLeads /></Layout></ProtectedRoute>} />
        <Route path="/search"               element={<ProtectedRoute tab="leads"><Layout><SearchResults /></Layout></ProtectedRoute>} />
        <Route path="/users/:id"            element={<ProtectedRoute tab="advanced.users_roles"><Layout><UserProfile /></Layout></ProtectedRoute>} />
        {/* /profile is open to every authenticated tenant role — each user
            manages their own preferences (theme, etc.). No `tab` gate. */}
        <Route path="/profile"              element={<ProtectedRoute><Layout><Profile /></Layout></ProtectedRoute>} />
        <Route path="/rawdata"              element={<ProtectedRoute tab="raw_data"><Layout><RawDataManager /></Layout></ProtectedRoute>} />
        <Route path="/unmatched-recordings" element={<ProtectedRoute tab="unmatched_recordings"><Layout><UnmatchedRecordings /></Layout></ProtectedRoute>} />
        <Route path="/qa/reviews" element={<ProtectedRoute tab="qa.reviews"><Layout><QaReviewQueue /></Layout></ProtectedRoute>} />
        <Route path="/qa/feedback" element={<ProtectedRoute tab="qa.feedback"><Layout><QaFeedback /></Layout></ProtectedRoute>} />
        <Route path="/failedleads"          element={<ProtectedRoute tab="failed_leads"><Layout><FailedLeads /></Layout></ProtectedRoute>} />
        <Route path="/bulkuploadlist"       element={<ProtectedRoute tab="bulk_upload"><Layout><BulkUploadList /></Layout></ProtectedRoute>} />
        <Route path="/followupmanager"      element={<ProtectedRoute tab="followups"><Layout><FollowUpManager /></Layout></ProtectedRoute>} />
        <Route path="/whatsapplist"         element={<ProtectedRoute tab="whatsapp"><Layout><WhatsAppList /></Layout></ProtectedRoute>} />
        <Route path="/bulkmarketingcampaign" element={<ProtectedRoute tab="bulk_marketing"><Layout><BulkMarketingCampaign /></Layout></ProtectedRoute>} />
        <Route path="/dripmarketingcampaign" element={<ProtectedRoute tab="drip_marketing"><Layout><DripMarketingCampaign /></Layout></ProtectedRoute>} />
        <Route path="/remarketing"          element={<ProtectedRoute tab="remarketing"><Layout><Remarketing /></Layout></ProtectedRoute>} />
        <Route path="/automations"          element={<ProtectedRoute tab="automation"><Layout><WorkflowAutomation /></Layout></ProtectedRoute>} />
        {/* /connectedaccounts and /thirdpartyintegration hidden: UI was hardcoded, no backend yet. Pages kept in src/pages. */}
        <Route path="/settings"             element={<ProtectedRoute tab="settings.email_templates"><Layout><Settings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings"     element={<ProtectedRoute><Layout><AdvancedSettings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/branding" element={<ProtectedRoute><Layout><TenantBranding /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/receipts" element={<ProtectedRoute><Layout><ReceiptSettings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/trainer-crm" element={<ProtectedRoute tab="advanced.users_roles"><Layout><TrainerCrmSettings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/recorder" element={<ProtectedRoute><Layout><RecorderSettings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/whatsapp" element={<ProtectedRoute><Layout><WhatsAppSettings /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/dropdowns" element={<ProtectedRoute tab="advanced.dropdowns"><Layout><DropdownsHub /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/dropdowns/:type" element={<ProtectedRoute tab="advanced.dropdowns"><Layout><DropdownDetail /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/users" element={<ProtectedRoute tab="advanced.users_roles"><Layout><UsersAndRoles /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/branches" element={<ProtectedRoute tab="advanced.users_roles"><Layout><Branches /></Layout></ProtectedRoute>} />
        <Route path="/discount-approvals" element={<ProtectedRoute tab="lead_transfer_report"><Layout><DiscountApprovals /></Layout></ProtectedRoute>} />
        {/* Tenant super_admin chat oversight (read-only, audited). Gated on the
            super_admin-only 'payments' tab; the server independently enforces
            super_admin on every /chat/peek endpoint. */}
        <Route path="/chat-oversight" element={<ProtectedRoute tab="payments"><Layout><ChatPeek /></Layout></ProtectedRoute>} />
        {/* Duplicate lead finder + merge — super_admin / branch_manager. */}
        <Route path="/duplicates" element={<ProtectedRoute tab="duplicates"><Layout><Duplicates /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/templates" element={<ProtectedRoute tab="advanced.communications"><Layout><TemplatesHub /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/assignment-rules" element={<ProtectedRoute tab="settings.assignment_rules"><Layout><AssignmentRules /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/justdial-assignment" element={<ProtectedRoute><Layout><JustDialAssignment /></Layout></ProtectedRoute>} />
        {/* Source-based lead distribution — pools of names per acquisition
            channel. Gated on the same tab key as Assignment Rules, since it's
            the same "who gets which lead" decision. */}
        <Route path="/advancedsettings/lead-distribution" element={<ProtectedRoute tab="settings.assignment_rules"><Layout><LeadDistribution /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/subscription" element={<ProtectedRoute tab="advanced.subscription"><Layout><SubscriptionPage /></Layout></ProtectedRoute>} />
        {/* Admin: post-conversion admission pipeline overview. */}
        <Route path="/admission-pipeline" element={<ProtectedRoute tab="admissions.pipeline"><Layout><AdmissionPipeline /></Layout></ProtectedRoute>} />
        {/* Counsellor: their own converted students (configure offer + send link). */}
        <Route path="/my-students" element={<ProtectedRoute tab="admissions.my_students"><Layout><MyStudents /></Layout></ProtectedRoute>} />

        {/* ---- LMS trainer surfaces (staff app, role-gated by trainer.* tabs) ---- */}
        {/* Trainer CRM. With its switch off these go to the old page instead. */}
        <Route path="/trainer/start" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><CrmRoute to="/trainer/home" oldTo="/trainer/courses" /></ProtectedRoute>} />
        <Route path="/trainer/home" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="home" oldTo="/trainer/today" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/calendar" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="calendar" oldTo="/trainer/classes" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/batches" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="batches" oldTo="/trainer/batch-students" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/batches/:batchId" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="batch" oldTo="/trainer/batch-students" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/class/:classId" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="klass" oldTo="/trainer/classes/:classId/console" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/assignments" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="assignments" oldTo="/trainer/homework" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/assignments/:kind/:id" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="marking" oldTo="/trainer/homework" /></Layout></ProtectedRoute>} />
        <Route path="/trainer/reports" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="reports" oldTo="/trainer/performance" /></Layout></ProtectedRoute>} />
        {/* Today is the trainer's landing page — the Teams-shaped answer to
            "what am I teaching, and what is the one button I need now".
            /trainer/dashboard stays as the analytics view. */}
        <Route path="/trainer/today" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/home" old={<TrainerMyDay />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/dashboard" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/home" old={<TrainerDashboard />} /></Layout></ProtectedRoute>} />
        {/* The live console finally has a URL, so Today can link straight in
            and a trainer can bookmark the class they teach every morning. */}
        <Route path="/trainer/classes/:classId/console" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/class/:classId" old={<TrainerClassConsolePage />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/students" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="students" old={<TrainerStudents />} /></Layout></ProtectedRoute>} />
        {/* Bulk placement + movement between batches. Separate from
            /trainer/students, which is the per-student admin view (reset
            password, sudo login). */}
        <Route path="/trainer/batch-students" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/batches" old={<TrainerBatchStudents />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/roster" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/calendar" old={<TrainerRoster />} /></Layout></ProtectedRoute>} />
        <Route path="/hr/dashboard" element={<ProtectedRoute tab="hr.dashboard"><Layout><HrDashboard /></Layout></ProtectedRoute>} />
        <Route path="/hr/interviews" element={<ProtectedRoute tab="hr.interviews"><Layout><HrInterviews /></Layout></ProtectedRoute>} />
        {/* Speedup Hiring — internal staff recruitment. Distinct from
            /hr/interviews (student mock-interview scoring) and from
            /placement/* (our students into other companies' jobs). */}
        <Route path="/hiring" element={<ProtectedRoute tab="hiring.dashboard"><Layout><HiringDashboard /></Layout></ProtectedRoute>} />
        <Route path="/hiring/positions" element={<ProtectedRoute tab="hiring.positions"><Layout><HiringPositions /></Layout></ProtectedRoute>} />
        <Route path="/hiring/candidates" element={<ProtectedRoute tab="hiring.candidates"><Layout><HiringCandidates /></Layout></ProtectedRoute>} />
        <Route path="/hiring/interviews" element={<ProtectedRoute tab="hiring.interviews"><Layout><HiringInterviews /></Layout></ProtectedRoute>} />
        <Route path="/hiring/my-interviews" element={<ProtectedRoute tab="hiring.my_interviews"><Layout><MyInterviews /></Layout></ProtectedRoute>} />
        <Route path="/hiring/statuses" element={<ProtectedRoute tab="hiring.statuses"><Layout><HiringStatuses /></Layout></ProtectedRoute>} />
        <Route path="/hiring/imports" element={<ProtectedRoute tab="hiring.imports"><Layout><HiringImports /></Layout></ProtectedRoute>} />
        <Route path="/hr/certificates" element={<ProtectedRoute tab="hr.certificates"><Layout><HrCertificates /></Layout></ProtectedRoute>} />
        {/* Staff leave. /hr/my-leave is self-service and granted to every staff
            role; approvals and administration are gated on their own tabs. */}
        <Route path="/hr/my-leave" element={<ProtectedRoute tab="hr.my_leave"><Layout><MyLeave /></Layout></ProtectedRoute>} />
        <Route path="/hr/leave-calendar" element={<ProtectedRoute tab="hr.leave_calendar"><Layout><LeaveCalendar /></Layout></ProtectedRoute>} />
        <Route path="/hr/leave-approvals" element={<ProtectedRoute tab="hr.leave_approvals"><Layout><LeaveApprovals /></Layout></ProtectedRoute>} />
        <Route path="/hr/leave-admin" element={<ProtectedRoute tab="hr.leave_admin"><Layout><LeaveAdmin /></Layout></ProtectedRoute>} />
        {/* Payroll. my-payslips is self-service for every staff role; the runs
            and structures pages are additionally gated per row server-side,
            because branch_manager holds the '*' tab wildcard. */}
        <Route path="/payroll/my-payslips" element={<ProtectedRoute tab="payroll.my_payslips"><Layout><MyPayslips /></Layout></ProtectedRoute>} />
        <Route path="/payroll/runs" element={<ProtectedRoute tab="payroll.runs"><Layout><PayrollRuns /></Layout></ProtectedRoute>} />
        <Route path="/payroll/structures" element={<ProtectedRoute tab="payroll.structures"><Layout><SalaryStructures /></Layout></ProtectedRoute>} />
        <Route path="/placement/dashboard" element={<ProtectedRoute tab="placement.dashboard"><Layout><PlacementDashboard /></Layout></ProtectedRoute>} />
        <Route path="/placement/companies" element={<ProtectedRoute tab="placement.companies"><Layout><PlacementCompanies /></Layout></ProtectedRoute>} />
        <Route path="/placement/openings" element={<ProtectedRoute tab="placement.openings"><Layout><PlacementOpenings /></Layout></ProtectedRoute>} />
        <Route path="/placement/applications" element={<ProtectedRoute tab="placement.applications"><Layout><PlacementApplications /></Layout></ProtectedRoute>} />
        <Route path="/placement/stages" element={<ProtectedRoute tab="placement.applications"><Layout><PlacementStages /></Layout></ProtectedRoute>} />
        <Route path="/placement/students" element={<ProtectedRoute tab="placement.students"><Layout><PlacementStudents /></Layout></ProtectedRoute>} />
        <Route path="/placement/students/:id" element={<ProtectedRoute tab={['placement.applications', 'placement.students']}><Layout><PlacementStudentReport /></Layout></ProtectedRoute>} />
        <Route path="/placement/analytics" element={<ProtectedRoute tab="placement.dashboard"><Layout><PlacementAnalytics /></Layout></ProtectedRoute>} />
        {/* Reachable two ways: a head_trainer's course home (trainer.classes)
            and a branch manager's batch scheduling (courses.manage). Gating on
            trainer.classes alone granted the BM the tab and then denied the
            page. Writes are still server-gated — branchManagerReadOnly allows
            POST/PUT /classes but no DELETE. */}
        <Route path="/trainer/courses" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="courses" old={<TrainerCourses />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/courses/:programId" element={<ProtectedRoute tab={['trainer.classes', 'courses.manage']}><Layout><CrmRoute page="course" old={<TrainerCourseDetail />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/classes" element={<ProtectedRoute tab="trainer.classes"><Layout><CrmRoute to="/trainer/calendar" old={<TrainerClasses />} /></Layout></ProtectedRoute>} />
        {/* Was rendering the IDENTICAL TrainerClasses component as
            /trainer/classes — "Attendance" was a duplicate nav entry pointing
            at a scheduling screen. It is now the register. */}
        <Route path="/trainer/attendance" element={<ProtectedRoute tab="trainer.attendance"><Layout><CrmRoute to="/trainer/batches" old={<TrainerAttendanceRegister />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/performance" element={<ProtectedRoute tab="trainer.performance"><Layout><CrmRoute to="/trainer/reports?tab=trainers" old={<TrainerPerformance />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/recordings" element={<ProtectedRoute tab="trainer.recordings"><Layout><CrmRoute to="/trainer/batches" old={<TrainerRecordings />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/announcements" element={<ProtectedRoute tab="trainer.announcements"><Layout><CrmRoute to="/trainer/batches" old={<TrainerAnnouncements />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/forum" element={<ProtectedRoute tab="trainer.forum"><Layout><CrmRoute to="/trainer/home?doubts=1" old={<TrainerForum />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/tests" element={<ProtectedRoute tab="trainer.tests"><Layout><CrmRoute to="/trainer/assignments" old={<TrainerTests />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/projects" element={<ProtectedRoute tab="trainer.projects"><Layout><CrmRoute to="/trainer/assignments" old={<TrainerProjects />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/homework" element={<ProtectedRoute tab="trainer.projects"><Layout><CrmRoute to="/trainer/assignments" old={<TrainerHomework />} /></Layout></ProtectedRoute>} />
        {/* Legacy trainer-only leave page. Redirected rather than kept: it wrote
            through /courses/leaves, which marked leave APPROVED on submit and so
            skipped the approval chain entirely. Old bookmarks land on the real
            self-service panel. */}
        <Route path="/trainer/leave" element={<Navigate to="/hr/my-leave" replace />} />
        <Route path="/trainer/interviews" element={<ProtectedRoute tab="trainer.interviews"><Layout><CrmRoute to="/trainer/assignments?tab=interviews" old={<TrainerInterviews />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/leaderboard" element={<ProtectedRoute tab="trainer.leaderboard"><Layout><CrmRoute to="/trainer/reports?tab=ranking" old={<TrainerLeaderboard />} /></Layout></ProtectedRoute>} />
        <Route path="/trainer/materials" element={<ProtectedRoute tab="trainer.materials"><Layout><CrmRoute to="/trainer/courses" old={<TrainerMaterials />} /></Layout></ProtectedRoute>} />
        {/* Admin + branch-manager LMS analytics + student sudo-login. */}
        <Route path="/lms/analytics" element={<ProtectedRoute tab="lms.analytics"><Layout><CrmRoute to="/trainer/reports?tab=analytics" old={<LmsAnalytics />} /></Layout></ProtectedRoute>} />
        <Route path="/tickets" element={<ProtectedRoute><Layout><Tickets /></Layout></ProtectedRoute>} />
        <Route path="/advancedsettings/org-tree" element={<ProtectedRoute tab="advanced.users_roles"><Layout><OrgTree /></Layout></ProtectedRoute>} />
        {/* Admission centers (Accounts module dropdown — managed by super_admin) */}
        <Route path="/advancedsettings/admission-centers" element={<ProtectedRoute tab="advanced.dropdowns"><Layout><AdmissionCenters /></Layout></ProtectedRoute>} />
        {/* Payment accounts (bank + UPI for collecting fee payments — super_admin) */}
        <Route path="/advancedsettings/payment-accounts" element={<ProtectedRoute tab="advanced.payment_accounts"><Layout><PaymentAccounts /></Layout></ProtectedRoute>} />

        {/* ---------- Accounts module (account_manager) ---------- */}
        <Route path="/accounts/dashboard"                element={<ProtectedRoute tab="accounts.dashboard"><Layout><AccountsDashboard /></Layout></ProtectedRoute>} />
        <Route path="/accounts/pending-admissions"       element={<ProtectedRoute tab="accounts.pending_admissions"><Layout><PendingAdmissions /></Layout></ProtectedRoute>} />
        <Route path="/accounts/this-month-admissions"    element={<ProtectedRoute tab="accounts.this_month_admissions"><Layout><ThisMonthAdmissionsPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/total-admissions"         element={<ProtectedRoute tab="accounts.total_admissions"><Layout><TotalAdmissionsPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/approvals"                element={<ProtectedRoute tab="accounts.approvals"><Layout><ApprovalsPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/attendings"               element={<ProtectedRoute tab="accounts.attendings"><Layout><AttendingsPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/break"                    element={<ProtectedRoute tab="accounts.break"><Layout><BreakPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/drop-candidates"          element={<ProtectedRoute tab="accounts.drop_candidates"><Layout><DropCandidatesPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/report"                   element={<ProtectedRoute tab="accounts.report"><Layout><AdmissionsReportPage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/pay-schedule"             element={<ProtectedRoute tab="accounts.pay_schedule"><Layout><PaySchedulePage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/collection-receipt-wise"  element={<ProtectedRoute tab="accounts.collection_receipt_wise"><Layout><CollectionReceiptWisePage /></Layout></ProtectedRoute>} />
        <Route path="/accounts/payment-details"          element={<ProtectedRoute tab="accounts.payment_details"><Layout><PaymentDetails /></Layout></ProtectedRoute>} />
        <Route path="/accounts/import-admissions"        element={<ProtectedRoute tab="accounts.bulk_import"><Layout><ImportAdmissions /></Layout></ProtectedRoute>} />
        {/* Admission form — `:leadId?` is optional; when present we hydrate from /leads/:id */}
        <Route path="/accounts/new-admission"            element={<ProtectedRoute tab="accounts.approvals"><Layout><NewAdmission /></Layout></ProtectedRoute>} />
        <Route path="/accounts/new-admission/:leadId"    element={<ProtectedRoute tab="accounts.approvals"><Layout><NewAdmission /></Layout></ProtectedRoute>} />
        <Route path="/accounts/admission/:id"            element={<ProtectedRoute tab="accounts.approvals"><Layout><AdmissionDetail /></Layout></ProtectedRoute>} />
        <Route path="/accounts/admission/:id/edit"       element={<ProtectedRoute tab="accounts.approvals"><Layout><NewAdmission /></Layout></ProtectedRoute>} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  )
}

export default App
