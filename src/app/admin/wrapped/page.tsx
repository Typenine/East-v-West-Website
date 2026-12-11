import { cookies } from 'next/headers';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON, LEAGUE_IDS } from '@/lib/constants/league';
import Studio from '@/components/wrapped/Studio';
import '@/components/wrapped/wrapped.css';

export const dynamic='force-dynamic';
export default async function WrappedStudioPage(){
  if(!isAdminCookieValue((await cookies()).get('evw_admin')?.value))return <main className="mx-auto max-w-lg p-8"><h1 className="text-2xl font-bold">Wrapped Studio</h1><p className="mt-4">Sign in as a league administrator using the website sign-in menu, then return here.</p></main>;
  return <Studio seasons={[CURRENT_SEASON,...Object.keys(LEAGUE_IDS.PREVIOUS).sort().reverse()]}/>;
}
