import {createHash,randomUUID} from 'node:crypto';
import {getChatGPTUser} from '../../chatgpt-auth';
import {canAccessTab,canEditWorkspace} from '../../access-policy';
import {readPrivate,transactPrivate,readPrivateImage,writePrivateImage,deletePrivateImage} from '../../../lib/private-store';
import {emptyDailyReport,validDailyDay,validateDailyReport,validProofId,proofImageLimit,proofBatchLimit,type DailyReport} from '../../marketing-daily-model';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
const reportPath=(email:string,day:string)=>'labcos/marketing-daily/'+createHash('sha256').update(email.trim().toLowerCase()).digest('hex')+'/'+day+'.json';

const imagePath=(path:string,id:string)=>path.slice(0,-5)+'/proof/'+id;
const imageIds=(report:DailyReport)=>new Set(report.tasks.flatMap(t=>t.proofImage?[t.proofImage]:[]));
function imageType(bytes:Uint8Array){
 const at=(index:number,signature:number[])=>signature.every((byte,i)=>bytes[index+i]===byte);
 if(at(0,[137,80,78,71,13,10,26,10]))return 'image/png';
 if(at(0,[255,216,255]))return 'image/jpeg';
 if(at(0,[82,73,70,70])&&at(8,[87,69,66,80]))return 'image/webp';
 return '';
}
async function discard(path:string){
 await deletePrivateImage(path).catch(()=>console.error('Could not remove a Daily Report proof image'));
}

export async function GET(request:Request){
 const user=await getChatGPTUser(true);
 if(!user)return reply({error:'Cần đăng nhập.'},401);
 if(!canAccessTab(user.role,'marketing-daily'))return reply({error:'Không có quyền xem mục này.'},403);
 const params=new URL(request.url).searchParams,day=params.get('day');
 if(!validDailyDay(day))return reply({error:'Ngày báo cáo không hợp lệ.'},400);
 try{
  const path=reportPath(user.email,day);
  const report=await readPrivate(path,emptyDailyReport(day));
  if(params.has('image')){
   const id=params.get('image');
   if(!validProofId(id)||!imageIds(report).has(id))return reply({error:'Không tìm thấy ảnh.'},404);
   const stream=await readPrivateImage(imagePath(path,id));
   if(!stream)return reply({error:'Không tìm thấy ảnh.'},404);
   const body=await new Response(stream).arrayBuffer();
   const type=imageType(new Uint8Array(body));
   if(!type)return reply({error:'Ảnh không hợp lệ.'},404);
   return new Response(body,{headers:{...headers,'Content-Type':type,'X-Content-Type-Options':'nosniff'}});
  }
  return reply({report,canEdit:canEditWorkspace(user.role),person:user.fullName||user.displayName||user.email});
 }catch{return reply({error:'Chưa tải được báo cáo. Ông thử lại nhé.'},503);}
}

export async function PUT(request:Request){
 const user=await getChatGPTUser(true);
 if(!user)return reply({error:'Cần đăng nhập.'},401);
 if(!canEditWorkspace(user.role))return reply({error:'Tài khoản chưa có quyền ghi báo cáo Marketing.'},403);
 const type=request.headers.get('content-type')||'',multipart=type.startsWith('multipart/form-data;');
 if(request.headers.get('origin')!==new URL(request.url).origin||(!multipart&&!type.startsWith('application/json')))return reply({error:'Yêu cầu không hợp lệ.'},403);
 const uploaded:string[]=[];
 let commitAttempted=false;
 try{
  if(multipart&&Number(request.headers.get('content-length'))>proofBatchLimit+256000)throw new Error('IMAGE');
  const form=multipart?await request.formData():null;
  const raw=form?form.get('report'):await request.text();
  if(typeof raw!=='string'||raw.length>160000)throw new Error('INPUT');
  const input=validateDailyReport(JSON.parse(raw));
  const path=reportPath(user.email,input.day),fallback=emptyDailyReport(input.day);
  const current=await readPrivate(path,fallback);
  if(current.revision!==input.revision)throw new Error('CONFLICT');
  const previous=imageIds(current),requested=imageIds(input);
  const pending:{id:string;bytes:Uint8Array<ArrayBuffer>;type:string}[]=[];
  let total=0;
  for(const id of requested){
   const file=form?.get(id);
   if(!file){if(!previous.has(id))throw new Error('IMAGE');continue;}
   if(typeof file==='string'||!file.size||file.size>proofImageLimit||(total+=file.size)>proofBatchLimit)throw new Error('IMAGE');
   const bytes=new Uint8Array(await file.arrayBuffer()),type=imageType(bytes);
   if(!type||type!==file.type)throw new Error('IMAGE');
   pending.push({id,bytes,type});
  }
  const replace=new Map<string,string>();
  for(const item of pending){
   const id=randomUUID(),key=imagePath(path,id);
   await writePrivateImage(key,item.bytes,item.type);
   uploaded.push(key);
   replace.set(item.id,id);
  }
  const next={...input,revision:randomUUID(),tasks:input.tasks.map(task=>task.proofImage?{...task,proofImage:replace.get(task.proofImage)||task.proofImage}:task)};
  commitAttempted=true;
  const report=await transactPrivate<DailyReport>(path,fallback,saved=>{
   if(saved.revision!==input.revision)throw new Error('STALE_REPORT');
   return next;
  });
  const kept=imageIds(report);
  await Promise.all([...previous].filter(id=>!kept.has(id)).map(id=>discard(imagePath(path,id))));
  return reply({report});
 }catch(error){
  // An ambiguous storage failure may already have committed the report; never delete its referenced files.
  const stale=error instanceof Error&&error.message==='STALE_REPORT';
  if(!commitAttempted||stale)await Promise.all(uploaded.map(discard));
  if(error instanceof Error&&error.message==='IMAGE')return reply({error:'Ảnh không hợp lệ. Dùng PNG, JPG hoặc WebP, tối đa 2 MB mỗi ảnh và 3 MB ảnh mới mỗi lần lưu.'},400);
  if(stale||error instanceof Error&&error.message==='CONFLICT')return reply({error:'Báo cáo đã được lưu ở phiên khác. Sao chép phần chưa lưu trước khi tải lại.'},409);
  if(error instanceof SyntaxError||error instanceof Error&&error.message==='INPUT')return reply({error:'Kiểm tra ngày, tên task và thời lượng. Thời lượng phải là số phút nguyên.'},400);
  return reply({error:'Chưa lưu được báo cáo. Phần đang nhập vẫn còn trên màn hình.'},503);
 }
}
