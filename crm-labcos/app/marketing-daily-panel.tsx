'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {CalendarDays,ImagePlus,Clock3,ExternalLink,ListChecks,Plus,Save,Timer,Trash2} from 'lucide-react';
import {dailyDuration,dailyProofUrl,dailyToday,dailyTotals,emptyDailyTask,proofImageTypes,proofImageLimit,proofBatchLimit,type DailyReport,type DailyTask} from './marketing-daily-model';
import styles from './marketing-daily.module.css';

export default function MarketingDailyPanel(){
 const [date,setDate]=useState(dailyToday);
 const [report,setReport]=useState<DailyReport|null>(null);
 const [person,setPerson]=useState('');
 const [canEdit,setCanEdit]=useState(false);
 const [busy,setBusy]=useState(true);
 const [files,setFiles]=useState<Record<string,File>>({});
 const [dirty,setDirty]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setError('');setNotice('');setReport(null);setFiles({});
  fetch('/api/marketing-daily-report?day='+encodeURIComponent(date),{cache:'no-store',signal:controller.signal})
   .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'Chưa tải được báo cáo.');
    if(!controller.signal.aborted){setReport(data.report);setPerson(data.person);setCanEdit(data.canEdit);setDirty(false);}
   })
   .catch(e=>{if(!controller.signal.aborted)setError(e.message||'Chưa tải được báo cáo.');})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return ()=>controller.abort();
 },[date]);
 const totals=report&&dailyTotals(report);
 function change(update:(value:DailyReport)=>DailyReport){
  setReport(value=>value?update(value):value);setDirty(true);setNotice('');
 }
 function task(index:number,patch:Partial<DailyTask>){change(old=>({...old,tasks:old.tasks.map((t,i)=>i===index?{...t,...patch}:t)}));}
 function attachProof(index:number,file:File){
  if(!report||!canEdit||busy)return;
  if(!proofImageTypes.includes(file.type)||!file.size||file.size>proofImageLimit){
   setError('Chọn ảnh PNG, JPG hoặc WebP, tối đa 2 MB.');return;
  }
  const oldId=report.tasks[index].proofImage,id=crypto.randomUUID();
  setFiles(current=>{const next={...current,[id]:file};if(oldId)delete next[oldId];return next;});
  setError('');task(index,{proofImage:id});
 }
 function removeProof(index:number,id:string){
  setFiles(current=>{const next={...current};delete next[id];return next;});
  task(index,{proofImage:undefined});
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!report||busy||!canEdit||!dirty)return;
  setBusy(true);setError('');setNotice('');
  try{
   const pending=[...new Set(report.tasks.flatMap(t=>t.proofImage&&files[t.proofImage]?[t.proofImage]:[]))];
   if(pending.reduce((sum,id)=>sum+files[id].size,0)>proofBatchLimit)throw new Error('Ảnh mới vượt tổng 3 MB mỗi lần lưu. Ông lưu từng nhóm ảnh hoặc dùng ảnh nhỏ hơn nha.');
   const json=JSON.stringify(report);
   let options:RequestInit={method:'PUT',headers:{'Content-Type':'application/json'},body:json};
   if(pending.length){
    const body=new FormData();body.append('report',json);
    for(const id of pending)body.append(id,files[id]);
    options={method:'PUT',body};
   }
   const response=await fetch('/api/marketing-daily-report',options);
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Chưa lưu được báo cáo.');
   setReport(result.report);setFiles({});setDirty(false);setNotice('Đã lưu báo cáo.');
  }catch(e){setError(e instanceof Error?e.message:'Chưa lưu được báo cáo.');}
  finally{setBusy(false);}
 }
 return <section className={styles.page}>
  <div className={styles.hero}><div><p className="eyebrow">MARKETING / DAILY REPORT</p><h1>Daily Report</h1><p>Ghi lại công việc trong ngày, thời gian thực tế và minh chứng hoàn thành.</p></div><span className={styles.badge} data-state={dirty?'dirty':report?.revision?'saved':'draft'}>{dirty?'Chưa lưu':report?.revision?'Đã lưu':'Bản nháp'}</span></div>
  <form onSubmit={save}>
   <div className={styles.settings}>
    <label><span><CalendarDays size={14}/> Ngày báo cáo</span><input type="date" min="2000-01-01" max="2099-12-31" value={date} disabled={busy} onChange={e=>{if(e.target.value&&(!dirty||window.confirm('Bỏ thay đổi chưa lưu để xem ngày khác?')))setDate(e.target.value);}}/></label>
    {report&&<label><span>Quỹ thời gian (phút)</span><input type="number" min={1} max={1440} step={1} value={report.capacity||''} required disabled={!canEdit||busy} onChange={e=>change(old=>({...old,capacity:Number(e.target.value)}))}/><small>{dailyDuration(report.capacity)} · mặc định 8 giờ</small></label>}
    {person&&<div className={styles.person}><small>Người báo cáo</small><strong>{person}</strong></div>}
   </div>
   {error&&<p className="alert error" role="alert">{error}</p>}
   {notice&&<p className="alert success" role="status">{notice}</p>}
   {!report&&busy&&<p className="loading-state">Đang tải báo cáo…</p>}
   {report&&totals&&<>
    <div className={styles.stats}>
     <article><ListChecks size={18}/><span>Task trong ngày</span><strong>{report.tasks.length}</strong><small>{totals.done} đã hoàn thành</small><div className={styles.track} aria-hidden="true"><div style={{width:Math.min(100,100*(report.tasks.length ? totals.done/report.tasks.length : 0))+'%'}}/></div></article>
     <article><Timer size={18}/><span>Tổng thời gian đã dùng</span><strong>{dailyDuration(totals.total)}</strong><small>Task hoàn thành: {dailyDuration(totals.completedMinutes)}</small><div className={styles.track} aria-hidden="true"><div style={{width:Math.min(100,100*(totals.total/Math.max(1,report.capacity)))+'%'}}/></div></article>
     <article data-over={totals.overtime>0}><Clock3 size={18}/><span>{totals.overtime?'Vượt quỹ thời gian':'Thời gian còn lại'}</span><strong>{dailyDuration(totals.overtime||totals.remaining)}</strong><small>Quỹ trong ngày: {dailyDuration(report.capacity)}</small><div className={styles.track} aria-hidden="true"><div style={{width:Math.min(100,100*(totals.overtime ? 1 : totals.remaining/Math.max(1,report.capacity)))+'%'}}/></div></article>
    </div>
    <div className={styles.list}>
     <div className={styles.listHead}><div><h2>Danh sách công việc</h2><p>Nhập thời gian theo phút. Có thể dán ảnh vào ô minh chứng, kèm link hoặc ghi chú.</p></div>{canEdit&&<button className="button outline" type="button" disabled={busy||report.tasks.length>=60} onClick={()=>change(old=>({...old,tasks:[...old.tasks,emptyDailyTask()]}))}><Plus size={16}/> Thêm task</button>}</div>
     {report.tasks.length===0?<p className={styles.empty}>Chưa có task cho ngày này.{canEdit?' Bấm “Thêm task” để bắt đầu.':''}</p>:report.tasks.map((row,i)=>{
      const link=dailyProofUrl(row.proof);
      return <fieldset className={styles.task} data-done={row.done} key={i} disabled={!canEdit||busy}>
       <legend>Task {i+1} <span>{row.done?'Đã hoàn thành':'Chưa hoàn thành'}</span></legend>
       <label className={styles.name}>Tên công việc<input value={row.name} required maxLength={250} placeholder="VD: Viết caption cho bài gia công OEM" onChange={e=>task(i,{name:e.target.value})}/></label>
       <label>Số phút thực tế<input type="number" min={0} max={1440} step={1} required value={row.minutes} onChange={e=>task(i,{minutes:Number(e.target.value)})}/></label>
       <label>AI hỗ trợ<select data-ai={row.ai} value={row.ai?'yes':'no'} onChange={e=>task(i,{ai:e.target.value==='yes'})}><option value="no">Không</option><option value="yes">Có</option></select></label>
       <label>Công cụ sử dụng<input value={row.tools} maxLength={250} placeholder="VD: ChatGPT, Canva, Sheets" onChange={e=>task(i,{tools:e.target.value})}/></label>
       <div className={styles.proof} data-ready={!!(row.proofImage||row.proof.trim())}>
        <label><span>Minh chứng hoàn thành{(row.proofImage||row.proof.trim())?" ✓":""}</span><input value={row.proof} maxLength={2000} placeholder="Ctrl+V để dán ảnh, hoặc nhập link / ghi chú" onChange={e=>task(i,{proof:e.target.value})} onPaste={e=>{
         const file=Array.from(e.clipboardData.items).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile()||e.clipboardData.files[0];
         if(file){e.preventDefault();attachProof(i,file);}
        }}/></label>
        {canEdit&&<label className={styles.proofFile}><ImagePlus size={15}/>{row.proofImage?"Đổi ảnh":"Chọn ảnh"}<input aria-label={'Chọn ảnh minh chứng cho task '+(i+1)} type="file" accept={proofImageTypes.join(',')} onChange={e=>{const file=e.target.files?.[0];if(file)attachProof(i,file);e.target.value='';}}/></label>}
        {row.proofImage&&<div className={styles.proofPreview}>
         <ProofPreview key={row.proofImage} file={files[row.proofImage]} url={'/api/marketing-daily-report?'+new URLSearchParams({day:report.day,image:row.proofImage})}/>
         {canEdit&&<button type="button" className={styles.remove} onClick={()=>removeProof(i,row.proofImage!)}>Gỡ ảnh</button>}
        </div>}
       </div>
       <div className={styles.actions}><label><input type="checkbox" checked={row.done} onChange={e=>task(i,{done:e.target.checked})}/> Hoàn thành</label>{link&&<a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> Mở minh chứng</a>}{canEdit&&<button type="button" className={styles.remove} aria-label={'Xóa task '+(i+1)} onClick={()=>change(old=>({...old,tasks:old.tasks.filter((_,j)=>i!==j)}))}><Trash2 size={16}/></button>}</div>
      </fieldset>;
     })}
    </div>
    <div className={styles.footer}><small>Lưu riêng theo tài khoản và ngày báo cáo.</small>{canEdit&&<button className="button primary" disabled={busy||!dirty} type="submit"><Save size={16}/> {busy?'Đang lưu…':'Lưu báo cáo'}</button>}</div>
   </>}
  </form>
 </section>;
}

function ProofPreview({file,url}:{file?:File;url:string}){
 const [local,setLocal]=useState('');
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  if(!file)return;
  const src=URL.createObjectURL(file);setLocal(src);
  return ()=>URL.revokeObjectURL(src);
 },[file]);
 const src=file?local:url;
 if(failed)return <small>Không mở được ảnh minh chứng.</small>;
 return src?<a href={src} target="_blank" rel="noopener noreferrer" aria-label="Mở ảnh minh chứng cỡ lớn"><img src={src} loading="lazy" alt="Ảnh minh chứng hoàn thành" onError={()=>setFailed(true)}/></a>:null;
}
