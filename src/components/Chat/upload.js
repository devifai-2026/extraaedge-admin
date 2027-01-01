import { uploadsApi } from '../../lib/endpoints';

// Shared presign → PUT → confirm for chat media, mirroring the lead-recording
// flow. Returns { r2_key, meta }. `purpose` is 'chat_media' (images) or
// 'chat_voice' (voice notes). visibility is 'private' — chat media is signed
// on demand, members-only, by the chat media endpoint.
export const uploadChatFile = async (file, purpose, extraMeta = {}) => {
  const ps = await uploadsApi.presign({
    purpose,
    content_type: file.type || 'application/octet-stream',
    size_bytes: file.size,
    filename: file.name,
  });
  const presign = ps?.data ?? ps;
  if (!presign?.upload_url || !presign?.r2_key) throw new Error('Presign failed');
  const putRes = await fetch(presign.upload_url, {
    method: presign.method || 'PUT',
    headers: presign.headers || { 'Content-Type': file.type },
    body: file,
  });
  if (!putRes.ok) throw new Error('Upload failed');
  await uploadsApi.confirm({ r2_key: presign.r2_key, purpose, size_bytes: file.size, visibility: 'private' });
  return {
    r2_key: presign.r2_key,
    meta: { mime: file.type, size: file.size, name: file.name.slice(0, 200), ...extraMeta },
  };
};
