// What a chat message can hold, in one place: labels, files and shared records.
import { ROLES, currentRole } from '../../lib/rbac';

const LABEL = { image: '📷 Photo', voice: '🎤 Voice message', lead: '👤 Shared lead', student: '🎓 Shared student', batch: '👥 Shared batch', class: '🗓️ Shared class', deleted: 'Message deleted' };

// One line about a message, for the chat list, replies and search.
export const lineFor = ({ kind, body, media_meta: meta }) => {
  if (kind === 'file' || kind === 'video') return `${kind === 'file' ? '📄' : '🎬'} ${meta?.name || body || (kind === 'file' ? 'File' : 'Video')}`;
  return LABEL[kind] || (body || '').slice(0, 120);
};

// Mirrors modules/chat/files.js on the server, which has the last word.
const TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
};
export const ACCEPT = ['image/*', ...Object.keys(TYPES).map((e) => `.${e}`)].join(',');
const MAX = 25 * 1024 * 1024;

// → { kind, file } or { error }. The type comes from the file's ending, because
// some computers report none, or call a CSV an Excel file.
export const readFile = (file) => {
  if (file.size > MAX) return { error: `${file.name} is ${fmtSize(file.size)}. The limit is 25 MB.` };
  if (!file.size) return { error: `${file.name} is empty.` };
  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') return { kind: 'image', file };
  const type = TYPES[file.name.split('.').pop().toLowerCase()];
  if (!type) return { error: 'You can send photos, videos (MP4, WebM, MOV), PDF, Word and Excel files.' };
  return { kind: type.startsWith('video/') ? 'video' : 'file', file: file.type === type ? file : new File([file], file.name, { type }) };
};

export const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);

// Who shares what. Trainers, HR and placement work with students, not leads;
// HR recruiters hire staff, so they have neither.
const TEACHING = ['students', 'batches', 'classes'];
const SHARES = {
  [ROLES.SUPER_ADMIN]: ['leads', ...TEACHING], [ROLES.BRANCH_MANAGER]: ['leads', ...TEACHING],
  [ROLES.HEAD_TRAINER]: TEACHING, [ROLES.TRAINER]: TEACHING,
  [ROLES.HR]: ['students'], [ROLES.HR_TEAM_LEAD]: ['students'], [ROLES.PLACEMENT]: ['students'], [ROLES.PLACEMENT_OFFICER]: ['students'],
  [ROLES.HR_RECRUITER]: [],
};
export const sharesFor = (role = currentRole()) => SHARES[role] ?? ['leads'];

export const REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '✅'];

// How far my message got, counting the others who were in the chat by then.
export const tickFor = (msg, members, myId) => {
  const sent = new Date(msg.created_at);
  const by = (at) => at && new Date(at) >= sent;
  const others = members.filter((m) => m.user_id !== myId && !(new Date(m.joined_at) > sent));
  if (!others.length) return 'sent';
  if (others.every((m) => by(m.last_read_at))) return 'read';
  return others.every((m) => by(m.last_read_at) || by(m.delivered_at)) ? 'delivered' : 'sent';
};
