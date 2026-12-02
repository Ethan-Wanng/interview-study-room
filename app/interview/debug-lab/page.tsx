import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sessionUser } from '@/lib/site-auth';
import DebugLabClient from './debug-lab-client';

export const dynamic = 'force-dynamic';

export default async function DebugLabPage() {
 const user = await sessionUser(new Headers(await headers())).catch(() => null);
 if (!user) redirect('/login?return_to=%2Finterview%2Fdebug-lab');
 return <DebugLabClient username={user.is_guest ? '' : user.username} />;
}
