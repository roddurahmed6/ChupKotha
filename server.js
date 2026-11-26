// Chup Kotha server: zero dependencies, Node 18+. Run: node server.js
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
try{fs.readFileSync(".env","utf8").split("\n").forEach(l=>{const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);if(m&&!(m[1] in process.env))process.env[m[1]]=m[2].replace(/^["']|["']$/g,"")})}catch{}
const E=process.env,PORT=+E.PORT||3000,DIR=E.DATA_DIR||path.join(__dirname,"data"),DB=path.join(DIR,"requests.json");
fs.mkdirSync(path.dirname(DB),{recursive:true});
const load=()=>{try{return JSON.parse(fs.readFileSync(DB,"utf8"))}catch{return[]}};
const save=r=>{fs.writeFileSync(DB+".tmp",JSON.stringify(r,null,1));fs.renameSync(DB+".tmp",DB)};
const cfg={BUSINESS_PHONE:E.BUSINESS_PHONE||"01410218198",BUSINESS_WHATSAPP:E.BUSINESS_WHATSAPP||"8801410218198",BUSINESS_EMAIL:E.BUSINESS_EMAIL||"",GOOGLE_MEET_LINK:E.GOOGLE_MEET_LINK||""};
const SITE=(E.SITE_URL||"http://localhost:"+PORT).replace(/\/$/,"");
const pub=f=>fs.readFileSync(path.join(__dirname,"public",f));
const fill=t=>t.replace(/__SITE__/g,SITE);
const page=fill(pub("index.html").toString("utf8")).replace(/var CONFIG=\{[^}]*\};/,()=>"var CONFIG="+JSON.stringify(cfg).replace(/</g,"\\u003c")+";");
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const H={"X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; base-uri 'none'; form-action 'self'"};
const send=(res,code,body,type="text/html; charset=utf-8",extra={})=>{res.writeHead(code,{...H,"Content-Type":type,...extra});res.end(body)};
const body=req=>new Promise((ok,no)=>{let b="";req.on("data",c=>{b+=c;if(b.length>20000){no();req.destroy()}});req.on("end",()=>ok(b))});
const hits=new Map();
const limited=ip=>{const n=Date.now(),a=(hits.get(ip)||[]).filter(t=>n-t<36e5);a.push(n);hits.set(ip,a);return a.length>5};
const eq=(a,b)=>{const x=crypto.createHash("sha256").update(a).digest(),y=crypto.createHash("sha256").update(b).digest();return crypto.timingSafeEqual(x,y)};
const rj=f=>{try{return JSON.parse(fs.readFileSync(path.join(DIR,f),"utf8"))}catch{return null}};
const wj=(f,o)=>fs.writeFileSync(path.join(DIR,f),JSON.stringify(o,null,1),{mode:0o600});
const hash=(pw,salt=crypto.randomBytes(16).toString("hex"))=>salt+":"+crypto.scryptSync(pw,salt,32).toString("hex");
const check=(pw,h)=>eq(hash(pw,h.split(":")[0]),h);
const rl=(k,max,ms)=>{const n=Date.now(),a=(hits.get(k)||[]).filter(t=>n-t<ms);a.push(n);hits.set(k,a);return a.length>max};
const owner=()=>{if(E.ADMIN_USER&&E.ADMIN_PASSWORD)return{u:E.ADMIN_USER,p:E.ADMIN_PASSWORD,role:"owner"};const a=rj("admin.json");return a?{u:a.u,h:a.h,role:"owner"}:null};
const staff=(E.STAFF_USERS||"").split(";").map(x=>x.trim().split(":")).filter(a=>a.length===3&&a[1].length>=12&&["viewer","manager"].includes(a[2])).map(a=>({u:a[0],p:a[1],role:a[2]}));
const verify=(u,p)=>{let f=null;for(const x of [owner(),...staff].filter(Boolean)){if(eq(u,x.u)&&(x.h?check(p,x.h):eq(p,x.p)))f=x}return f};
const mail=()=>{const s=rj("settings.json")||{},user=E.GMAIL_USER||s.gmailUser,pass=E.GMAIL_APP_PASSWORD||s.gmailPass;return{user,pass,to:E.OTP_EMAIL_TO||user}};
const b64=x=>Buffer.from(x).toString("base64");
function smtp(to,subject,text){return new Promise((ok,no)=>{const m=mail();if(!m.user||!m.pass)return no(new Error("gmail not configured"));
 const sec=E.SMTP_SECURE!=="false",sock=(sec?require("tls"):require("net")).connect(+E.SMTP_PORT||(sec?465:25),E.SMTP_HOST||"smtp.gmail.com");
 sock.setTimeout(15000,()=>{sock.destroy();no(new Error("smtp timeout"))});sock.on("error",no);
 const msg=["From: Chup Kotha <"+m.user+">","To: "+to,"Subject: =?UTF-8?B?"+b64(subject)+"?=","MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","",text.replace(/^\./gm,".."),"."].join("\r\n");
 const exp=[220,250,334,334,235,250,250,354,250,221],cmd=["EHLO chupkotha.local","AUTH LOGIN",b64(m.user),b64(m.pass),"MAIL FROM:<"+m.user+">","RCPT TO:<"+to+">","DATA",msg,"QUIT"];
 let buf="",i=0;sock.on("data",d=>{buf+=d;const L=buf.split("\r\n");if(L.length<2||!/^\d{3} /.test(L[L.length-2]))return;buf="";
  if(+L[L.length-2].slice(0,3)!==exp[i]){sock.destroy();return no(new Error("smtp "+L[L.length-2].slice(0,3)))}
  if(i===exp.length-1){sock.end();return ok()}sock.write(cmd[i++]+"\r\n")})})}
const sess=new Map(),pend=new Map();
const cookie=req=>Object.fromEntries((req.headers.cookie||"").split(/;\s*/).map(c=>c.split("=")).filter(a=>a[0]).map(a=>[a[0],a.slice(1).join("=")]));
const sessUser=req=>{const t=cookie(req).sid,x=t&&sess.get(t);if(!x||x.exp<Date.now()){sess.delete(t);return null}return x.user};
const start=(res,user)=>{const t=crypto.randomBytes(32).toString("hex");sess.set(t,{user,exp:Date.now()+8*36e5});return send(res,303,"","text/plain",{Location:"/admin","Set-Cookie":"sid="+t+"; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800"+(SITE.startsWith("https")?"; Secure":"")})};
const sameOrigin=req=>{const o=req.headers.origin;return !o||new URL(o).host===req.headers.host};
const shell=(t,inner)=>`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>${t}</title><style>body{font:17px system-ui;background:#F7F5EF;color:#28352E;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{background:#fff;border-radius:20px;padding:28px;max-width:400px;width:100%;box-shadow:0 6px 24px #0001}input{width:100%;box-sizing:border-box;padding:12px;margin:4px 0 14px;border:1.5px solid #ccd;border-radius:10px;font:inherit}button{width:100%;padding:13px;border:0;border-radius:99px;background:#4f6a56;color:#fff;font:inherit;font-weight:600;cursor:pointer}.e{color:#a33;font-weight:600}small{color:#55655b}</style><main><h1 style="font-size:1.4rem">চুপ কথা · ${t}</h1>${inner}</main>`;
const err=e=>e?`<p class=e role=alert>${esc(e)}</p>`:"";
const loginForm=e=>`<form method=post action=/admin/login>${err(e)}<label>Username<input name=u autocomplete=username required></label><label>Password<input name=p type=password autocomplete=current-password required></label><button>Continue</button></form>`;
const otpForm=(t,e)=>`<form method=post action=/admin/otp>${err(e)}<input type=hidden name=t value=${t}><p>We emailed you a 6-digit code. It is valid for 5 minutes.</p><label>Code<input name=code inputmode=numeric autocomplete=one-time-code maxlength=6 required></label><button>Sign in</button></form>`;
const setupForm=e=>`<form method=post action=/admin/setup>${err(e)}<p>First-time setup. This page works only on this computer.</p><label>Admin username<input name=u value=admin required></label><label>Password (12+ characters)<input name=p type=password minlength=12 autocomplete=new-password required></label><label>Repeat password<input name=p2 type=password minlength=12 autocomplete=new-password required></label><p><small>Optional: turn on email-code login with Gmail. You need a Google <b>App Password</b> (Google account &gt; Security &gt; 2-Step Verification &gt; App passwords), not your normal password.</small></p><label>Gmail address<input name=g type=email></label><label>Gmail App Password<input name=gp type=password autocomplete=off></label><button>Save and continue</button></form>`;
async function notify(r){ // Sends only when credentials exist. Text contains no personal details.
 const txt="New Chup Kotha contact request (preferred method: "+r.method+"). Open the admin page to view it.";let any=false;
 if(E.RESEND_API_KEY&&E.NOTIFY_EMAIL_TO&&E.NOTIFY_EMAIL_FROM){any=true;try{const x=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+E.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:E.NOTIFY_EMAIL_FROM,to:[E.NOTIFY_EMAIL_TO],subject:"New Chup Kotha contact request",text:txt})});if(!x.ok)console.error("[notify] email provider error",x.status)}catch(e){console.error("[notify] email failed",e.message)}}
 if(E.TWILIO_ACCOUNT_SID&&E.TWILIO_AUTH_TOKEN&&E.TWILIO_FROM&&E.NOTIFY_SMS_TO){any=true;try{const x=await fetch("https://api.twilio.com/2010-04-01/Accounts/"+E.TWILIO_ACCOUNT_SID+"/Messages.json",{method:"POST",headers:{Authorization:"Basic "+Buffer.from(E.TWILIO_ACCOUNT_SID+":"+E.TWILIO_AUTH_TOKEN).toString("base64"),"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({From:E.TWILIO_FROM,To:E.NOTIFY_SMS_TO,Body:txt})});if(!x.ok)console.error("[notify] sms provider error",x.status)}catch(e){console.error("[notify] sms failed",e.message)}}
 if(mail().user&&mail().pass){any=true;smtp(mail().to,"New Chup Kotha contact request",txt).catch(e=>console.error("[notify] gmail failed",e.message))}
 if(!any)console.log("[notify] skipped: no email or SMS provider configured")}
const label={new:"New",contacted:"Contacted",completed:"Completed"};
function admin(me){const canSet=me.role!=="viewer",canDel=me.role==="owner";const rows=load().sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<tr><td>${esc(new Date(r.date).toLocaleString())}</td><td>${esc(r.name||"-")}</td><td>${esc(r.method)}</td><td>${esc(r.contact||"-")}</td><td>${esc(r.availability||"-")}</td><td>${label[r.status]}</td><td>${canSet?["contacted","completed"].map(s=>`<form method="post" action="/admin/status"><input type="hidden" name="id" value="${r.id}"><input type="hidden" name="status" value="${s}"><button>Mark ${s}</button></form>`).join(""):""}${canDel?`<form method="post" action="/admin/delete" onsubmit="return confirm('Delete this request?')"><input type="hidden" name="id" value="${r.id}"><button>Delete</button></form>`:""}</td></tr>`).join("");
return`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>Admin</title><style>body{font:16px system-ui;margin:20px;color:#28352E}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd;padding:8px;text-align:left;vertical-align:top}form{display:inline}button{margin:2px;padding:6px 10px}.w{overflow-x:auto}</style><h1>Contact requests</h1><p>Signed in as ${esc(me.u)} (${me.role}) <form method=post action=/admin/logout style=display:inline><button>Log out</button></form></p>${mail().user&&mail().pass?"":"<p><b>Email-code login is off.</b> Add Gmail (GMAIL_USER, GMAIL_APP_PASSWORD) to turn it on.</p>"}<div class=w><table><tr><th>Date<th>Name<th>Method<th>Contact<th>Availability<th>Status<th>Actions</tr>${rows||"<tr><td colspan=7>No requests yet.</td></tr>"}</table></div>`}
const stat={"/privacy":["privacy.html","text/html; charset=utf-8",1],"/terms":["terms.html","text/html; charset=utf-8",1],"/og.png":["og.png","image/png"]};
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://x"),ip=req.socket.remoteAddress,P=u.pathname,go=l=>send(res,303,"","text/plain",{Location:l});
 if(req.method==="GET"){
  if(P==="/"||P==="/index.html")return send(res,200,page);
  if(stat[P]){const[f,t,tpl]=stat[P];return send(res,200,tpl?fill(pub(f).toString("utf8")):pub(f),t)}
  if(P==="/robots.txt")return send(res,200,"User-agent: *\nDisallow: /admin\nSitemap: "+SITE+"/sitemap.xml\n","text/plain");
  if(P==="/sitemap.xml")return send(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+["/","/privacy","/terms"].map(x=>"<url><loc>"+SITE+x+"</loc></url>").join("")+"</urlset>","application/xml")}
 if(req.method==="POST"&&P==="/api/request"){
  if(!sameOrigin(req)||rl("r"+ip,5,36e5))return send(res,429,"{}","application/json");
  let d;try{d=JSON.parse(await body(req))}catch{return send(res,400,"{}","application/json")}
  const s=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
  if(d.consent!==true||!["wa","sms","call","email"].includes(d.method))return send(res,400,'{"error":"invalid"}',"application/json");
  const r={id:crypto.randomUUID(),date:new Date().toISOString(),name:s(d.name,60),method:d.method,contact:s(d.contact,120),availability:s(d.availability,120),status:"new"};
  const all=load();all.push(r);save(all);notify(r);return send(res,201,'{"ok":true}',"application/json")}
 if(P.startsWith("/admin")){
  const local=["127.0.0.1","::1","::ffff:127.0.0.1"].includes(ip)&&!req.headers["x-forwarded-for"];
  if(P==="/admin/setup"){
   if(owner()||!local)return send(res,404,"Not found","text/plain");
   if(req.method==="GET")return send(res,200,shell("Setup",setupForm()));
   if(req.method==="POST"&&sameOrigin(req)){const p=new URLSearchParams(await body(req)),a=(p.get("u")||"").trim().slice(0,40),pw=p.get("p")||"";
    if(!a||/[:;]/.test(a)||pw.length<12||pw!==p.get("p2"))return send(res,400,shell("Setup",setupForm("Username can't contain : or ; and the password needs 12+ characters, typed twice the same.")));
    wj("admin.json",{u:a,h:hash(pw)});const g=(p.get("g")||"").trim(),gp=(p.get("gp")||"").replace(/\s/g,"");if(g&&gp)wj("settings.json",{gmailUser:g,gmailPass:gp});return go("/admin/login")}}
  if(!owner())return local?go("/admin/setup"):send(res,503,"Admin not set up. Set ADMIN_USER and ADMIN_PASSWORD, or run setup on the server itself.","text/plain");
  if(P==="/admin/login"){
   if(req.method==="GET")return send(res,200,shell("Admin login",loginForm()));
   if(req.method==="POST"&&sameOrigin(req)){
    if(rl("l"+ip,10,9e5))return send(res,429,shell("Admin login",loginForm("Too many attempts. Try again in 15 minutes.")));
    const p=new URLSearchParams(await body(req)),x=verify(p.get("u")||"",p.get("p")||"");
    if(!x)return send(res,401,shell("Admin login",loginForm("Incorrect username or password.")));
    const m=mail();if(!(m.user&&m.pass))return start(res,x);
    const code=String(crypto.randomInt(1e6)).padStart(6,"0"),t=crypto.randomBytes(16).toString("hex");
    try{await smtp(m.to,"Your Chup Kotha admin login code","Your login code: "+code+"\nIt is valid for 5 minutes. If this wasn't you, change your password.")}catch(e){console.error("[otp] send failed",e.message);return send(res,502,shell("Admin login",loginForm("Couldn't send the email code. Check the Gmail settings.")))}
    pend.set(t,{x,code,exp:Date.now()+3e5,tries:0});return send(res,200,shell("Enter code",otpForm(t)))}}
  if(P==="/admin/otp"&&req.method==="POST"&&sameOrigin(req)){
   const p=new URLSearchParams(await body(req)),t=p.get("t")||"",e=pend.get(t);
   if(!e||e.exp<Date.now()||++e.tries>5){pend.delete(t);return send(res,401,shell("Admin login",loginForm("Code expired or too many tries. Please sign in again.")))}
   if(!eq((p.get("code")||"").trim(),e.code))return send(res,401,shell("Enter code",otpForm(t,"Wrong code.")));
   pend.delete(t);return start(res,e.x)}
  if(P==="/admin/logout"&&req.method==="POST"){sess.delete(cookie(req).sid);return send(res,303,"","text/plain",{Location:"/admin/login","Set-Cookie":"sid=; Max-Age=0; Path=/"})}
  const me=sessUser(req);
  if(!me)return req.method==="GET"?go("/admin/login"):send(res,401,"Please sign in","text/plain");
  if(req.method==="GET"&&P==="/admin")return send(res,200,admin(me),undefined,{"Cache-Control":"no-store"});
  if(req.method==="POST"&&req.headers.origin&&sameOrigin(req)){
   const p=new URLSearchParams(await body(req)),all=load(),id=p.get("id");
   if(P==="/admin/status"&&me.role!=="viewer"&&label[p.get("status")]){const r=all.find(x=>x.id===id);if(r)r.status=p.get("status");save(all)}
   else if(P==="/admin/delete"&&me.role==="owner")save(all.filter(x=>x.id!==id));
   else return send(res,403,"Your role can't do this","text/plain");
   return go("/admin")}
  return send(res,403,"Forbidden","text/plain")}
 send(res,404,"Not found","text/plain")}catch(e){console.error(e);send(res,500,"Error","text/plain")}}).listen(PORT,()=>console.log("Chup Kotha running at "+SITE+"  (admin: "+SITE+"/admin)"));
