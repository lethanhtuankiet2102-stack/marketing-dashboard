import {createHash,randomUUID} from 'node:crypto';
import {getChatGPTUser} from '../../chatgpt-auth';
import {canAccessTab,canEditWorkspace} from '../../access-policy';
import {readPrivate,transactPrivate} from '../../../lib/private-store';
import {emptyDailyReport,validDailyDay,validateDailyReport,type DailyReport} from '../../marketing-daily-model';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
const reportPath=(email:string,day:string)=>'labcos/marketing-daily/'+createHash('sha256').update(email.trim().toLowerCase()).digest('hex')+'/'+day+'.json';

export async function GET(request:Request){
 const user=await getChatGPTUser(true);
 if(!user)return reply({error:'Cần đăng nhập.'},401);
 if(!canAccessTab(user.role,'marketing-daily'))return reply({error:'Không có quyền xem mục này.'},403);
 const day=new URL(request.url).searchParams.get('day');
 if(!validDailyDay(day))return reply({error:'Ngày báo cáo không hợp lệ.'},400);
 try{
  const report=await readPrivate(reportPath(user.email,day),emptyDailyReport(day));
  return reply({report,canEdit:canEditWorkspace(user.role),person:user.fullName||user.displayName||user.email});
 }catch{return reply({error:'Chưa tải được báo cáo. Ông thử lại nhé.'},503);}
}

export async function PUT(request:Request){
 const user=await getChatGPTUser(true);
 if(!user)return reply({error:'Cần đăng nhập.'},401);
 if(!canEditWorkspace(user.role))return reply({error:'Tài khoản chưa có quyền ghi báo cáo Marketing.'},403);
 if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Yêu cầu không hợp lệ.'},403);
 try{
  const raw=await request.text();
  if(raw.length>160000)throw new Error('INPUT');
  const input=validateDailyReport(JSON.parse(raw));
  const report=await transactPrivate<DailyReport>(reportPath(user.email,input.day),emptyDailyReport(input.day),current=>{
   if(current.revision!==input.revision)throw new Error('CONFLICT');
   return {...input,revision:randomUUID()};
  });
  return reply({report});
 }catch(error){
  if(error instanceof Error&&error.message==='CONFLICT')return reply({error:'Báo cáo đã được lưu ở phiên khác. Sao chép phần chưa lưu trước khi tải lại.'},409);
  if(error instanceof SyntaxError||error instanceof Error&&error.message==='INPUT')return reply({error:'Kiểm tra ngày, tên task và thời lượng. Thời lượng phải là số phút nguyên.'},400);
  return reply({error:'Chưa lưu được báo cáo. Phần đang nhập vẫn còn trên màn hình.'},503);
 }
}
