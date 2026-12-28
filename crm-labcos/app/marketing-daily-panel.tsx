'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {CalendarDays,Clock3,ExternalLink,ListChecks,Plus,Save,Timer,Trash2} from 'lucide-react';
import {dailyDuration,dailyProofUrl,dailyToday,dailyTotals,emptyDailyTask,type DailyReport,type DailyTask} from './marketing-daily-model';
import styles from './marketing-daily.module.css';

export default function MarketingDailyPanel(){
 const [date,setDate]=useState(dailyToday);
 const [report,setReport]=useState<DailyReport|null>(null);
 const [person,setPerson]=useState('');
 const [canEdit,setCanEdit]=useState(false);
 const [busy,setBusy]=useState(true);
 const [dirty,setDirty]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setError('');setNotice('');setReport(null);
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
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!report||busy||!canEdit||!dirty)return;
  setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/marketing-daily-report',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Chưa lưu được báo cáo.');
   setReport(result.report);setDirty(false);setNotice('Đã lưu báo cáo.');
  }catch(e){setError(e instanceof Error?e.message:'Chưa lưu được báo cáo.');}
  finally{setBusy(false);}
 }
 return <section className={styles.page}>
  <div className={styles.hero}><div><p className="eyebrow">MARKETING / DAILY REPORT</p><h1>Daily Report</h1><p>Ghi lại công việc trong ngày, thời gian thực tế và minh chứng hoàn thành.</p></div><span className={styles.badge}>{dirty?'Chưa lưu':report?.revision?'Đã lưu':'Bản nháp'}</span></div>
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
     <article><ListChecks size={18}/><span>Task trong ngày</span><strong>{report.tasks.length}</strong><small>{totals.done} đã hoàn thành</small></article>
     <article><Timer size={18}/><span>Tổng thời gian đã dùng</span><strong>{dailyDuration(totals.total)}</strong><small>Task hoàn thành: {dailyDuration(totals.completedMinutes)}</small></article>
     <article><Clock3 size={18}/><span>Thời gian còn lại</span><strong>{dailyDuration(totals.remaining)}</strong><small>{totals.overtime?'Vượt quỹ '+dailyDuration(totals.overtime):'Quỹ thời gian trừ tổng phút đã dùng'}</small></article>
    </div>
    <div className={styles.list}>
     <div className={styles.listHead}><div><h2>Danh sách công việc</h2><p>Nhập thời gian theo phút. Minh chứng có thể là link hoặc ghi chú ngắn.</p></div>{canEdit&&<button className="button outline" type="button" disabled={busy||report.tasks.length>=60} onClick={()=>change(old=>({...old,tasks:[...old.tasks,emptyDailyTask()]}))}><Plus size={16}/> Thêm task</button>}</div>
     {report.tasks.length===0?<p className={styles.empty}>Chưa có task cho ngày này.{canEdit?' Bấm “Thêm task” để bắt đầu.':''}</p>:report.tasks.map((row,i)=>{
      const link=dailyProofUrl(row.proof);
      return <fieldset className={styles.task} key={i} disabled={!canEdit||busy}>
       <legend>Task {i+1}</legend>
       <label className={styles.name}>Tên công việc<input value={row.name} required maxLength={250} placeholder="VD: Viết caption cho bài gia công OEM" onChange={e=>task(i,{name:e.target.value})}/></label>
       <label>Số phút thực tế<input type="number" min={0} max={1440} step={1} required value={row.minutes} onChange={e=>task(i,{minutes:Number(e.target.value)})}/></label>
       <label>AI hỗ trợ<select value={row.ai?'yes':'no'} onChange={e=>task(i,{ai:e.target.value==='yes'})}><option value="no">Không</option><option value="yes">Có</option></select></label>
       <label>Công cụ sử dụng<input value={row.tools} maxLength={250} placeholder="VD: ChatGPT, Canva, Sheets" onChange={e=>task(i,{tools:e.target.value})}/></label>
       <label className={styles.proof}>Minh chứng hoàn thành<input value={row.proof} maxLength={2000} placeholder="Dán link hoặc nhập ghi chú" onChange={e=>task(i,{proof:e.target.value})}/></label>
       <div className={styles.actions}><label><input type="checkbox" checked={row.done} onChange={e=>task(i,{done:e.target.checked})}/> Hoàn thành</label>{link&&<a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> Mở minh chứng</a>}{canEdit&&<button type="button" className={styles.remove} aria-label={'Xóa task '+(i+1)} onClick={()=>change(old=>({...old,tasks:old.tasks.filter((_,j)=>i!==j)}))}><Trash2 size={16}/></button>}</div>
      </fieldset>;
     })}
    </div>
    <div className={styles.footer}><small>Lưu riêng theo tài khoản và ngày báo cáo.</small>{canEdit&&<button className="button primary" disabled={busy||!dirty} type="submit"><Save size={16}/> {busy?'Đang lưu…':'Lưu báo cáo'}</button>}</div>
   </>}
  </form>
 </section>;
}
