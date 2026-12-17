import { cookies } from 'next/headers';
import Link from 'next/link';
import { isAdminCookieValue } from '@/lib/auth/admin';
import MeetingBallotReview from '@/components/admin/meetings/MeetingBallotReview';
export const dynamic='force-dynamic';
export default async function Page(){
  const jar=await cookies();
  if(!isAdminCookieValue(jar.get('evw_admin')?.value))return <main className="container mx-auto max-w-xl p-6 space-y-3"><h1 className="text-xl font-semibold">Review official ballot</h1><p>Sign in as league administrator to review the proposed questions.</p><Link className="inline-block rounded bg-blue-700 px-4 py-2 text-white" href="/login?next=%2Fadmin%2Fmeetings%2Fballot-review">Admin sign-in</Link></main>;
  return <MeetingBallotReview/>;
}
