export const MAX_PDF_BYTES = 25 * 1024 * 1024;
// Keep room for multipart fields below Vercel's 4.5 MB request limit.
const INLINE_PDF_BYTES = 4 * 1024 * 1024;

export async function attachNewsletterPdf(form: FormData, file: File, season: string) {
  if (!file.size || file.size > MAX_PDF_BYTES) throw new Error('PDF must be between 1 byte and 25 MB.');
  if (await file.slice(0, 5).text() !== '%PDF-') throw new Error('Choose a valid PDF.');
  if (file.size <= INLINE_PDF_BYTES) {
    form.set('file', file);
    return;
  }

  if (!/^\d{4}$/.test(season) || +season < 2020 || +season > 2100) throw new Error('Choose a valid season.');
  const key = `newsletter/uploads/${season}/${crypto.randomUUID()}.pdf`;
  const contentType = 'application/pdf';
  const signed = await fetch('/api/media/presign', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, contentType }),
  });
  if (!signed.ok) throw new Error('Could not authorize the PDF upload. Check your admin session.');
  const { putUrl } = await signed.json();
  if (!putUrl) throw new Error('Could not prepare the PDF upload.');
  const uploaded = await fetch(putUrl, {
    method: 'PUT',
    credentials: 'omit',
    headers: { 'Content-Type': contentType },
    body: file,
  }).catch(() => null);
  if (!uploaded?.ok) throw new Error('Direct PDF upload failed. Check storage access or use a PDF under 4 MB.');
  form.set('uploadedKey', key);
  form.set('fileName', file.name);
}
