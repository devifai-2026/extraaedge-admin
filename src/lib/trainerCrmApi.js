import { api } from './api';

const T = '/trainer-crm';
export const crmApi = {
  settings: () => api.get(`${T}/settings`),
  setEnabled: (enabled) => api.put(`${T}/settings`, { enabled }),
  home: () => api.get(`${T}/home`),
  calendar: (from, to) => api.get(`${T}/calendar`, { from, to }),
  students: (params) => api.get(`${T}/students`, params),
  search: (q) => api.get(`${T}/search`, { q }),

  syllabus: (course) => api.get(`${T}/courses/${course}/syllabus`),
  addModules: (course, modules) => api.post(`${T}/courses/${course}/modules`, { modules }),
  orderModules: (course, ids) => api.put(`${T}/courses/${course}/module-order`, { module_ids: ids }),
  copyCourse: (course, from) => api.post(`${T}/courses/${course}/copy`, { from_program_id: from }),
  saveTopics: (module, topics) => api.put(`${T}/modules/${module}/topics`, { topics }),
  readSyllabus: (course, { file, text }) => {
    const body = new FormData();
    if (file) body.append('file', file); else body.append('text', text);
    return api.post(`${T}/courses/${course}/syllabus-import`, body);
  },
  saveImport: (id, modules) => api.post(`${T}/syllabus-imports/${id}/save`, { modules }),

  batches: () => api.get(`${T}/batches`),
  batch: (id) => api.get(`${T}/batches/${id}`),
  createBatch: (course, body) => api.post(`${T}/courses/${course}/batches`, body),
  updateBatch: (id, body) => api.put(`${T}/batches/${id}`, body),
  batchSyllabus: (id) => api.get(`${T}/batches/${id}/syllabus`),
  markTopic: (batch, topic, covered) => api.put(`${T}/batches/${batch}/topics/${topic}`, { covered }),
  batchFiles: (id) => api.get(`${T}/batches/${id}/files`),
  marks: (id) => api.get(`${T}/batches/${id}/marks`),
  previewSeries: (batch, body) => api.post(`${T}/batches/${batch}/series/preview`, body),
  createSeries: (batch, body) => api.post(`${T}/batches/${batch}/series`, body),
  cancelSeries: (series, cls, reason) => api.post(`${T}/series/${series}/from/${cls}/cancel`, { reason }),

  klass: (id) => api.get(`${T}/classes/${id}`),
  setTopics: (id, topicIds) => api.put(`${T}/classes/${id}/topics`, { topic_ids: topicIds }),
  addClassBatches: (id, batchIds, allowClash) => api.post(`${T}/classes/${id}/batches`, { batch_ids: batchIds, allow_clash: allowClash }),
  removeClassBatch: (id, batch) => api.delete(`${T}/classes/${id}/batches/${batch}`),
  wrapUp: (id, body) => api.post(`${T}/classes/${id}/wrap-up`, body),

  markingReport: () => api.get(`${T}/marking-report`),
  assignments: (params) => api.get(`${T}/assignments`, params),
  createAssignment: (body) => api.post(`${T}/assignments`, body),
  assignment: (kind, id) => api.get(`${T}/assignments/${kind}/${id}`),
  updateAssignment: (kind, id, body) => api.put(`${T}/assignments/${kind}/${id}`, body),
  deleteAssignment: (kind, id) => api.delete(`${T}/assignments/${kind}/${id}`),
};

// The same shape for staff and students, so one Posts screen serves both.
const posts = (get, send, base) => ({
  list: (batch, before) => get(`${base}/batches/${batch}/posts${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  members: (batch) => get(`${base}/batches/${batch}/members`),
  create: (batch, body) => send('POST', `${base}/batches/${batch}/posts`, body),
  edit: (id, body) => send('PUT', `${base}/posts/${id}`, { body }),
  remove: (id) => send('DELETE', `${base}/posts/${id}`),
  file: (id, n) => get(`${base}/posts/${id}/files/${n}`),
});
const send = (method, path, body) => (method === 'POST' ? api.post(path, body) : method === 'PUT' ? api.put(path, body) : api.delete(path));
export const staffPostsApi = { ...posts(api.get, send, T), pin: (id, pinned) => api.put(`${T}/posts/${id}/pin`, { pinned }) };
export const studentPostsApi = (fetcher) => posts(
  (path) => fetcher(path, { method: 'GET' }),
  (method, path, body) => fetcher(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }),
  `${T}/student`,
);
