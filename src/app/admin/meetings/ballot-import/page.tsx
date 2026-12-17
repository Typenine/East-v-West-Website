import { cookies } from 'next/headers';
import Link from 'next/link';
import { isAdminCookieValue } from '@/lib/auth/admin';
import BallotHandoff from '@/components/admin/meetings/BallotHandoff';

export const dynamic='force-dynamic';
export default async function Page(){
 const jar=await cookies();
 if(!isAdminCookieValue(jar.get('evw_admin')?.value))return <main className="container mx-auto max-w-xl p-6 space-y-3"><h1 className="text-xl font-semibold">Import league ballot</h1><p>Sign in with your admin PIN to authorize transferring the upcoming ballot to the meeting planner.</p><Link className="inline-block rounded bg-blue-700 px-4 py-2 text-white" href="/login?next=%2Fadmin%2Fmeetings%2Fballot-import">Admin sign-in</Link></main>;
 return <BallotHandoff/>;
}
