import { cookies } from 'next/headers';
import Link from 'next/link';
import { isAdminCookieValue } from '@/lib/auth/admin';
import RecoverMeetingPlans from '@/components/admin/meetings/RecoverMeetingPlans';
export const dynamic='force-dynamic';
export default async function Page(){
 const jar=await cookies();
 if(!isAdminCookieValue(jar.get('evw_admin')?.value))return <main className="container mx-auto max-w-xl p-6 space-y-3"><h1>Recover old meeting plans</h1><Link href="/login?next=%2Fadmin%2Fmeetings%2Frecover">Admin sign-in</Link></main>;
 return <RecoverMeetingPlans/>;
}
