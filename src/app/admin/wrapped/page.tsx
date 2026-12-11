import { createElement } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { isAdminCookieValue } from '@/lib/auth/admin';
import { CURRENT_SEASON, LEAGUE_IDS } from '@/lib/constants/league';
import Studio from '@/components/wrapped/Studio';
import '@/components/wrapped/wrapped.css';

export const dynamic='force-dynamic';
export default async function WrappedStudioPage(){
  if(!isAdminCookieValue((await cookies()).get('evw_admin')?.value)) notFound();
  return createElement(Studio, { seasons: [CURRENT_SEASON, ...Object.keys(LEAGUE_IDS.PREVIOUS).sort().reverse()] });
}
