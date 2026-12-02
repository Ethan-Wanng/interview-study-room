import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {sessionUser} from '@/lib/site-auth';
import bank from '@/content/questions.json';
import BackendNetOsJourney from './backend-net-os-journey';

export const dynamic='force-dynamic';
const interviews=bank.questions.filter(q=>q.track==='backend').map(q=>({id:q.id,title:q.title,blocks:q.blocks as {type:string;text:string}[]}));

export default async function BackendNetOsLearn(){
 const user=await sessionUser(new Headers(await headers()));
 if(!user)redirect('/login');
 return <BackendNetOsJourney username={user.is_guest?'':user.username} interviews={interviews}/>;
}
