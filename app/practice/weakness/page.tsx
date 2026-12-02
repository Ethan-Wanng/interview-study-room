import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sessionUser } from '@/lib/site-auth';
import { listAiInterviewRecords } from '@/lib/ai-interview-records';
import { countJdStudyQuizzes, type JdResearchReport } from '@/lib/jd-research-types';
import WeaknessClient, { type WeaknessJdTopic } from './weakness-client';

export const dynamic = 'force-dynamic';

export default async function WeaknessPage() {
 const user = await sessionUser(new Headers(await headers())).catch(() => null);
 if (!user) redirect('/login?return_to=%2Fpractice%2Fweakness');

 let jdTopics: WeaknessJdTopic[] = [];
 if (!user.is_guest) {
  const rows = await listAiInterviewRecords<{ report?: JdResearchReport | null }>(user.id, 'jd-research');
  jdTopics = rows
   .filter(r => r.status === 'completed' && r.payload?.report && countJdStudyQuizzes(r.payload.report) > 0)
   .map(r => ({
    id: r.id,
    title: r.payload.report!.roleTitle || r.title,
    report: r.payload.report!,
   }));
 }

 return <WeaknessClient username={user.is_guest ? '' : user.username} jdTopics={jdTopics} />;
}
