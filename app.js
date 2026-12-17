const employees = [];
const attendance = {};
const $ = (id) => document.getElementById(id);
const today = new Date();
const dateKey = (d) => d.toISOString().slice(0,10);
$("todayLabel").textContent = today.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
$("attendanceDate").value = dateKey(today);

function initials(name){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}
function currentStatus(id,date=$("attendanceDate").value){return attendance[date]?.[id]||"Absent"}
function render(){
  const q=$("searchInput").value.toLowerCase(), dept=$("departmentFilter").value;
  const filtered=employees.filter(e=>(e.name+" "+e.employeeId+" "+e.department).toLowerCase().includes(q)&&(!dept||e.department===dept));
  $("totalEmployees").textContent=employees.length;
  const statuses=employees.map(e=>currentStatus(e.employeeId));
  const p=statuses.filter(x=>x==="Present").length,l=statuses.filter(x=>x==="Leave").length,a=employees.length-p-l;
  $("presentToday").textContent=p;$("absentToday").textContent=a;$("onLeaveToday").textContent=l;
  $("legendPresent").textContent=p;$("legendAbsent").textContent=a;$("legendLeave").textContent=l;
  const pct=employees.length?Math.round(p/employees.length*100):0;
  $("attendancePercent").textContent=pct+"%";
  document.querySelector(".donut").style.background=`conic-gradient(var(--green) ${pct*3.6}deg,#edf1f5 ${pct*3.6}deg 360deg)`;
  $("employeeRows").innerHTML=filtered.length?filtered.map(e=>`<tr><td><div class="employee-cell"><div class="mini-avatar">${initials(e.name)}</div><div><strong>${escapeHTML(e.name)}</strong><small>${escapeHTML(e.email||"No email added")}</small></div></div></td><td>${escapeHTML(e.employeeId)}</td><td>${escapeHTML(e.department)}</td><td>${escapeHTML(e.designation)}</td><td><span class="status active">Active</span></td><td><button class="row-select" onclick="removeEmployee('${escapeHTML(e.employeeId)}')">Remove</button></td></tr>`).join(""):`<tr class="empty-row"><td colspan="6">${employees.length?"No matching employees.":"No employee records yet. Add your first employee to get started."}</td></tr>`;
  $("recordCount").textContent=`Showing ${filtered.length} of ${employees.length} employees`;
  const departments=[...new Set(employees.map(e=>e.department))].sort();
  const old=$("departmentFilter").value;
  $("departmentFilter").innerHTML='<option value="">All departments</option>'+departments.map(d=>`<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`).join("");
  $("departmentFilter").value=departments.includes(old)?old:"";
  renderAttendance();
}
function renderAttendance(){
  $("attendanceRows").innerHTML=employees.length?employees.map(e=>`<tr><td><div class="employee-cell"><div class="mini-avatar">${initials(e.name)}</div><strong>${escapeHTML(e.name)}</strong></div></td><td>${escapeHTML(e.department)}</td><td><select class="row-select status-select" data-id="${escapeHTML(e.employeeId)}"><option ${currentStatus(e.employeeId)==="Present"?"selected":""}>Present</option><option ${currentStatus(e.employeeId)==="Absent"?"selected":""}>Absent</option><option ${currentStatus(e.employeeId)==="Half Day"?"selected":""}>Half Day</option><option ${currentStatus(e.employeeId)==="Leave"?"selected":""}>Leave</option><option ${currentStatus(e.employeeId)==="Weekly Off"?"selected":""}>Weekly Off</option></select></td><td><input class="note-input" data-note="${escapeHTML(e.employeeId)}" placeholder="Optional note" value="${escapeHTML(attendance[$("attendanceDate").value]?.notes?.[e.employeeId]||"")}"></td></tr>`).join(""):'<tr class="empty-row"><td colspan="4">Add employees to start recording attendance.</td></tr>';
}
function openDialog(){$("employeeDialog").showModal()}
$("addEmployeeTop").addEventListener("click",openDialog);$("addEmployeeQuick").addEventListener("click",openDialog);
$("closeDialog").addEventListener("click",()=>$("employeeDialog").close());$("cancelDialog").addEventListener("click",()=>$("employeeDialog").close());
$("employeeForm").addEventListener("submit",e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());
  data.name=data.name.trim();data.employeeId=data.employeeId.trim().toUpperCase();data.department=data.department.trim();data.designation=data.designation.trim();
  if(employees.some(x=>x.employeeId.toLowerCase()===data.employeeId.toLowerCase())){toast("This Employee ID already exists.");return}
  employees.push(data);e.currentTarget.reset();$("employeeDialog").close();render();toast("Employee record added.");
});
window.removeEmployee=(id)=>{if(confirm("Remove this employee record?")){const i=employees.findIndex(e=>e.employeeId===id);if(i>=0)employees.splice(i,1);render();toast("Employee removed.")}};
$("searchInput").addEventListener("input",render);$("departmentFilter").addEventListener("change",render);
$("attendanceDate").addEventListener("change",renderAttendance);
$("saveAttendance").addEventListener("click",()=>{
  const date=$("attendanceDate").value;if(!date){toast("Please select a date.");return}
  attendance[date] ||= {};attendance[date].notes ||= {};
  document.querySelectorAll(".status-select").forEach(s=>attendance[date][s.dataset.id]=s.value);
  document.querySelectorAll("[data-note]").forEach(n=>attendance[date].notes[n.dataset.note]=n.value);
  render();toast("Attendance saved in this browser.");
});
$("exportBtn").addEventListener("click",()=>{
  if(!employees.length){toast("No employee records to export.");return}
  const rows=[["Name","Employee ID","Department","Designation","Email"],...employees.map(e=>[e.name,e.employeeId,e.department,e.designation,e.email||""])];
  const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="employee-directory.csv";a.click();URL.revokeObjectURL(url);
});
$("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
document.querySelectorAll(".nav-link").forEach(a=>a.addEventListener("click",()=>{$("sidebar").classList.remove("open");document.querySelectorAll(".nav-link").forEach(x=>x.classList.remove("active"));a.classList.add("active")}));
render();
