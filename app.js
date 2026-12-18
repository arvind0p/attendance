 (async()=>{ await window.attendlyDataReady;
const K_EMP="attendly_employees_v2",K_ATT="attendly_attendance_v2";
const $=id=>document.getElementById(id);
const load=(k,f)=>{try{const v=localStorage.getItem(k);return v!==null?JSON.parse(v):f()}catch{return f()}};
const seed=()=>{const s=window.ATTENDLY_SEED||{employees:[],december2026:[]};const att={};s.december2026.forEach((str,i)=>[...str].forEach((code,d)=>{if("PALW".includes(code)&&code!=="."){const date="2026-12-"+String(d+1).padStart(2,"0");att[date]??={};att[date][s.employees[i].id]=code==="W"?"WO":code;}}));return {employees:s.employees,attendance:att}};
let initial=seed(),employees=load(K_EMP,()=>initial.employees),attendance=load(K_ATT,()=>initial.attendance);
const identityText=v=>String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const serialText=v=>{if(v===null||v===undefined||String(v).trim()==="")return "";const n=Number(v);return Number.isFinite(n)?String(n):String(v).trim()};
const nameCompatible=(a,b)=>{const x=identityText(a),y=identityText(b);return x===y||x.startsWith(y+" ")||y.startsWith(x+" ")};
function isInvalidEmployeeRow(emp){
 const n=identityText(emp.name);
 return !n || /^(attendance codes?|attendance percentages?.*|total|grand total|employee name|date|month|select status.*|notes?:?|instructions?:?)$/.test(n)
   || /attendance codes?|attendance percentages|exclude weekly off|blank dates|select status in each date column/.test(n)
   || !/[a-z]/.test(n);
}
function normalizeEmployeeRoster(){
 const unique=[],idMap=new Map(),byName=new Map();
 employees.forEach(emp=>{
  if(isInvalidEmployeeRow(emp))return;
  const key=identityText(emp.name);
  if(!key)return;
  let target=byName.get(key);
  if(!target){target={...emp};unique.push(target);byName.set(key,target);}
  else{
   ["serialNo","joiningDate","department","designation","email"].forEach(k=>{if(!target[k]&&emp[k])target[k]=emp[k]});
   if(String(emp.name||"").length>String(target.name||"").length)target.name=emp.name;
   if(target.status!=="Active"&&emp.status==="Active")target.status="Active";
  }
  idMap.set(emp.id,target.id);
 });
 Object.values(attendance).forEach(rec=>{
  Object.entries(rec||{}).forEach(([id,value])=>{
   if(id==="notes"||!value)return;
   const canonical=idMap.get(id);
   if(canonical&&canonical!==id&&!rec[canonical])rec[canonical]=value;
  });
  idMap.forEach((canonical,id)=>{if(canonical!==id)delete rec[id]});
  if(rec.notes&&typeof rec.notes==="object"){
   const notes={};
   Object.entries(rec.notes).forEach(([id,value])=>{const canonical=idMap.get(id)||id;if(!(canonical in notes))notes[canonical]=value;});
   rec.notes=notes;
  }
 });
 employees=unique;
 localStorage.setItem(K_EMP,JSON.stringify(employees));
 localStorage.setItem(K_ATT,JSON.stringify(attendance));
}
normalizeEmployeeRoster();
const save=()=>{localStorage.setItem(K_EMP,JSON.stringify(employees));localStorage.setItem(K_ATT,JSON.stringify(attendance))};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
const toast=m=>{const t=$("toast");if(!t)return;t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2300)};
const statusLabel=s=>({P:"Present",A:"Absent",L:"Leave",WO:"Weekly Off"}[s]||"—");
function startClock(){const el=$("liveClock");if(!el)return;const tick=()=>{const now=new Date();el.innerHTML='<strong>'+now.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})+'</strong><span>'+now.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"2-digit",month:"long",year:"numeric"})+'</span>'};tick();setInterval(tick,1000)}
function localDateKey(d=new Date()){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);const o={};parts.forEach(p=>o[p.type]=p.value);return o.year+"-"+o.month+"-"+o.day}
function saveXlsx(wb,name){XLSX.writeFile(wb,name)}
function importEmployeeWorkbook(file,afterImport){
 const reader=new FileReader();
 reader.onload=e=>{try{
  const wb=XLSX.read(e.target.result,{type:"array",cellDates:true});
  const norm=v=>String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const compatible=(a,b)=>{const x=norm(a),y=norm(b);return x===y||x.startsWith(y+" ")||y.startsWith(x+" ");};
  const serialOf=v=>{if(v===null||v===undefined||String(v).trim()==="")return "";const n=Number(v);return Number.isFinite(n)?String(n):String(v).trim();};
  // Collapse duplicates already created by earlier imports. Serial number + compatible name
  // is the stable identity; name-only match is used when a serial is absent.
  let clean=[],oldToNew=new Map();
  employees.forEach(emp=>{
   const serial=serialOf(emp.serialNo),name=norm(emp.name);
   let found=clean.find(x=>serial&&serialOf(x.serialNo)===serial&&compatible(x.name,emp.name));
   if(!found)found=clean.find(x=>compatible(x.name,emp.name)&&(!serial||!serialOf(x.serialNo)));
   if(!found){found={...emp};clean.push(found);}
   else{
    if(String(emp.name||"").length>String(found.name||"").length)found.name=emp.name;
    ["joiningDate","department","designation","email"].forEach(k=>{if(!found[k]&&emp[k])found[k]=emp[k]});
    if(found.status!=="Inactive"&&emp.status==="Inactive")found.status="Inactive";
   }
   oldToNew.set(emp.id,found.id);
  });
  // Merge any historic attendance attached to duplicate employee IDs into the canonical ID.
  Object.keys(attendance).forEach(date=>{
   const rec=attendance[date]||{};
   Object.entries(rec).forEach(([id,value])=>{
    if(id==="notes")return;
    const canonical=oldToNew.get(id);
    if(canonical&&canonical!==id&&!rec[canonical]&&value)rec[canonical]=value;
   });
   oldToNew.forEach((canonical,id)=>{if(canonical!==id)delete rec[id]});
  });
  employees=clean;
  const importedByKey=new Map(),newAttendance={};let importedCount=0,attendanceCount=0;
  wb.SheetNames.forEach(sheetName=>{
   const rows=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:""});
   const hi=rows.findIndex(row=>row.some(v=>/^employee name$/i.test(String(v??"").trim())));
   if(hi<0)return;
   const headers=rows[hi].map(v=>String(v??"").replace(/\s+/g," ").trim().toLowerCase());
   const ix={name:headers.findIndex(v=>v==="employee name"||v==="name"),serial:headers.findIndex(v=>/^s\.?\s*no\.?$/.test(v)||/serial/.test(v)),joining:(headers.findIndex(v=>/joining/.test(v))>=0?headers.findIndex(v=>/joining/.test(v)):(/joining/i.test(String((rows[hi-1]||[])[2]||""))?2:-1)),department:headers.findIndex(v=>/department/.test(v)),designation:headers.findIndex(v=>/designation/.test(v)),email:headers.findIndex(v=>/email/.test(v)),status:headers.findIndex(v=>/^status$/.test(v))};
   if(ix.name<0)return;
   const monthMatch=sheetName.match(/(january|february|march|april|may|june|july|august|september|october|november|december)[^0-9]*(20\d{2})/i);
   if(!monthMatch)return;
   const monthNum=new Date(Date.parse(monthMatch[1]+" 1, 2000")).getMonth()+1,year=Number(monthMatch[2]);
   const dateCols=headers.map((v,i)=>({i,v})).filter(x=>x.v.includes("attendance"));
   for(let ri=hi+1;ri<rows.length;ri++){
    const row=rows[ri],name=String(row[ix.name]??"").trim();
    const serial=ix.serial>=0?serialOf(row[ix.serial]):"";
    // Import only real employee rows: positive numeric serial + plausible name.
    // This skips attendance legends, explanatory notes, totals and worksheet footers.
    if(!name||!serial||!/^\d+(?:\.0+)?$/.test(serial)||Number(serial)<=0)continue;
    if(/attendance|percentage|weekly off|blank dates|total|instructions|select status|employee name/i.test(name))continue;
    let emp=employees.find(x=>serial&&serialOf(x.serialNo)===serial&&compatible(x.name,name));
    if(!emp){const matches=employees.filter(x=>compatible(x.name,name));if(matches.length===1)emp=matches[0];}if(!emp)emp=employees.find(x=>norm(x.name)===norm(name));
    const key=serial?"S:"+serial+"|"+(emp?norm(emp.name):norm(name)):"N:"+norm(name);
    emp=emp||importedByKey.get(key);
    if(!emp){
     const numericIds=employees.map(x=>Number(String(x.id||"").replace(/\D/g,""))||0);
     emp={id:"EMP"+String(Math.max(0,...numericIds)+1).padStart(3,"0"),name,serialNo:serial,joiningDate:"",department:"",designation:"",email:"",status:"Active"};
     employees.push(emp);importedByKey.set(key,emp);importedCount++;
    }else importedByKey.set(key,emp);
    if(name.length>String(emp.name||"").length)emp.name=name;
    if(serial&&!emp.serialNo)emp.serialNo=serial;
    let jd=ix.joining>=0?row[ix.joining]:"";
    if(jd instanceof Date)jd=jd.toISOString().slice(0,10);
    else if(typeof jd==="number"&&jd>20000){const d=XLSX.SSF.parse_date_code(jd);jd=d?d.y+"-"+String(d.m).padStart(2,"0")+"-"+String(d.d).padStart(2,"0"):"";}
    if(jd&&jd!=="-")emp.joiningDate=jd;
    ["department","designation","email"].forEach(k=>{if(ix[k]>=0&&row[ix[k]])emp[k]=String(row[ix[k]]).trim()});
    if(ix.status>=0&&row[ix.status])emp.status=String(row[ix.status]).trim();
    dateCols.forEach(col=>{
     const header=col.v,match=header.match(/attendance\s*(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)/i);
     const day=match?Number(match[1]):null;if(!day||day>31)return;
     const raw=String(row[col.i]??"").trim().toUpperCase();
     const code=({"P":"P","A":"A","L":"L","WO":"WO","HD":"HD","H/D":"HD","HALF DAY":"HD"})[raw];
     if(!code)return;
     const date=year+"-"+String(monthNum).padStart(2,"0")+"-"+String(day).padStart(2,"0");
     newAttendance[date]??={};newAttendance[date][emp.id]=code;attendanceCount++;
    });
   }
  });
  employees.sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:"base"}));
  Object.entries(newAttendance).forEach(([date,records])=>{attendance[date]??={};Object.assign(attendance[date],records)});
  save();if(afterImport)afterImport();
  toast("Import complete: "+employees.length+" unique employees, "+attendanceCount+" attendance entries. Duplicate employee rows merged.");
 }catch(err){alert("Excel import failed: "+err.message)}};
 reader.readAsArrayBuffer(file);
}
function exportCSV(rows,name){const csv=rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));a.download=name;a.click();URL.revokeObjectURL(a.href)}
function dashboard(){
startClock();
$("todayLabel").textContent=new Date().toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
const search=$("employeeSearch"), month=$("monthPicker");
function renderEmployees(){const q=search.value.toLowerCase();const list=employees.filter(e=>(e.name+" "+e.id+" "+e.department+" "+e.designation).toLowerCase().includes(q));$("employeeRows").innerHTML=list.map(e=>'<tr><td>'+esc(e.serialNo||employees.indexOf(e)+1)+'</td><td><div class="employee-cell"><div class="mini-avatar">'+initials(e.name)+'</div><div><strong>'+esc(e.name)+'</strong><small>'+esc(e.email||"Email not provided")+'</small></div></div></td><td>'+esc(e.id)+'</td><td>'+esc(e.joiningDate||"Not provided")+'</td><td>'+esc(e.department||"Not provided")+'</td><td>'+esc(e.designation||"Not provided")+'</td><td>'+esc(e.email||"Not provided")+'</td><td><span class="status '+(e.status==="Active"?"active":"inactive")+'">'+esc(e.status)+'</span></td></tr>').join("");$("employeeCount").textContent="Showing "+list.length+" of "+employees.length+" employees";$("totalEmployees").textContent=employees.length}
function renderAttendance(){const [y,m]=month.value.split("-").map(Number),days=new Date(y,m,0).getDate(),dayInfo=Array.from({length:days},(_,i)=>{const d=new Date(y,m-1,i+1);return {day:i+1,weekday:d.getDay(),label:d.toLocaleDateString("en-IN",{weekday:"short"})}}),head='<tr><th class="sticky-name">EMPLOYEE</th>'+dayInfo.map(d=>'<th class="'+(d.weekday===0?"sunday-col":"")+'"><span>'+String(d.day).padStart(2,"0")+'</span><small>'+d.label+'</small>'+(d.weekday===0?'<em>Weekly Off</em>':'')+'</th>').join("")+'<th>P</th><th>A</th><th>L</th><th>WO</th></tr>';$("attendanceHead").innerHTML=head;const roster=(y===2027&&window.ATTENDLY_SEED.futureRoster)?window.ATTENDLY_SEED.futureRoster:employees;const rows=roster.map(e=>{let c={P:0,A:0,L:0,WO:0};let cells=Array.from({length:days},(_,i)=>{const dateKey=y+"-"+String(m).padStart(2,"0")+"-"+String(i+1).padStart(2,"0"),saved=attendance[dateKey]?.[e.id],code=saved||(new Date(y,m-1,i+1).getDay()===0?"WO":"");if(c[code]!==undefined)c[code]++;return '<td class="'+(new Date(y,m-1,i+1).getDay()===0?"sunday-cell":"")+'"><span class="att-code '+(code||"blank")+'">'+(code||"·")+'</span></td>'}).join("");return '<tr><td class="sticky-name"><strong>'+esc(e.name)+'</strong><small>'+esc(e.id)+'</small></td>'+cells+'<td>'+c.P+'</td><td>'+c.A+'</td><td>'+c.L+'</td><td>'+c.WO+'</td></tr>'}).join("");$("attendanceBody").innerHTML=rows;$("attendanceSummary").textContent=y===2026&&m===12?"Imported historical attendance from December 2026 workbook.":"No historical attendance supplied for this month yet. Sundays are automatically marked Weekly Off (WO)."}
function updateCards(){const key=localDateKey(),rec=attendance[key]||{},vals=Object.values(rec).filter(x=>["P","A","L","WO"].includes(x)),p=vals.filter(x=>x==="P").length,a=vals.filter(x=>x==="A").length,l=vals.filter(x=>x==="L").length,off=vals.filter(x=>x==="WO").length,active=employees.filter(e=>e.status!=="Inactive").length,other=Math.max(0,active-p-a-l-off),total=Math.max(active,p+a+l+off),rate=total?Math.round(p/total*100):0;$("presentToday").textContent=p;$("absentToday").textContent=a;$("leaveToday").textContent=l;$("legendPresent").textContent=p;$("legendAbsent").textContent=a;$("legendLeave").textContent=l;$("legendOther").textContent=other+off;$("attendancePercent").textContent=rate+"%";$("attendanceDonut").style.background="conic-gradient(var(--green) "+(total?p/total*360:0)+"deg,var(--red) "+(total?(p+a)/total*360:0)+"deg,var(--amber) "+(total?(p+a+l)/total*360:0)+"deg,#edf1f5 0deg)";$("todayLabel").textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const k=localDateKey(d),r=attendance[k]||{};return {label:d.toLocaleDateString("en-IN",{weekday:"short"}),p:Object.values(r).filter(v=>v==="P").length,a:Object.values(r).filter(v=>v==="A").length}});const max=Math.max(1,...days.flatMap(x=>[x.p,x.a]));$("weeklyTrend").innerHTML=days.map(x=>'<div class="trend-day"><div class="bar-pair"><span class="trend-bar present-bar" style="height:'+Math.max(3,x.p/max*100)+'%" title="Present: '+x.p+'"></span><span class="trend-bar absent-bar" style="height:'+Math.max(3,x.a/max*100)+'%" title="Absent: '+x.a+'"></span></div><small>'+x.label+'</small></div>').join("")}
search.addEventListener("input",renderEmployees);month.addEventListener("change",renderAttendance);
$("exportAttendance").addEventListener("click",()=>{const [y,m]=month.value.split("-").map(Number),days=new Date(y,m,0).getDate(),roster=(y===2027&&window.ATTENDLY_SEED.futureRoster)?window.ATTENDLY_SEED.futureRoster:employees;const rows=[["Employee ID","Employee Name",...Array.from({length:days},(_,i)=>{const d=new Date(y,m-1,i+1);return localDateKey(d)+" "+d.toLocaleDateString("en-IN",{weekday:"short"})}),"Present","Absent","Leave","Weekly Off"]];roster.forEach(e=>{let c={P:0,A:0,L:0,WO:0};const dayvals=Array.from({length:days},(_,i)=>{const dateKey=y+"-"+String(m).padStart(2,"0")+"-"+String(i+1).padStart(2,"0"),saved=attendance[dateKey]?.[e.id],v=saved||(new Date(y,m-1,i+1).getDay()===0?"WO":"");if(c[v]!==undefined)c[v]++;return v});rows.push([e.id,e.name,...dayvals,c.P,c.A,c.L,c.WO])});const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Attendance "+month.value);saveXlsx(wb,"attendance-"+month.value+".xlsx")});
$("importAttendanceBtn").addEventListener("click",()=>$("importAttendanceFile").click());$("importAttendanceFile").addEventListener("change",e=>{if(e.target.files[0])importEmployeeWorkbook(e.target.files[0],()=>{renderEmployees();renderAttendance()});e.target.value=""});
renderEmployees();renderAttendance();updateCards();
}
function admin(){
startClock();
const clearBtn=$("clearAllData");
if(clearBtn)clearBtn.addEventListener("click",()=>{
 if(!confirm("This will permanently clear ALL employee records and ALL attendance history from this browser. Export a backup first if needed. Continue?"))return;
 if(!confirm("Final confirmation: clear the complete employee list and attendance history now?"))return;
 employees=[];attendance={};localStorage.setItem(K_EMP,"[]");localStorage.setItem(K_ATT,"{}");
 render();toast("All employee records and attendance history cleared. You can now import the clean workbook.");
});
const modal=$("employeeModal"),form=$("employeeForm");
function render(){const q=$("adminSearch").value.toLowerCase(),list=employees.filter(e=>(e.name+" "+e.id+" "+e.department).toLowerCase().includes(q));$("adminRows").innerHTML=list.map(e=>'<tr><td>'+esc(e.serialNo||employees.indexOf(e)+1)+'</td><td><div class="employee-cell"><div class="mini-avatar">'+initials(e.name)+'</div><strong>'+esc(e.name)+'</strong></div></td><td>'+esc(e.id)+'</td><td>'+esc(e.joiningDate||"—")+'</td><td>'+esc(e.department||"—")+'</td><td>'+esc(e.designation||"—")+'</td><td>'+esc(e.email||"—")+'</td><td><span class="status '+(e.status==="Active"?"active":"inactive")+'">'+esc(e.status)+'</span></td><td><div class="row-actions"><button class="row-select" data-edit="'+esc(e.id)+'">Edit</button><button class="row-select danger" data-delete="'+esc(e.id)+'">Delete</button></div></td></tr>').join("");$("adminTotal").textContent=employees.length;$("adminActive").textContent=employees.filter(e=>e.status==="Active").length;$("adminInactive").textContent=employees.filter(e=>e.status!=="Active").length;$("adminMissing").textContent=employees.filter(e=>!e.department||!e.designation).length;$("adminCount").textContent="Showing "+list.length+" of "+employees.length+" employee records"}
function open(emp){form.reset();form.elements.id.value=emp?.id||"";$("modalTitle").textContent=emp?"Edit Employee":"Add Employee";if(emp)Object.keys(emp).forEach(k=>{if(form.elements[k])form.elements[k].value=emp[k]??""});modal.showModal()}
$("addEmployee").addEventListener("click",()=>open());$("closeModal").addEventListener("click",()=>modal.close());$("cancelModal").addEventListener("click",()=>modal.close());$("adminSearch").addEventListener("input",render);
form.addEventListener("submit",e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form));const id=d.id||"EMP"+String(Math.max(0,...employees.map(x=>Number(x.id.replace(/\D/g,""))||0))+1).padStart(3,"0");const obj={...d,id,serialNo:d.serialNo||String(employees.length+1),name:d.name.trim(),status:d.status||"Active"};if(d.id){employees=employees.map(x=>x.id===d.id?obj:x)}else{if(employees.some(x=>x.name.toLowerCase()===obj.name.toLowerCase())){toast("An employee with this name already exists. Check before adding.");return}employees.push(obj)}save();modal.close();render();toast(d.id?"Employee details updated.":"Employee added successfully.")});
$("adminRows").addEventListener("click",e=>{const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");if(edit){const emp=employees.find(x=>x.id===edit.dataset.edit);open(emp)}if(del){const id=del.dataset.delete,emp=employees.find(x=>x.id===id);if(confirm("Delete "+emp.name+"? This also removes their saved attendance entries.")){employees=employees.filter(x=>x.id!==id);Object.keys(attendance).forEach(day=>{delete attendance[day][id]});save();render();toast("Employee deleted.")}}});
$("exportEmployees").addEventListener("click",()=>{const rows=[["S. No.","Employee ID","Employee Name","Joining Date","Department","Designation","Email","Status"],...employees.map((e,i)=>[e.serialNo||i+1,e.id,e.name,e.joiningDate,e.department,e.designation,e.email,e.status])];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Employees");saveXlsx(wb,"employee-directory.xlsx")});
$("importEmployeesBtn").addEventListener("click",()=>$("importEmployeesFile").click());$("importEmployeesFile").addEventListener("change",e=>{if(e.target.files[0])importEmployeeWorkbook(e.target.files[0],render);e.target.value=""});
render();
}
if($("menuBtn"))$("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
if(document.body.dataset.page==="admin")admin();else if(document.body.dataset.page==="dashboard")dashboard();
})();