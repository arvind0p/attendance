 (async()=>{ await window.attendlyDataReady;
const EK="attendly_employees_v2",AK="attendly_attendance_v2",$=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const seed=window.ATTENDLY_SEED||{employees:[],december2026:[]};
let eraw=localStorage.getItem(EK),employees=eraw===null?(seed.employees||[]):JSON.parse(eraw||"[]");if(!Array.isArray(employees))employees=[];if(eraw===null)localStorage.setItem(EK,JSON.stringify(employees));
let araw=localStorage.getItem(AK),attendance=araw===null?{}:JSON.parse(araw||"{}");
// Load the register directly from Supabase using the real employee UUID relationship.
// This avoids any stale/local-cache employee-code mapping in the monthly view.
if(window.attendlySupabase){
 const client=window.attendlySupabase;
 const [{data:dbEmployees,error:empError},{data:dbAttendance,error:attError}]=await Promise.all([
  client.from("employees").select("id,employee_code,full_name,joining_date,department,designation,email,phone,is_active").order("full_name"),
  client.from("attendance").select("employee_id,attendance_date,status,notes")
 ]);
 if(empError)throw empError;if(attError)throw attError;
 const uuidToCode=new Map((dbEmployees||[]).map(e=>[String(e.id),String(e.employee_code)]));
 employees=(dbEmployees||[]).map(e=>({id:String(e.employee_code),name:e.full_name,serialNo:e.employee_code,joiningDate:e.joining_date||"",department:e.department||"",designation:e.designation||"",email:e.email||"",phone:e.phone||"",status:e.is_active?"Active":"Inactive"}));
 attendance={};
 (dbAttendance||[]).forEach(a=>{const code=uuidToCode.get(String(a.employee_id));if(!code)return;const date=String(a.attendance_date).slice(0,10);attendance[date]??={};attendance[date][code]=a.status;if(a.notes){attendance[date].notes??={};attendance[date].notes[code]=a.notes;}});
 localStorage.setItem(EK,JSON.stringify(employees));
 localStorage.setItem(AK,JSON.stringify(attendance));
}
function dedupeEmployees(){
 const unique=[],byName=new Map(),idMap=new Map();
 employees.forEach(e=>{const k=String(e.name||"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();if(!k)return;let t=byName.get(k);if(!t){t={...e};unique.push(t);byName.set(k,t)}else{["serialNo","joiningDate","department","designation","email"].forEach(f=>{if(!t[f]&&e[f])t[f]=e[f]});if(String(e.name).length>String(t.name).length)t.name=e.name;}idMap.set(e.id,t.id);});
 Object.values(attendance).forEach(rec=>{Object.entries(rec||{}).forEach(([id,v])=>{const target=idMap.get(id);if(target&&target!==id&&v&&!rec[target])rec[target]=v;});idMap.forEach((target,id)=>{if(target!==id)delete rec[id]});if(rec.notes){const n={};Object.entries(rec.notes).forEach(([id,v])=>{const target=idMap.get(id)||id;if(!(target in n))n[target]=v});rec.notes=n;}});
 employees=unique;localStorage.setItem(EK,JSON.stringify(employees));localStorage.setItem(AK,JSON.stringify(attendance));
}
dedupeEmployees();
function restoreSeedAttendance(){
 const seed=window.ATTENDLY_SEED||{},seedEmployees=Array.isArray(seed.employees)?seed.employees:[],rows=Array.isArray(seed.december2026)?seed.december2026:[];
 const byId=new Map(employees.map(e=>[String(e.id),e]));
 const byName=new Map(employees.map(e=>[String(e.name||"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim(),e]));
 let changed=false;
 rows.forEach((line,i)=>{const source=seedEmployees[i];if(!source)return;const emp=byId.get(String(source.id))||byName.get(String(source.name||"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim());if(!emp)return;[...String(line)].forEach((code,d)=>{const value=({P:"P",A:"A",L:"L",W:"WO"})[code];if(!value)return;const date="2026-12-"+String(d+1).padStart(2,"0");attendance[date]??={};if(attendance[date][emp.id]===undefined){attendance[date][emp.id]=value;changed=true;}});});
 if(changed)localStorage.setItem(AK,JSON.stringify(attendance));
}
restoreSeedAttendance();
const pad=n=>String(n).padStart(2,"0"),dateKey=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()),dateObj=s=>new Date(s+"T12:00:00");
const status=(id,d)=>attendance[d]?.[id]||(dateObj(d).getDay()===0?"WO":"");
function clock(){const el=$("liveClock"),tick=()=>{const d=new Date();el.innerHTML="<strong>"+d.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})+"</strong><span>"+d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"2-digit",month:"long",year:"numeric"})+"</span>"};tick();setInterval(tick,1000)}
function datesForView(){const mode=$("viewMode").value;if(mode==="day")return [$("singleDate").value].filter(Boolean);if(mode==="range"){let a=$("rangeStart").value,b=$("rangeEnd").value;if(!a||!b)return[];if(a>b)[a,b]=[b,a];const out=[];for(let d=dateObj(a);d<=dateObj(b);d.setDate(d.getDate()+1))out.push(dateKey(d));return out;}if(mode==="week"){const s=$("weekStart").value;if(!s)return[];const out=[];for(let d=dateObj(s),i=0;i<7;i++,d.setDate(d.getDate()+1))out.push(dateKey(d));return out;}const [y,m]=($("monthSelect").value||"2026-12").split("-").map(Number);return Array.from({length:new Date(y,m,0).getDate()},(_,i)=>y+"-"+pad(m)+"-"+pad(i+1));}
function render(){
 const dates=datesForView(),q=$("monthlySearch").value.trim().toLowerCase(),roster=employees.filter(e=>e.status!=="Inactive"&&[e.name,e.id,e.department].join(" ").toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:"base"}));
 const totals={P:0,A:0,HD:0,L:0,WO:0},daily={};const mode=$("viewMode").value;

 $("monthTitle").textContent=({month:"Monthly Attendance",week:"Weekly Attendance",range:"Attendance by Date Range",day:"Daily Attendance"})[mode];
 $("rangeDescription").textContent=dates.length?dateObj(dates[0]).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})+" to "+dateObj(dates.at(-1)).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"})+" · "+dates.length+" days":"Choose valid dates";
 $("monthlyHead").innerHTML='<tr><th class="monthly-employee">EMPLOYEE</th>'+dates.map(d=>{const dt=dateObj(d);return '<th class="day-head '+(dt.getDay()===0?"sunday-head":"")+'">'+pad(dt.getDate())+'<small>'+dt.toLocaleDateString("en-IN",{weekday:"short",month:"short"})+'</small></th>'}).join("")+'<th>P</th><th>A</th><th>HD</th><th>L</th><th>WO</th></tr>';
 roster.forEach(e=>dates.forEach(d=>{const s=status(e.id,d);if(["P","A","HD","L","WO"].includes(s)){totals[s]++;daily[d]??={P:0,A:0,HD:0,L:0,WO:0};daily[d][s]++;}}));
 const rows=roster.map(e=>{const c={P:0,A:0,HD:0,L:0,WO:0};const cells=dates.map(d=>{const v=status(e.id,d),s=["P","A","HD","L","WO"].includes(v)?v:"";if(s)c[s]++;return '<td class="'+(dateObj(d).getDay()===0?"sunday-cell":"")+'"><select class="monthly-status-edit" data-employee="'+esc(e.id)+'" data-date="'+d+'" aria-label="Attendance for '+esc(e.name)+' on '+d+'"><option value=""'+(!s?' selected':'')+'>·</option><option value="P"'+(s==="P"?' selected':'')+'>P</option><option value="A"'+(s==="A"?' selected':'')+'>A</option><option value="HD"'+(s==="HD"?' selected':'')+'>HD</option><option value="L"'+(s==="L"?' selected':'')+'>L</option><option value="WO"'+(s==="WO"?' selected':'')+'>WO</option></select></td>'}).join("");return '<tr><td class="monthly-employee"><strong>'+esc(e.name)+'</strong><small>'+esc(e.id)+' · Joined '+esc(e.joiningDate||"Not provided")+'</small></td>'+cells+'<td class="day-total">'+c.P+'</td><td class="day-total">'+c.A+'</td><td class="day-total">'+c.HD+'</td><td class="day-total">'+c.L+'</td><td class="day-total">'+c.WO+'</td></tr>';}).join("");
 const totalRow='<tr class="daily-total-row"><td class="monthly-employee"><strong>DAILY TOTAL</strong></td>'+dates.map(d=>{const x=daily[d]||{P:0,A:0};return '<td><b class="daily-present">'+x.P+'P</b><br><b class="daily-absent">'+x.A+'A</b></td>'}).join("")+'<td>'+totals.P+'</td><td>'+totals.A+'</td><td>'+totals.HD+'</td><td>'+totals.L+'</td><td>'+totals.WO+'</td></tr>';
 $("monthlyBody").innerHTML=(rows||'<tr><td colspan="'+(dates.length+6)+'">No employees found.</td></tr>')+(dates.length?totalRow:"");

 $("mTotal").textContent=roster.length;$("mPresent").textContent=totals.P;$("mAbsent").textContent=totals.A;$("mOther").textContent=totals.HD+totals.L;
 $("monthlyCount").textContent=roster.length+" active employees";$("monthlySummary").textContent=dates.length+" selected days · P "+totals.P+" · A "+totals.A+" · HD "+totals.HD+" · L "+totals.L+" · WO "+totals.WO;
}
function controls(){const m=$("viewMode").value;["monthWrap","weekWrap","rangeWrap","rangeEndWrap","dayWrap"].forEach((id,i)=>$(id).hidden=!({month:["monthWrap"],week:["weekWrap"],range:["rangeWrap","rangeEndWrap"],day:["dayWrap"]}[m]||[]).includes(id));render();}
$("monthlyBody").addEventListener("change",e=>{const control=e.target.closest(".monthly-status-edit");if(!control)return;const id=control.dataset.employee,date=control.dataset.date,code=control.value;attendance[date]??={};if(code)attendance[date][id]=code;else delete attendance[date][id];localStorage.setItem(AK,JSON.stringify(attendance));render();});
function exportCSV(){const dates=datesForView(),roster=employees.filter(e=>e.status!=="Inactive").sort((a,b)=>a.name.localeCompare(b.name));const rows=[["Employee Name","Employee ID","Joining Date",...dates,"Present","Absent","Half Day","Leave","Weekly Off"]];roster.forEach(e=>{const c={P:0,A:0,HD:0,L:0,WO:0},vals=dates.map(d=>{const v=status(e.id,d);if(c[v]!==undefined)c[v]++;return v});rows.push([e.name,e.id,e.joiningDate||"",...vals,c.P,c.A,c.HD,c.L,c.WO]);});const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n"),a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download="attendance-"+dates[0]+"-to-"+dates.at(-1)+".csv";a.click();URL.revokeObjectURL(a.href);}
["viewMode","monthSelect","weekStart","rangeStart","rangeEnd","singleDate"].forEach(id=>$(id).addEventListener("change",id==="viewMode"?controls:render));$("monthlySearch").addEventListener("input",render);$("exportMonthly").addEventListener("click",exportCSV);if($("menuBtn"))$("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));clock();controls();
})();