(function(){
  const SUPABASE_URL = "https://srxvrtapavycffzcmbsp.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_FBQIdMnqdbKMriLxHgzULQ_-zR2GWa2";
  if (!window.supabase || !window.supabase.createClient) return;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  window.attendlySupabase = client;

  async function getAdminProfile(){
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return { user:null, role:null };
    const { data, error } = await client.from("profiles").select("role,full_name").eq("id",user.id).single();
    if (error) throw error;
    return { user, role:data.role, fullName:data.full_name };
  }

  document.addEventListener("DOMContentLoaded", async function(){
    const page = document.body.dataset.page;
    if (page === "login") {
      const form=document.getElementById("adminLoginForm");
      const errorBox=document.getElementById("authError");
      const submit=document.getElementById("loginSubmit");
      const params=new URLSearchParams(location.search);
      const next=params.get("next")==="admin.html" ? "admin.html" : "admin.html";
      form.addEventListener("submit",async function(e){
        e.preventDefault(); errorBox.classList.remove("show"); submit.disabled=true; submit.textContent="Signing in...";
        const email=form.elements.email.value.trim();
        const password=form.elements.password.value;
        const {data,error}=await client.auth.signInWithPassword({email,password});
        if(error){errorBox.textContent=error.message;errorBox.classList.add("show");submit.disabled=false;submit.textContent="Sign in";return;}
        try{
          const profile=await getAdminProfile();
          if(profile.role!=="admin"){
            await client.auth.signOut();
            errorBox.textContent="This account does not have Admin access. Please contact the system administrator.";
            errorBox.classList.add("show");submit.disabled=false;submit.textContent="Sign in";return;
          }
          location.href=next;
        }catch(err){
          await client.auth.signOut();
          errorBox.textContent="Could not verify your account role. "+(err.message||"Please try again.");
          errorBox.classList.add("show");submit.disabled=false;submit.textContent="Sign in";
        }
      });
      return;
    }
    if (page === "admin") {
      document.body.style.visibility="hidden";
      try{
        const profile=await getAdminProfile();
        if(!profile.user || profile.role!=="admin"){
          location.replace("login.html?next=admin.html");return;
        }
        const name=document.querySelector(".admin-card strong");
        if(name && profile.fullName) name.textContent=profile.fullName;
        const logout=document.getElementById("adminLogout");
        if(logout) logout.addEventListener("click",async function(){await client.auth.signOut();location.href="login.html";});
        document.body.style.visibility="visible";
      }catch(err){
        location.replace("login.html?next=admin.html");
      }
    }
  });
})();