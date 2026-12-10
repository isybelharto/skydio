export const MAIL_LIMITS = Object.freeze({ files: 5, fileBytes: 5 * 1024 * 1024, totalBytes: 10 * 1024 * 1024,
  requestBytes: 11 * 1024 * 1024, rawMessageBytes: 20 * 1024 * 1024, downloadBytes: 10 * 1024 * 1024 });
const types = Object.freeze({pdf:'application/pdf',txt:'text/plain',csv:'text/csv',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',zip:'application/zip'});
export const ATTACHMENT_ACCEPT = Object.keys(types).map(ext => '.' + ext).join(',');
export function safeAttachmentName(value) {
  return String(value || 'lampiran').normalize('NFKC').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 160) || 'lampiran';
}
export function validateAttachmentMetadata(files) {
  const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
  if (!Array.isArray(files) || files.length > MAIL_LIMITS.files) fail(400, 'Maksimal 5 lampiran per email.');
  let total = 0;
  return files.map(file => {
    const filename = safeAttachmentName(file.name || file.filename);
    const contentType = types[filename.split('.').pop().toLowerCase()];
    if (!contentType) fail(400, 'Jenis file tidak didukung. Gunakan PDF, dokumen Office, TXT, CSV, gambar, atau ZIP.');
    if (!Number.isSafeInteger(file.size) || file.size <= 0) fail(400, 'Lampiran kosong atau ukuran file tidak valid.');
    if (file.size > MAIL_LIMITS.fileBytes) fail(413, 'Ukuran setiap lampiran maksimal 5 MB.');
    total += file.size;
    if (total > MAIL_LIMITS.totalBytes) fail(413, 'Total ukuran lampiran maksimal 10 MB.');
    return {filename, contentType, size:file.size};
  });
}
