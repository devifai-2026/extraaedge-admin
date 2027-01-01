// LMS Analytics — admin + branch-manager dashboard: headline totals, the
// enrolment→confirm→activation funnel, per-course rollup, trainer hours, and a
// student sudo-login (opens the student panel as that student in a new tab).
import { useEffect, useMemo, useState } from 'react';
import {
  Box, CircularProgress, Alert, TextField, MenuItem, Button, Snackbar,
} from '@mui/material';
import AssessmentIcon from '@mui/icons-material/AssessmentOutlined';
import GroupsIcon from '@mui/icons-material/GroupsOutlined';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonthOutlined';
import VideoLibraryIcon from '@mui/icons-material/VideoLibraryOutlined';
import SchoolIcon from '@mui/icons-material/SchoolOutlined';
import MenuBookIcon from '@mui/icons-material/MenuBookOutlined';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import LoginIcon from '@mui/icons-material/LoginOutlined';
import { lmsAnalyticsApi } from '../../lib/endpoints';
import { studentAuth } from '../../lib/studentApi';
import {
  PageHeader, Card, StatTile, StatGrid, EmptyState, lmsTokens,
} from '../../lib/lmsUi';
import { isRole, ROLES } from '../../lib/rbac';
import { Link } from 'react-router-dom';

const { INK, MUTE, FAINT, LINE } = lmsTokens;

// Band a 0–100 metric into a colour so a column of numbers can be scanned
// without reading every value. Shared by the attendance meter and Score.
const bandTint = (n) => (n >= 75 ? '#059669' : n >= 50 ? '#d97706' : '#dc2626');

// ---------------------------------------------------------------------------
// Small presentational helpers, local to this screen.
// ---------------------------------------------------------------------------

// A metric rendered as a proportion of some maximum. Used for attendance, the
// funnel and trainer hours — anywhere a bare number hides whether it is big or
// small relative to its peers.
const Meter = ({ pct, tint, height = 6 }) => (
  <div style={{
    height, background: '#eef2f7', borderRadius: 999, overflow: 'hidden',
  }}
  >
    <div style={{
      width: `${Math.max(0, Math.min(100, pct || 0))}%`,
      height: '100%',
      background: tint,
      borderRadius: 999,
      transition: 'width .4s ease',
    }}
    />
  </div>
);

// Score pill. Colour encodes the band; an absent score stays a quiet dash
// rather than a loud zero.
const Score = ({ value }) => {
  if (value == null) return <span style={{ color: FAINT }}>—</span>;
  const n = Number(value);
  const tint = bandTint(n);
  return (
    <span style={{
      display: 'inline-block',
      minWidth: 44,
      padding: '3px 8px',
      borderRadius: 999,
      fontSize: 12.5,
      fontWeight: 700,
      color: tint,
      background: `color-mix(in srgb, ${tint} 12%, transparent)`,
    }}
    >
      {n}
    </span>
  );
};

// Shared table chrome. The LMS kit has no table primitive, so without these
// the two tables on this page drift apart in padding and header styling.
const TH = ({ children, align = 'left', width }) => (
  <th style={{
    textAlign: align,
    width,
    padding: '10px 14px',
    fontSize: 11,
    fontWeight: 700,
    color: FAINT,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    borderBottom: `1px solid ${LINE}`,
    whiteSpace: 'nowrap',
  }}
  >
    {children}
  </th>
);

const TD = ({ children, align = 'left', style }) => (
  <td style={{
    textAlign: align,
    padding: '12px 14px',
    fontSize: 13.5,
    color: INK,
    borderBottom: `1px solid ${LINE}`,
    ...style,
  }}
  >
    {children}
  </td>
);

