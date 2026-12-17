import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAdminCookieValue } from '@/lib/auth/admin';
import MeetingStudio from '@/components/admin/meetings/MeetingStudio';

export const dynamic = 'force-dynamic';

export default async function MeetingStudioPage() {
  const jar = await cookies();
  if (!isAdminCookieValue(jar.get('evw_admin')?.value)) redirect('/');
  return <MeetingStudio />;
}
