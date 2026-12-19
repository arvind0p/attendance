/* Attendly Supabase adapter for the existing UUID-based schema.
   Existing public.employees and public.attendance tables are reused as-is.
   No automatic deletes are performed. */
(function(){
 const URL="https://srxvrtapavycffzcmbsp.supabase.co";
 const KEY="sb_publishable_FBQIdMnqdbKMriLxHgzULQ_-zR2GWa2";
 const EK="attendly_employees_v2",AK="attendly_attendance_v2";
 const page=document.body.dataset.page;
 const client=window.attendlySupabase||(window.supabase&&window.supabase.createClient(URL,KEY));
 window.attendlySupabase=client;
 let syncing=Promise.resolve(),readyResolve,readyReject,activeUser=null;
 window.attendlyDataReady=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject});
 const showError=err=>{
  console.error("Attendly Supabase:",err);
  const old=document.getElementById("attendlyDbError");if(old)old.remove();
  const box=document.createElement("div");box.id="attendlyDbError";
  box.style="position:fixed;z-index:99999;bottom:16px;left:16px;right:16px;padding:14px;background:#7f1d1d;color:white;border-radius:8px;font:13px Arial";
  box.textContent="Supabase error: "+(err.message||String(err));document.body.appendChild(box);
 };
 const norm=v=>String(v??"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const parse=(key,fallback)=>{try{const v=localStorage.getItem(key);return v===null?fallback:JSON.parse(v)}catch{return fallback}};
 const statusMap={P:"P",A:"A",HD:"HD",L:"L","WO":"WO",Present:"P",Absent:"A","Half Day":"HD",Leave:"L","Weekly Off":"WO"};
 function employeePayload(e){
  const code=String(e.id||e.employee_code||"").trim();
  const row={employee_code:code,full_name:String(e.name||e.full_name||"").trim(),is_active:(e.status||"Active")!=="Inactive"};
  const jd=e.joiningDate||e.joining_date;if(jd)row.joining_date=jd;
  if(e.department)row.department=e.department;
  if(e.designation)row.designation=e.designation;
  if(e.email)row.email=e.email;
  if(e.phone)row.phone=e.phone;
  return row;
 }
 async function getAdmin(){
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user)throw new Error("Admin login required.");
  const {data:profile,error:pe}=await client.from("profiles").select("role").eq("id",user.id).single();
  if(pe)throw pe;if(profile?.role!=="admin")throw new Error("This account does not have admin access.");
  activeUser=user;return user;
 }
 async function loadRemote(){
  const [{data:er,error:ee},{data:ar,error:ae}]=await Promise.all([
   client.from("employees").select("id,employee_code,full_name,joining_date,department,designation,phone,email,is_active").order("full_name"),
   client.from("attendance").select("id,employee_id,attendance_date,status,check_in,check_out,notes,marked_by")
  ]);
  if(ee)throw ee;if(ae)throw ae;
  return {er:er||[],ar:ar||[]};
 }
 async function bootstrap(){
  if(!client)throw new Error("Supabase JS client unavailable.");
  if(page==="login"){readyResolve();return;}
  try{await getAdmin();}catch(e){location.replace("login.html?next="+encodeURIComponent(location.pathname.split("/").pop()));return;}
  const legacyEmployees=parse(EK,window.ATTENDLY_SEED?.employees||[]);
  const legacyAttendance=parse(AK,{});
  let {er,ar}=await loadRemote();
  // Add only missing seed employees, keyed by the existing unique employee_code.
  const existingCodes=new Set(er.map(e=>String(e.employee_code)));
  const seed=window.ATTENDLY_SEED||{};
  const candidates=(seed.employees||[]).filter(e=>!existingCodes.has(String(e.id))).map(employeePayload).filter(e=>e.employee_code&&e.full_name);
  if(candidates.length){
   const {error}=await client.from("employees").upsert(candidates,{onConflict:"employee_code",ignoreDuplicates:true});
   if(error)throw error;
   ({er,ar}=await loadRemote());
  }
  // Migrate legacy browser attendance and repository seed history only where the database has no row yet.
  const codeToUuid=new Map(er.map(e=>[String(e.employee_code),e.id]));
  const remoteKeys=new Set(ar.map(a=>String(a.employee_id)+"|"+a.attendance_date));
  const migration=[];
  const queueRecord=(code,date,value,note=null)=>{
   const uuid=codeToUuid.get(String(code)),status=statusMap[value],key=uuid+"|"+date;
   if(!uuid||!status||remoteKeys.has(key))return;
   remoteKeys.add(key);
   migration.push({employee_id:uuid,attendance_date:date,status,notes:note,marked_by:activeUser.id});
  };
  Object.entries(legacyAttendance||{}).forEach(([date,rec])=>Object.entries(rec||{}).forEach(([code,value])=>{
   if(code==="notes")return;
   queueRecord(code,date,value,rec.notes?.[code]||null);
  }));
  (seed.december2026||[]).forEach((line,i)=>{
   const seedEmp=seed.employees?.[i];if(!seedEmp)return;
   [...String(line)].forEach((code,d)=>{
    if(code==="."||!statusMap[code])return;
    queueRecord(seedEmp.id,"2026-12-"+String(d+1).padStart(2,"0"),code);
   });
  });
  for(let i=0;i<migration.length;i+=300){
   const {error}=await client.from("attendance").upsert(migration.slice(i,i+300),{onConflict:"employee_id,attendance_date",ignoreDuplicates:true});
   if(error)throw error;
  }
  if(migration.length)({er,ar}=await loadRemote());
  const localEmployees=er.map(e=>({id:e.employee_code,name:e.full_name,serialNo:e.employee_code,joiningDate:e.joining_date||"",department:e.department||"",designation:e.designation||"",email:e.email||"",phone:e.phone||"",status:e.is_active?"Active":"Inactive",_uuid:e.id}));
  const uuidToCode=new Map(er.map(e=>[e.id,String(e.employee_code)]));
  const localAttendance={};
  ar.forEach(a=>{
   const code=uuidToCode.get(a.employee_id);if(!code)return;
   const date=String(a.attendance_date);localAttendance[date]??={};localAttendance[date][code]=a.status;
   if(a.notes){localAttendance[date].notes??={};localAttendance[date].notes[code]=a.notes;}
  });
  localStorage.setItem(EK,JSON.stringify(localEmployees));
  localStorage.setItem(AK,JSON.stringify(localAttendance));
  const nativeSet=Storage.prototype.setItem;let timer;
  Storage.prototype.setItem=function(k,v){
   nativeSet.call(this,k,v);
   if(this!==localStorage||![EK,AK].includes(k)||!window.attendlyDbReady)return;
   clearTimeout(timer);timer=setTimeout(()=>{syncing=syncing.then(syncAll).catch(showError)},500);
  };
  window.attendlyDbReady=true;
  window.attendlySyncNow=()=>{syncing=syncing.then(syncAll).catch(e=>{showError(e);throw e});return syncing;};
  readyResolve();
 }
 async function syncAll(){
  if(!window.attendlyDbReady)return;
  const localEmployees=parse(EK,[]),localAttendance=parse(AK,{});
  const payload=localEmployees.map(employeePayload).filter(e=>e.employee_code&&e.full_name);
  if(payload.length){
   const {error}=await client.from("employees").upsert(payload,{onConflict:"employee_code"});
   if(error)throw error;
  }
  const {data:er,error:ee}=await client.from("employees").select("id,employee_code");
  if(ee)throw ee;
  const codeToUuid=new Map((er||[]).map(e=>[String(e.employee_code),e.id]));
  const records=[];
  Object.entries(localAttendance||{}).forEach(([date,rec])=>Object.entries(rec||{}).forEach(([code,value])=>{
   if(code==="notes")return;
   const uuid=codeToUuid.get(String(code)),status=statusMap[value];if(!uuid||!status)return;
   records.push({employee_id:uuid,attendance_date:date,status,notes:rec.notes?.[code]||null,marked_by:activeUser?.id||null});
  }));
  for(let i=0;i<records.length;i+=300){
   const {error}=await client.from("attendance").upsert(records.slice(i,i+300),{onConflict:"employee_id,attendance_date"});
   if(error)throw error;
  }
 }
 bootstrap().catch(err=>{showError(err);readyReject(err);});
})();