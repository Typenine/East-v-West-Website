import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { attachNewsletterPdf, MAX_PDF_BYTES } from '@/lib/newsletter/pdf-upload';
import { POST } from '@/app/api/admin/newsletter/upload-pdf/route';
import { GET } from '@/app/api/newsletter/pdf/route';

const storage = vi.hoisted(() => ({
  getObjectBytesForValidation: vi.fn(), putObjectBytes: vi.fn(), presignGet: vi.fn(),
}));
const db = vi.hoisted(() => ({ saveNewsletter: vi.fn(), loadNewsletterById: vi.fn() }));
const extract = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/admin', () => ({ isAdminCookieValue: (cookie?: string) => cookie === 'test' }));
vi.mock('@/server/storage/r2', () => storage);
vi.mock('@/server/db/newsletter-queries', () => db);
vi.mock('@/lib/newsletter/uploaded-pdf-continuity', () => ({ extractUploadedPdfContinuity: extract }));
vi.mock('@/server/db/client', () => ({
  getDb: () => ({ update: () => ({ set: () => ({ where: vi.fn() }) }) }),
}));

const key = 'newsletter/uploads/2026/12345678-1234-4111-8111-123456789abc.pdf';
const makeForm = () => {
  const form = new FormData();
  form.set('season', '2026');
  form.set('title', 'Week 14');
  return form;
};
function submit(form: FormData, admin = true) {
  return POST(new NextRequest('https://example.test/upload', {
    method: 'POST', body: form, headers: admin ? { cookie: 'evw_admin=test' } : {},
  }));
}

describe('Newsletter PDF transfer', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', vi.fn());
    db.saveNewsletter.mockResolvedValue('issue');
    extract.mockResolvedValue(null);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps small PDF uploads as a single multipart request', async () => {
    const form = makeForm();
    await attachNewsletterPdf(form, new File(['%PDF-1.7'], 'small.pdf'), '2026');
    expect(fetch).not.toHaveBeenCalled();
    expect((await submit(form)).status).toBe(200);
    expect(storage.putObjectBytes).toHaveBeenCalledOnce();
    expect(storage.getObjectBytesForValidation).not.toHaveBeenCalled();
  });

  it('sends large files to storage directly and verifies the bytes before saving a private draft', async () => {
    const file = new File(['%PDF-', new Uint8Array(6 * 1024 * 1024)], 'Week 14.pdf');
    const form = makeForm();
    const putUrl = 'https://storage.example.test/put';
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ putUrl })).mockResolvedValueOnce(new Response());
    await attachNewsletterPdf(form, file, '2026');
    expect(fetch).toHaveBeenCalledWith(putUrl, expect.objectContaining({ body: file, method: 'PUT', credentials: 'omit' }));
    expect(form.has('file')).toBe(false);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).key).toBe(form.get('uploadedKey'));
    storage.getObjectBytesForValidation.mockResolvedValue(new Uint8Array(await file.arrayBuffer()));
    expect((await submit(form)).status).toBe(200);
    expect(storage.getObjectBytesForValidation).toHaveBeenCalledWith(form.get('uploadedKey'), MAX_PDF_BYTES);
    expect(storage.putObjectBytes).not.toHaveBeenCalled();
    expect(extract).toHaveBeenCalledOnce();
    expect(db.saveNewsletter.mock.calls[0][3].sections[0].data).toMatchObject({
      key: form.get('uploadedKey'), fileName: 'Week-14.pdf', size: file.size,
    });
    expect(db.saveNewsletter.mock.calls[0][5].status).toBe('draft');
  });

  it('requires admin access and a valid key in the selected season before reading storage', async () => {
    const form = makeForm();
    form.set('uploadedKey', key);
    expect((await submit(form, false)).status).toBe(403);
    for (const bad of [key.replace('2026', '2025'), key.replace('2026/', '2026/../'), 'https://example.test/pdf']) {
      form.set('uploadedKey', bad);
      expect((await submit(form)).status).toBe(400);
    }
    expect(storage.getObjectBytesForValidation).not.toHaveBeenCalled();
  });

  it('rejects oversized and invalid stored files without extraction or publication', async () => {
    const form = makeForm();
    form.set('uploadedKey', key);
    const oversized = new Uint8Array(MAX_PDF_BYTES + 1);
    oversized.set(new TextEncoder().encode('%PDF-'));
    for (const bytes of [oversized, new Uint8Array(5)]) {
      storage.getObjectBytesForValidation.mockResolvedValueOnce(bytes);
      expect((await submit(form)).status).toBe(400);
    }
    expect(extract).not.toHaveBeenCalled();
    expect(db.saveNewsletter).not.toHaveBeenCalled();
  });

  it('streams a published issue while keeping an unpublished one private', async () => {
    const request = new NextRequest('https://example.test/pdf?id=issue&download=1');
    const newsletter = { sections: [{ type: 'UploadedPdf', data: { key } }] };
    db.loadNewsletterById.mockResolvedValueOnce({ status: 'draft', newsletter });
    expect((await GET(request)).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    db.loadNewsletterById.mockResolvedValueOnce({ status: 'published', newsletter });
    storage.presignGet.mockResolvedValue('https://storage.example.test/issue');
    const upstream = new Response('%PDF-1.7');
    vi.mocked(fetch).mockResolvedValueOnce(upstream);
    const response = await GET(request);
    expect(response.body).toBe(upstream.body);
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    expect(await response.text()).toBe('%PDF-1.7');
  });
});
