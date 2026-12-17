(()=> {
const EMP_KEY="attendly_employees_v2",ATT_KEY="attendly_attendance_v2";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const seed=window.ATTENDLY_SEED||{employees:[],december2026:[]};
let employeesRaw=localStorage.getItem(EMP_KEY);let employees=employeesRaw===null?(seed.employees||[]):JSON.parse(employeesRaw||"[]");if(!Array.isArray(employees))employees=[];if(employeesRaw===null)localStorage.setItem(EMP_KEY,JSON.stringify(employees));
let attendanceRaw=localStorage.getItem(ATT_KEY);let attendance=attendanceRaw===null?{}:JSON.parse(attendanceRaw||"{}");
if(attendanceRaw===null){
 attendance={};
 (seed.december2026||[]).forEach((line,i)=>[...line].forEach((code,d)=>{
  if(!["P","A","L","W"].includes(code))return;
  const date="2026-12-"+String(d+1).padStart(2,"0");
  attendance[date]??={};
  const emp=employees[i];if(emp)attendance[date][emp.id]=code==="W"?"WO":code;
 }));
 localStorage.setItem(ATT_KEY,JSON.stringify(attendance));
}
const status=(id,date)=>{const v=attendance[date]?.[id];if(v)return v;return new Date(date+"T12:00:00").getDay()===0?"WO":""};
function clock(){const el=$("liveClock");const tick=()=>{const d=new Date();el.innerHTML="<strong>"+d.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})+"</strong><span>"+d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"2-digit",month:"long",year:"numeric"})+"</span>"};tick();setInterval(tick,1000)}
function render(){
 const val=$("monthSelect").value||"2026-12",parts=val.split("-").map(Number),y=parts[0],m=parts[1],days=new Date(y,m,0).getDate(),q=$("monthlySearch").value.trim().toLowerCase();
 const roster=[...employees].filter(e=>e.status!=="Inactive"&&[e.name,e.id,e.department].join(" ").toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:"base"}));
 $("monthTitle").textContent=new Date(y,m-1,1).toLocaleDateString("en-IN",{month:"long",year:"numeric"})+" Attendance";
 let head='<tr><th class="monthly-employee">EMPLOYEE</th>'+Array.from({length:days},(_,i)=>{const d=new Date(y,m-1,i+1),sun=d.getDay()===0;return '<th class="day-head '+(sun?"sunday-head":"")+'">'+String(i+1).padStart(2,"0")+'<small>'+d.toLocaleDateString("en-IN",{weekday:"short"})+'</small></th>'}).join("")+'<th>P</th><th>A</th><th>HD</th><th>L</th><th>WO</th></tr>';
 $("monthlyHead").innerHTML=head;
 let totals={P:0,A:0,HD:0,L:0,WO:0},monthP=0,monthA=0,monthOther=0;
 const rows=roster.map(e=>{
  let counts={P:0,A:0,HD:0,L:0,WO:0};
  const cells=Array.from({length:days},(_,i)=>{
   const date=y+"-"+String(m).padStart(2,"0")+"-"+String(i+1).padStart(2,"0"),code=status(e.id,date),safe=["P","A","HD","L","WO"].includes(code)?code:"";
   if(safe){counts[safe]++;totals[safe]++;}
   return '<td class="'+(new Date(y,m-1,i+1).getDay()===0?"sunday-cell":"")+'">'+(safe?'<i class="att-code '+safe+'">'+safe+'</i>':'<span class="no-record">·</span>')+'</td>';
  }).join("");
  monthP+=counts.P;monthA+=counts.A;monthOther+=counts.HD+counts.L;
  return '<tr><td class="monthly-employee"><strong>'+esc(e.name)+'</strong><small>'+esc(e.id)+' · Joined '+esc(e.joiningDate||"date not provided")+'</small></td>'+cells+'<td class="day-total">'+counts.P+'</td><td class="day-total">'+counts.A+'</td><td class="day-total">'+counts.HD+'</td><td class="day-total">'+counts.L+'</td><td class="day-total">'+counts.WO+'</td></tr>';
 }).join("");
 $("monthlyBody").innerHTML=rows||'<tr><td colspan="'+(days+6)+'" class="no-record">No employees found.</td></tr>';
 $("mTotal").textContent=roster.length;$("mPresent").textContent=monthP;$("mAbsent").textContent=monthA;$("mOther").textContent=monthOther;
 $("monthlyCount").textContent="Showing "+roster.length+" of "+employees.filter(e=>e.status!=="Inactive").length+" active employees";
 $("monthlySummary").textContent="P "+totals.P+" · A "+totals.A+" · HD "+totals.HD+" · L "+totals.L+" · WO "+totals.WO;
}
function exportCSV(){
 const val=$("monthSelect").value,parts=val.split("-").map(Number),y=parts[0],m=parts[1],days=new Date(y,m,0).getDate();
 const roster=[...employees].filter(e=>e.status!=="Inactive").sort((a,b)=>a.name.localeCompare(b.name));
 const rows=[["Employee Name","Employee ID","Joining Date",...Array.from({length:days},(_,i)=>y+"-"+String(m).padStart(2,"0")+"-"+String(i+1).padStart(2,"0")),"Present","Absent","Half Day","Leave","Weekly Off"]];
 roster.forEach(e=>{let c={P:0,A:0,HD:0,L:0,WO:0};const cells=Array.from({length:days},(_,i)=>{const d=y+"-"+String(m).padStart(2,"0")+"-"+String(i+1).padStart(2,"0"),v=status(e.id,d);if(c[v]!==undefined)c[v]++;return v||""});rows.push([e.name,e.id,e.joiningDate||"",...cells,c.P,c.A,c.HD,c.L,c.WO])});
 const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n"),a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="attendance-"+val+".csv";a.click();URL.revokeObjectURL(a.href);
}
$("monthSelect").addEventListener("change",render);$("monthlySearch").addEventListener("input",render);$("exportMonthly").addEventListener("click",exportCSV);if($("menuBtn"))$("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));clock();render();
})();