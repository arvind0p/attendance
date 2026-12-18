/* Attendly central Supabase data adapter. Local Storage is a UI cache only. */
(function(){
 const URL="https://srxvrtapavycffzcmbsp.supabase.co";
 const KEY="sb_publishable_FBQIdMnqdbKMriLxHgzULQ_-zR2GWa2";
 const EK="attendly_employees_v2",AK="attendly_attendance_v2";
 const page=document.body.dataset.page;
 const client=window.attendlySupabase||(window.supabase&&window.supabase.createClient(URL,KEY));
 window.attendlySupabase=client;
 let syncing=Promise.resolve(),readyResolve,readyReject;
 window.attendlyDataReady=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject});
 const fail=err=>{console.error("Attendly Supabase:",err);const box=document.createElement("div");box.style="position:fixed;z-index:9999;bottom:16px;left:16px;right:16px;padding:14px;background:#7f1d1d;color:white;border-radius:8px;font:13px Arial";box.textContent="Database connection failed: "+(err.message||err);document.body.appendChild(box);readyReject(err)};
 const normEmployee=e=>({employee_id:String(e.id),serial_no:e.serialNo==null?null:String(e.serialNo),name:e.name,joining_date:e.joiningDate||null,department:e.department||null,designation:e.designation||null,email:e.email||null,status:e.status||"Active"});
 async function bootstrap(){
  if(!client)throw new Error("Supabase JS client unavailable.");
  if(page==="login"){readyResolve();return}
  const {data:{user},error:authErr}=await client.auth.getUser();
  if(authErr||!user){location.replace("login.html?next="+encodeURIComponent(location.pathname.split("/").pop()));return}
  const {data:profile,error:profileErr}=await client.from("profiles").select("role").eq("id",user.id).single();
  if(profileErr||profile?.role!=="admin"){await client.auth.signOut();location.replace("login.html");return}
  let [{data:remoteEmployees,error:eErr},{data:remoteAttendance,error:aErr}]=await Promise.all([
   client.from("employees").select("*").order("name"),
   client.from("attendance").select("*")
  ]);
  if(eErr)throw eErr;if(aErr)throw aErr;
  if(!remoteEmployees.length){
   const seed=window.ATTENDLY_SEED||{};
   const roster=(seed.employees||[]).map(normEmployee);
   if(roster.length){const {error}=await client.from("employees").upsert(roster,{onConflict:"employee_id"});if(error)throw error;}
   const hist=[];
   (seed.december2026||[]).forEach((line,i)=>{const emp=seed.employees?.[i];if(!emp)return;[...line].forEach((c,d)=>{const status=({P:"P",A:"A",L:"L",W:"WO"})[c];if(status)hist.push({employee_id:emp.id,work_date:"2026-12-"+String(d+1).padStart(2,"0"),status});});});
   for(let i=0;i<hist.length;i+=500){const {error}=await client.from("attendance").upsert(hist.slice(i,i+500),{onConflict:"employee_id,work_date"});if(error)throw error;}
   const {data:re,error:reErr}=await client.from("employees").select("*").order("name");if(reErr)throw reErr;remoteEmployees=re;
   const {data:ra,error:raErr}=await client.from("attendance").select("*");if(raErr)throw raErr;remoteAttendance=ra;
  }
  const employees=remoteEmployees.map(e=>({id:e.employee_id,serialNo:e.serial_no||"",name:e.name,joiningDate:e.joining_date||"",department:e.department||"",designation:e.designation||"",email:e.email||"",status:e.status||"Active"}));
  const attendance={};
  remoteAttendance.forEach(r=>{attendance[r.work_date]??={};attendance[r.work_date][r.employee_id]=r.status;if(r.note){attendance[r.work_date].notes??={};attendance[r.work_date].notes[r.employee_id]=r.note;}});
  localStorage.setItem(EK,JSON.stringify(employees));localStorage.setItem(AK,JSON.stringify(attendance));
  const nativeSet=Storage.prototype.setItem;
  let timer;
  Storage.prototype.setItem=function(k,v){nativeSet.call(this,k,v);if(this!==localStorage||![EK,AK].includes(k)||!window.attendlyDbReady)return;clearTimeout(timer);timer=setTimeout(()=>{syncing=syncing.then(syncAll).catch(fail)},350)};
  window.attendlyDbReady=true;
  window.attendlySyncNow=()=>syncing=syncing.then(syncAll);
  readyResolve();
 }
 async function syncAll(){
  if(!window.attendlyDbReady)return;
  const employees=JSON.parse(localStorage.getItem(EK)||"[]");
  const attendance=JSON.parse(localStorage.getItem(AK)||"{}");
  const payload=employees.map(normEmployee);
  if(payload.length){const {error}=await client.from("employees").upsert(payload,{onConflict:"employee_id"});if(error)throw error;}
  const ids=payload.map(x=>x.employee_id);
  if(ids.length){const {data:existing,error}=await client.from("employees").select("employee_id");if(error)throw error;const keep=new Set(ids);const remove=existing.filter(x=>!keep.has(x.employee_id)).map(x=>x.employee_id);if(remove.length){const {error:delErr}=await client.from("employees").delete().in("employee_id",remove);if(delErr)throw delErr;}}
  const records=[];
  Object.entries(attendance).forEach(([date,rec])=>Object.entries(rec||{}).forEach(([id,status])=>{if(id==="notes")return;if(["P","A","HD","L","WO"].includes(status))records.push({employee_id:id,work_date:date,status,note:rec.notes?.[id]||null});}));
  for(let i=0;i<records.length;i+=500){const {error}=await client.from("attendance").upsert(records.slice(i,i+500),{onConflict:"employee_id,work_date"});if(error)throw error;}
  const {data:existingAtt,error:readErr}=await client.from("attendance").select("id,employee_id,work_date");if(readErr)throw readErr;
  const keepKeys=new Set(records.map(r=>r.employee_id+"|"+r.work_date));
  const obsolete=existingAtt.filter(r=>!keepKeys.has(r.employee_id+"|"+r.work_date)).map(r=>r.id);
  for(let i=0;i<obsolete.length;i+=500){const {error}=await client.from("attendance").delete().in("id",obsolete.slice(i,i+500));if(error)throw error;}
 }
 bootstrap().catch(fail);
})();