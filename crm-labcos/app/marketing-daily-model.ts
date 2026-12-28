export type DailyTask={name:string;minutes:number;ai:boolean;tools:string;proof:string;proofImage?:string;done:boolean};
export const proofImageTypes=['image/png','image/jpeg','image/webp'];
export const proofImageLimit=2*1024*1024;
export const proofBatchLimit=3*1024*1024;
export function validProofId(value:unknown):value is string{
 return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}
export type DailyReport={day:string;capacity:number;tasks:DailyTask[];revision:string|null};
export const emptyDailyTask=():DailyTask=>({name:'',minutes:0,ai:false,tools:'',proof:'',done:false});
export const emptyDailyReport=(day:string):DailyReport=>({day,capacity:480,tasks:[],revision:null});
export function dailyToday(now=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function validDailyDay(day:unknown):day is string{
 if(typeof day!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(day))return false;
 const date=new Date(day);
 return !Number.isNaN(+date)&&date.toISOString().slice(0,10)===day;
}
export function dailyTotals(report:Pick<DailyReport,'tasks'|'capacity'>){
 const total=report.tasks.reduce((sum,t)=>sum+t.minutes,0);
 const completed=report.tasks.filter(t=>t.done);
 return {total,done:completed.length,completedMinutes:completed.reduce((sum,t)=>sum+t.minutes,0),remaining:Math.max(0,report.capacity-total),overtime:Math.max(0,total-report.capacity)};
}
export function dailyDuration(minutes:number){
 const h=Math.floor(minutes/60),m=minutes%60;
 return h?(m?h+' giờ '+m+' phút':h+' giờ'):m+' phút';
}
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('INPUT');
 return value as Record<string,unknown>;
}
function boundedText(value:unknown,max:number){
 if(typeof value!=='string'||value.length>max)throw new Error('INPUT');
 return value.trim();
}
function minutes(value:unknown,min:number){
 if(typeof value!=='number'||!Number.isInteger(value)||value<min||value>1440)throw new Error('INPUT');
 return value;
}
export function validateDailyReport(value:unknown):DailyReport{
 const r=record(value);
 if(!validDailyDay(r.day)||!(r.revision===null||typeof r.revision==='string'&&r.revision.length<=80)||!Array.isArray(r.tasks)||r.tasks.length>60)throw new Error('INPUT');
 return {day:r.day,capacity:minutes(r.capacity,1),revision:r.revision,tasks:r.tasks.map(raw=>{
  const row=record(raw),name=boundedText(row.name,250),proof=boundedText(row.proof,2000);
  if(row.proofImage!==undefined&&!validProofId(row.proofImage))throw new Error('INPUT');
  if(!name||typeof row.ai!=='boolean'||typeof row.done!=='boolean')throw new Error('INPUT');
  return {name,minutes:minutes(row.minutes,0),ai:row.ai,done:row.done,tools:boundedText(row.tools,250),proof,...(row.proofImage?{proofImage:row.proofImage}:{})};
 })};
}
export function dailyProofUrl(proof:string){
 try{const url=new URL(proof);return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}
}
