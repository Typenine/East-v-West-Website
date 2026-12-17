import { cookies } from 'next/headers';
import Link from 'next/link';
import { isAdminCookieValue } from '@/lib/auth/admin';
import MeetingStudio from '@/components/admin/meetings/MeetingStudio';

export const dynamic = 'force-dynamic';

export default async function MeetingStudioPage() {
  const jar = await cookies();
  if (!isAdminCookieValue(jar.get('evw_admin')?.value)) return <main className="container mx-auto max-w-xl px-4 py-12"><h1 className="text-2xl font-bold">Meeting Studio</h1><p className="my-4">This page is reserved for league administrators. Sign in using your admin PIN to prepare a meeting.</p><Link className="rounded-lg bg-blue-700 px-4 py-2 text-white" href="/login?next=%2Fadmin%2Fmeetings">Admin sign-in</Link></main>;
  return <MeetingStudio />;
}