const DataTable = ({ children }) => (
  <div style={{ overflowX: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>{children}</table>
  </div>
);

// A number that opens its list. Only inside the Trainer CRM, which has the lists.
const Num = ({ to, label, children }) => (to && children ? <Link to={to} aria-label={label} style={{ color: 'inherit', fontWeight: 600, textDecoration: 'underline', textDecorationColor: '#b5c0cf', textUnderlineOffset: 3 }}>{children}</Link> : children);

// `embedded`: shown as the Analytics tab of the Trainer CRM's Reports page.
export default function LmsAnalytics({ embedded }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [students, setStudents] = useState([]);
  const [sudoId, setSudoId] = useState('');
  const [toast, setToast] = useState('');

  // Full student session — super_admin only, unchanged.
  const canSudo = isRole(ROLES.SUPER_ADMIN);
  // READ-ONLY student view-as. A branch manager supporting a student needs to
  // see what the student sees; the server mints a token that denies every
  // write, so this is a look, not an impersonation.
  const canViewAsStudent = isRole(ROLES.BRANCH_MANAGER) || isRole(ROLES.HEAD_TRAINER);
  const canOpenStudent = canSudo || canViewAsStudent;

  useEffect(() => {
    lmsAnalyticsApi.dashboard().then((r) => setData(r?.data || null)).catch((e) => setErr(e.message));
    // Only fetched to populate the picker — no reason to pull a list of
    // student names and emails for a role that cannot open one. The list the
    // server returns is already branch-scoped for a branch manager.
    if (canOpenStudent) {
      lmsAnalyticsApi.students().then((r) => setStudents(r?.data || [])).catch(() => {});
    }
  }, [canOpenStudent]);

  // Open the student panel as that student: mint a student token, stash it in
  // the student session storage, and open the panel in a new tab.
  //
  // Which token depends on the role. super_admin gets the full session it
  // always had; a branch manager / head trainer gets the read-only one, where
  // the server denies every write made with it. The role check is a UI
  // convenience — the server gates both endpoints independently.
  const sudo = async () => {
    if (!sudoId) return;
    try {
      const r = canSudo
        ? await lmsAnalyticsApi.sudoStudent(sudoId)
        : await lmsAnalyticsApi.viewAsStudent(sudoId);
      const d = r?.data ?? r;
      studentAuth.setSession({ access_token: d.access_token, student: d.student, tenantSlug: d.tenantSlug });
      window.open('/student/home', '_blank');
      setToast(d.read_only
        ? `Opened ${d.student?.name}'s panel — read-only`
        : `Opened student panel as ${d.student?.name}`);
    } catch (e) { setToast(e.message); }
  };

  // Funnel stages. Each carries its share of the FIRST stage (so the bars read
  // as a funnel) plus the drop-off from the stage immediately before it —
  // which is the number that says where students are actually being lost.
  const stages = useMemo(() => {
    if (!data?.funnel) return [];
    const f = data.funnel;
    const raw = [
      { label: 'Approved admissions', value: f.approved || 0, tint: '#64748b', hint: 'Accounts approved the admission' },
      { label: 'Course confirmed', value: f.course_confirmed || 0, tint: '#2563eb', hint: 'Student picked their course' },
      { label: 'Portal activated', value: f.activated || 0, tint: '#059669', hint: 'Student logged into the LMS' },
    ];
    const top = raw[0].value || 1;
    return raw.map((s, i) => ({
      ...s,
      pct: Math.round((s.value / top) * 100),
      dropped: i === 0 ? null : Math.max(0, raw[i - 1].value - s.value),
    }));
  }, [data]);

  if (err) return <Box sx={{ p: 3 }}><Alert severity="error">{err}</Alert></Box>;
  if (!data) return <Box sx={{ p: 5, textAlign: 'center' }}><CircularProgress /></Box>;

  const { totals, courses, trainers, elsewhere } = data;
  const notListed = [['No course', elsewhere?.no_course, 'Not on any course yet'], ['Other courses', elsewhere?.other_course, 'Inactive, deleted, or no trainer set']].filter(([, n]) => n > 0);
  const totalHours = trainers.reduce((s, t) => s + Number(t.hours || 0), 0);
  const totalClassesRun = trainers.reduce((s, t) => s + Number(t.classes_run || 0), 0);
  // The busiest trainer sets the bar scale, so the column reads as a
  // comparison rather than a list of unanchored numbers.
  const maxHours = Math.max(...trainers.map((t) => Number(t.hours || 0)), 1);

  return (
    <Box sx={embedded ? undefined : { p: 3, maxWidth: 1180, mx: 'auto' }}>
      {!embedded && <PageHeader
        title="LMS Analytics"
        subtitle="Training operations across every course."
        icon={AssessmentIcon}
      />}
      {embedded && !isRole(ROLES.SUPER_ADMIN) && <div className="tk-mute" style={{ marginBottom: 12 }}>Student numbers here count your branch. The lists they open show every student on your courses.</div>}

      {/* Headline cards */}
      <StatGrid>
        <StatTile
          icon={GroupsIcon}
          label="Students"
          value={<Num to={embedded && '/trainer/students'} label={`${totals.students} students, open the list`}>{totals.students}</Num>}
          sub={`${totals.active_students} active`}
        />
        <StatTile icon={CalendarMonthIcon} tint="#2563eb" label="Classes" value={totals.classes} />
        <StatTile icon={VideoLibraryIcon} tint="#7c3aed" label="Recordings" value={totals.recordings} />
        <StatTile
          icon={SchoolIcon}
          tint="#059669"
          label="Trainer assignments"
          value={totals.trainer_assignments}
        />
      </StatGrid>

      {/* Funnel. Stacked full-width rows rather than three side-by-side
          columns: a funnel is a sequence, and the drop-off between
          consecutive stages is the whole point of showing it. */}
      <Card title="Enrolment → portal funnel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'grid', gap: 18 }}>
          {stages.map((s) => (
            <div key={s.label}>
              <div style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 7,
              }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
                  <span style={{ fontSize: 26, fontWeight: 800, color: s.tint, lineHeight: 1 }}>
                    {s.value}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: INK }}>{s.label}</div>
                    <div style={{ fontSize: 12.5, color: MUTE }}>{s.hint}</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: MUTE }}>{s.pct}%</div>
                  {s.dropped > 0 && (
                    <div style={{ fontSize: 11.5, color: '#dc2626' }}>−{s.dropped} dropped off</div>
                  )}
                </div>
              </div>
              <Meter pct={s.pct} tint={s.tint} height={8} />
            </div>
          ))}
        </div>
      </Card>

      {/* Per-course rollup */}
      <Card
        title="By course"
        icon={MenuBookIcon}
        pad={0}
        style={{ overflow: 'hidden', marginBottom: 20 }}
      >
        {courses.length === 0 && notListed.length === 0 ? (
          <EmptyState
            icon="🎓"
            title="No courses with trainers yet"
            text="Assign a head trainer to a course to start seeing rollups here."
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <TH>Course</TH>
                <TH align="center">Students</TH>
                <TH align="center">Batches</TH>
                <TH align="center">Classes</TH>
                <TH width={150}>Attendance</TH>
                <TH align="center">Avg test</TH>
                <TH align="center">Avg project</TH>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.program_id}>
                  <TD style={{ fontWeight: 600 }}>
                    {c.name}
                    {c.trainers != null && (
                      <div style={{ fontSize: 12.5, color: MUTE, fontWeight: 400, marginTop: 2 }}>
                        <Num to={embedded && `/trainer/courses/${c.program_id}?tab=trainers`} label={`Trainers of ${c.name}`}>{`${c.trainers} trainer${c.trainers === 1 ? '' : 's'}`}</Num>
                      </div>
                    )}
                  </TD>
                  <TD align="center"><Num to={embedded && `/trainer/students?course=${c.program_id}`} label={`${c.students} students of ${c.name}`}>{c.students}</Num></TD>
                  <TD align="center"><Num to={embedded && `/trainer/batches?course=${c.program_id}`} label={`${c.batches} batches of ${c.name}`}>{c.batches}</Num></TD>
                  <TD align="center">{c.classes}</TD>
                  <TD>
                    {c.attendance_pct == null ? (
                      <span style={{ color: FAINT }}>—</span>
                    ) : (
                      <>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: MUTE, marginBottom: 4 }}>
                          {c.attendance_pct}%
                        </div>
                        <Meter pct={c.attendance_pct} tint={bandTint(c.attendance_pct)} />
                      </>
                    )}
                  </TD>
                  <TD align="center"><Score value={c.avg_test_score} /></TD>
                  <TD align="center"><Score value={c.avg_project_marks} /></TD>
                </tr>
              ))}
              {notListed.map(([name, n, hint]) => (
                <tr key={name}>
                  <TD style={{ fontWeight: 600, color: MUTE }}>
                    {name}
                    <div style={{ fontSize: 12.5, color: MUTE, fontWeight: 400, marginTop: 2 }}>{hint}</div>
                  </TD>
                  <TD align="center">{n}</TD>
                  <TD /><TD /><TD /><TD /><TD />
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>

      {/* Trainer hours */}
      <Card
        title="Trainer hours"
        icon={TimerIcon}
        pad={0}
        style={{ overflow: 'hidden', marginBottom: 20 }}
        right={trainers.length > 0 ? (
          <span style={{ fontSize: 12.5, color: MUTE }}>
            {totalClassesRun} classes · {Math.round(totalHours)} hrs total
          </span>
        ) : null}
      >
        {trainers.length === 0 ? (
          <EmptyState
            icon="⏱️"
            title="No completed classes yet"
            text="Hours accrue as trainers start and end their classes."
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <TH>Trainer</TH>
                <TH align="center">Classes run</TH>
                <TH width={220}>Hours</TH>
              </tr>
            </thead>
            <tbody>
              {trainers.map((t) => (
                <tr key={t.user_id || 'none'}>
                  <TD style={{ fontWeight: 600 }}>{t.name}</TD>
                  <TD align="center">{t.classes_run}</TD>
                  <TD>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: INK, minWidth: 42 }}>
                        {t.hours}
                      </span>
                      <div style={{ flex: 1 }}>
                        <Meter pct={(Number(t.hours || 0) / maxHours) * 100} tint="#7c3aed" />
                      </div>
                    </div>
                  </TD>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Card>

      {/* Open the student panel as a student. Two different powers behind one
          card: super_admin gets a full session (troubleshooting, can act), a
          branch manager / head trainer gets a READ-ONLY look at their own
          branch's students. Each role's button calls its own endpoint and the
          server gates both, so neither can reach the other's. */}
      {canOpenStudent && (
        <Card
          title={canSudo ? 'Sudo-login as a student' : 'View a student\u2019s panel'}
          icon={LoginIcon}
        >
          <div style={{ fontSize: 12.5, color: MUTE, marginBottom: 14 }}>
            {canSudo
              ? 'Open the student portal as any student (troubleshooting). Opens in a new tab; every session is logged.'
              : 'See exactly what a student sees — classes, tests, projects and results. Read-only: you cannot submit, post or change anything on their behalf. Opens in a new tab; every session is logged.'}
          </div>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <TextField
              select
              size="small"
              label="Student"
              value={sudoId}
              onChange={(e) => setSudoId(e.target.value)}
              sx={{ minWidth: 300 }}
            >
              {students.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name} · {s.email}{s.program_name ? ` · ${s.program_name}` : ''}
                </MenuItem>
              ))}
            </TextField>
            <Button
              variant="contained"
              onClick={sudo}
              disabled={!sudoId}
              sx={{ textTransform: 'none', bgcolor: 'var(--primary)', borderRadius: 2.5, px: 2.5 }}
            >
              {canSudo ? 'Open as student' : 'View student panel'}
            </Button>
          </Box>
        </Card>
      )}

      <Snackbar
        open={!!toast}
        autoHideDuration={4000}
        onClose={() => setToast('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {toast ? <Alert severity="info" onClose={() => setToast('')}>{toast}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
