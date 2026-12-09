import {forumAuth,forumUser,hash,cookie,setCookie,redirect} from './forum-auth.js';
const HOME_HTML = __HOME_HTML__;
const SITE_CSS = __SITE_CSS__;
const SITE_JS = __SITE_JS__;
const HERO_B64 = __HERO_B64__;
const ADMIN_HTML = __ADMIN_HTML__;
const ADMIN_CSS = __ADMIN_CSS__;
const ADMIN_JS = __ADMIN_JS__;
const STATUSES = new Set(['Ny','Under behandling','Venter på svar','Ferdig','Avslått']);
const SERVICE_STARTERS = [
  ['ECU-tuning','Optimalisering og tuning tilpasset bilen, motoren og målet ditt.',10],
  ['Bilkoding','Tilpasninger og koding av bilfunksjoner tilpasset bilmodell.',20],
  ['Nøkkelprogrammering','Hjelp med kompatible bilnøkler og programmering.',30],
  ['Diagnose og feilsøking','Feilkoder, symptomer og teknisk feilsøking.',40]
];
const SETTING_KEYS = new Set(['contact_email','contact_phone','location','opening_hours','social_url','response_note']);
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
const page = (body,status=200,type='text/html; charset=utf-8') => new Response(body,{status,headers:{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-frame-options':'DENY','content-security-policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'"}});
const hex = bytes => [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
const clean = (value,max) => typeof value==='string'?value.trim().slice(0,max):'';
async function readJson(request,max=12000){const raw=await request.text();if(raw.length>max)throw new Error('Forespørselen er for stor.');return JSON.parse(raw);}
function sameOrigin(request){return request.headers.get('origin')===new URL(request.url).origin;}
function isAdmin(request,env){const id=request.headers.get('oai-authenticated-user-id');return Boolean(id&&env.ADMIN_USER_ID&&id===env.ADMIN_USER_ID);}
function adminRequired(request,env){return isAdmin(request,env)?null:json({error:'Ingen tilgang.'},403);}
function randomHex(size){return hex(crypto.getRandomValues(new Uint8Array(size))).toUpperCase();}
function newOrderNo(){const date=new Date().toISOString().slice(0,10).replaceAll('-','');return `OT-${date}-${randomHex(4)}`;}
function newPin(){const n=new Uint32Array(1);crypto.getRandomValues(n);return String(n[0]%1000000).padStart(6,'0');}
async function pinHash(orderNo,pin){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${orderNo}:${pin}`)));}
function responseSettings(rows){return Object.fromEntries(rows.map(r=>[r.setting_key,r.setting_value]));}
async function createOrder(env,data){
  const name=clean(data.name,120),car=clean(data.car,160),year=clean(data.year,8),registration=clean(data.registration,24),service=clean(data.service,80),details=clean(data.details,2500),phone=clean(data.phone,40),email=clean(data.email,254),status=clean(data.status,40)||'Ny',note=clean(data.admin_note,2000);
  if(!name||!car||!service||!details)throw new Error('Fyll ut navn, bil, tjeneste og beskrivelse.');
  if(data.from_public&&!phone&&!email)throw new Error('Skriv inn telefon eller e-post så OVERTUNED kan svare.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Sjekk e-postadressen.');
  if(!STATUSES.has(status))throw new Error('Ugyldig status.');
  const orderNo=newOrderNo(),pin=newPin(),hash=await pinHash(orderNo,pin);
  await env.DB.prepare('INSERT INTO orders(order_no,pin_hash,name,phone,email,car,year,registration,service,details,status,admin_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(orderNo,hash,name,phone,email,car,year,registration,service,details,status,note).run();
  return {order_no:orderNo,pin};
}
async function updateOrder(env,id,data){
  const name=clean(data.name,120),car=clean(data.car,160),year=clean(data.year,8),registration=clean(data.registration,24),service=clean(data.service,80),details=clean(data.details,2500),phone=clean(data.phone,40),email=clean(data.email,254),status=clean(data.status,40),note=clean(data.admin_note,2000);
  if(!name||!car||!service||!details||!STATUSES.has(status))return json({error:'Kontroller obligatoriske felt og status.'},400);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'Sjekk e-postadressen.'},400);
  const out=await env.DB.prepare('UPDATE orders SET name=?,phone=?,email=?,car=?,year=?,registration=?,service=?,details=?,status=?,admin_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(name,phone,email,car,year,registration,service,details,status,note,id).run();
  return out.meta?.changes?json({ok:true}):json({error:'Forespørselen finnes ikke.'},404);
}
async function saveService(env,data,id=null){
  const name=clean(data.name,80),description=clean(data.description,400),priceText=clean(String(data.price_from??''),12),price=priceText===''?null:Number(priceText),sortOrder=Math.max(0,Math.min(999,Number.parseInt(data.sort_order,10)||10)),active=data.active===true||data.active===1||data.active==='1'?1:0;
  if(!name||!description)return json({error:'Navn og beskrivelse må fylles inn.'},400);
  if(price!==null&&(!Number.isInteger(price)||price<0||price>10000000))return json({error:'Prisen må være et heltall fra 0 til 10 000 000.'},400);
  if(id){const out=await env.DB.prepare('UPDATE services SET name=?,description=?,price_from=?,active=?,sort_order=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(name,description,price,active,sortOrder,id).run();return out.meta?.changes?json({ok:true}):json({error:'Tjenesten finnes ikke.'},404);}
  const out=await env.DB.prepare('INSERT INTO services(name,description,price_from,active,sort_order) VALUES(?,?,?,?,?)').bind(name,description,price,active,sortOrder).run();return json({ok:true,id:out.meta?.last_row_id},201);
}

const forumCategories=['BMW','Andre bilmerker','Chiptuning','Motor og turbo','Diagnose','Bilkoding','Prosjekttråder','Kjøp og salg','Kundesupport'];
const forumEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function forumPage(content){return page('<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Overtuned Forum</title><style>body{background:#10151d;color:#edf2f7;font:16px system-ui;margin:0}main{max-width:900px;margin:auto;padding:24px}a{color:#72caff}article,form{background:#1b2430;border:1px solid #344454;padding:18px;border-radius:10px;margin:12px 0}input,textarea,select,button{font:inherit;padding:10px;max-width:100%;box-sizing:border-box}input,textarea,select{display:block;width:100%;margin:8px 0;background:#10151d;color:white;border:1px solid #64748b}button{background:#72caff;color:#10151d;border:0;border-radius:6px}p{white-space:pre-wrap;overflow-wrap:anywhere}</style><main><nav><a href="/">OVERTUNED</a> / <a href="/forum">Forum</a></nav>'+content+'</main></html>');}
async function forumRoute(request,env,url){
 const db=env.FORUM_DB;
 if(!db)return page('Forumet er under klargjøring.',503,'text/plain; charset=utf-8');
 const path=url.pathname, e=forumEscape;
 if(path==='/forum/login'||path==='/forum/auth/callback')return forumAuth(request,env,url);
 const user=await forumUser(request,db);
 if(request.method==='POST'){
 if(!user||!sameOrigin(request))return json({error:'Ingen tilgang'},403);
 const raw=await request.text();if(raw.length>24000)return json({error:'For stor forespørsel'},413);
 const d=new URLSearchParams(raw),body=clean(d.get('body'),5000),title=clean(d.get('title'),120),category=d.get('category');
 if(path==='/forum/logout'){await db.prepare('DELETE FROM forum_sessions WHERE token_hash=?').bind(await hash(cookie(request,'ot_session'))).run();return redirect('/forum',[setCookie('ot_session','',0)]);}
 if(path==='/forum/profile'){const name=clean(d.get('name'),40);if(name.length<3)return json({error:'Ugyldig navn'},400);await db.prepare('UPDATE forum_users SET display_name=? WHERE id=?').bind(name,user.id).run();return redirect('/forum');}
 const mod=path.match(/^\/forum\/moderate\/(topic|reply)\/(\d+)$/);
 if(mod){if(!['admin','moderator'].includes(user.role))return json({error:'Ingen tilgang'},403);const table=mod[1]==='topic'?'forum_topics':'forum_replies';await db.batch([db.prepare('UPDATE '+table+' SET hidden=1 WHERE id=?').bind(mod[2]),db.prepare('INSERT INTO forum_audit(actor,action,target) VALUES(?,?,?)').bind(user.id,'hide_'+mod[1],mod[2])]);return redirect('/forum');}
 const reply=path.match(/^\/forum\/topic\/(\d+)\/reply$/);
 if(!body||(!reply&&(path!=='/forum/new'||!title||!forumCategories.includes(category))))return json({error:'Ugyldig innlegg'},400);
 const now=Date.now();const limit=await db.prepare('UPDATE forum_users SET last_post_at=? WHERE id=? AND banned=0 AND last_post_at<=?').bind(now,user.id,now-15000).run();if(!limit.meta?.changes)return json({error:'Vent 15 sekunder'},429);
 if(reply){const out=await db.prepare('INSERT INTO forum_replies(topic_id,author,body,user_id) SELECT id,?,?,? FROM forum_topics WHERE id=? AND hidden=0').bind(user.display_name,body,user.id,reply[1]).run();if(!out.meta?.changes)return json({error:'Tråd finnes ikke'},404);return redirect('/forum/topic/'+reply[1]);}
 const out=await db.prepare('INSERT INTO forum_topics(title,category,author,body,user_id) VALUES(?,?,?,?,?)').bind(title,category,user.display_name,body,user.id).run();return redirect('/forum/topic/'+out.meta.last_row_id);
 }
 if(request.method!=='GET')return json({error:'Ugyldig metode'},405);
 const controls=user?'<p>Innlogget som '+e(user.display_name)+'</p><form method="post" action="/forum/logout"><button>Logg ut</button></form><form method="post" action="/forum/profile"><input name="name" maxlength="40" required value="'+e(user.display_name)+'"><button>Lagre navn</button></form><form method="post" action="/forum/new"><h2>Ny tråd</h2><input name="title" maxlength="120" required placeholder="Tittel"><select name="category">'+forumCategories.map(c=>'<option>'+e(c)+'</option>').join('')+'</select><textarea name="body" maxlength="5000" required></textarea><button>Publiser</button></form>':'<a href="/forum/login">Logg inn med Google</a>';
 const moderate=(type,id)=>user&&['admin','moderator'].includes(user.role)?'<form method="post" action="/forum/moderate/'+type+'/'+id+'"><button>Skjul</button></form>':'';
 if(path==='/forum'||path==='/forum/'){
 const category=url.searchParams.get('category')||'', q=clean(url.searchParams.get('q'),100);
 const {results=[]}=await db.prepare("SELECT id,title,category,author,created_at FROM forum_topics WHERE hidden=0 AND (?='' OR category=?) AND (?='' OR instr(lower(title),lower(?))>0) ORDER BY id DESC LIMIT 50").bind(category,category,q,q).all();
 return forumPage('<h1>Overtuned Forum</h1><p>Bil, tuning og teknisk fellesskap.</p><form method="get" action="/forum"><label>Søk<input name="q" value="'+e(q)+'"></label><label>Kategori<select name="category"><option value="">Alle</option>'+forumCategories.map(c=>'<option'+(c===category?' selected':'')+'>'+e(c)+'</option>').join('')+'</select></label><button>Søk</button></form>'+controls+ (results.length?results.map(t=>'<article><a href="/forum/topic/'+t.id+'">'+e(t.title)+'</a><p>'+e(t.category)+' · '+e(t.author)+' · '+e(t.created_at)+'</p></article>').join(''):'<p>Ingen tråder ennå.</p>'));
 }
 const match=path.match(/^\/forum\/topic\/(\d+)$/);
 if(match){const t=await db.prepare('SELECT * FROM forum_topics WHERE id=? AND hidden=0').bind(match[1]).first();if(!t)return page('Tråden finnes ikke.',404,'text/plain; charset=utf-8');const {results=[]}=await db.prepare('SELECT id,author,body,created_at FROM forum_replies WHERE topic_id=? AND hidden=0 ORDER BY id LIMIT 100').bind(match[1]).all();return forumPage('<h1>'+e(t.title)+'</h1><article>'+e(t.author)+'<p>'+e(t.body)+'</p>'+moderate('topic',t.id)+'</article>'+results.map(r=>'<article>'+e(r.author)+'<p>'+e(r.body)+'</p>'+moderate('reply',r.id)+'</article>').join('')+(user?'<form method="post" action="/forum/topic/'+t.id+'/reply"><textarea name="body" maxlength="5000" required></textarea><button>Svar</button></form>':'<a href="/forum/login">Logg inn for å svare</a>'));}
 return page('Fant ikke siden',404,'text/plain; charset=utf-8');
}

async function route(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==='/forum'||path.startsWith('/forum/'))return forumRoute(request,env,url);
  if(path==='/'||path==='/index.html')return page(HOME_HTML);
  if(path==='/assets/style.css')return page(SITE_CSS,200,'text/css; charset=utf-8');
  if(path==='/assets/site.js')return page(SITE_JS,200,'text/javascript; charset=utf-8');
  if(path==='/assets/admin.css')return page(ADMIN_CSS,200,'text/css; charset=utf-8');
  if(path==='/assets/admin.js')return page(ADMIN_JS,200,'text/javascript; charset=utf-8');
  if(path==='/assets/overtuned-hero.png'){const bin=atob(HERO_B64),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);return page(bytes,200,'image/png');}
  if(path==='/admin'||path==='/admin/')return isAdmin(request,env)?page(ADMIN_HTML):page('Admin access denied',403,'text/plain; charset=utf-8');
  if(path==='/api/services'&&request.method==='GET'){
    const {results=[]}=await env.DB.prepare('SELECT id,name,description,price_from,active,sort_order FROM services WHERE active=1 ORDER BY sort_order,id').all();return json({services:results});
  }
  if(path==='/api/site-settings'&&request.method==='GET'){
    const {results=[]}=await env.DB.prepare("SELECT setting_key,setting_value FROM site_settings WHERE setting_key IN ('contact_email','contact_phone','location','opening_hours','social_url','response_note')").all();return json({settings:responseSettings(results)});
  }
  if(path==='/api/orders'&&request.method==='POST'){
    if(!sameOrigin(request))return json({error:'Ugyldig forespørsel.'},403);
    let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}
    try{return json({ok:true,...await createOrder(env,{...data,status:'Ny',admin_note:'',from_public:true})},201);}catch(e){return json({error:e.message||'Forespørselen kunne ikke lagres.'},400);}
  }
  if(path==='/api/track'&&request.method==='GET'){
    const orderNo=clean(url.searchParams.get('order_no'),40).toUpperCase(),pin=clean(url.searchParams.get('pin'),8);if(!orderNo||!/^\d{6}$/.test(pin))return json({error:'Skriv inn forespørselsnummer og PIN.'},400);
    const hash=await pinHash(orderNo,pin);const row=await env.DB.prepare('SELECT order_no,car,service,status,created_at FROM orders WHERE order_no=? AND pin_hash=?').bind(orderNo,hash).first();return row?json(row):json({error:'Fant ikke forespørselen. Sjekk nummer og PIN.'},404);
  }
  if(path.startsWith('/api/admin/')){
    const denied=adminRequired(request,env);if(denied)return denied;
    if(request.method!=='GET'&&!sameOrigin(request))return json({error:'Ugyldig forespørsel.'},403);
    if(path==='/api/admin/dashboard'&&request.method==='GET'){
      const {results=[]}=await env.DB.prepare("SELECT status,COUNT(*) AS count FROM orders GROUP BY status").all();const counts=Object.fromEntries(results.map(r=>[r.status,Number(r.count)]));
      const total=Object.values(counts).reduce((a,b)=>a+b,0);const active=(counts['Under behandling']||0)+(counts['Venter på svar']||0);
      const {results:recent=[]}=await env.DB.prepare('SELECT id,order_no,name,car,service,status,created_at FROM orders ORDER BY created_at DESC LIMIT 8').all();return json({new_count:counts.Ny||0,active_count:active,done_count:counts.Ferdig||0,total_count:total,recent});
    }
    if(path==='/api/admin/orders'&&request.method==='GET'){
      const {results=[]}=await env.DB.prepare('SELECT id,order_no,name,phone,email,car,year,registration,service,details,status,admin_note,created_at,updated_at FROM orders ORDER BY created_at DESC LIMIT 500').all();return json({orders:results});
    }
    if(path==='/api/admin/orders'&&request.method==='POST'){
      let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}
      try{return json({ok:true,...await createOrder(env,data)},201);}catch(e){return json({error:e.message},400);}
    }
    if(path.startsWith('/api/admin/orders/')){
      const id=Number(path.slice('/api/admin/orders/'.length));if(!Number.isInteger(id)||id<1)return json({error:'Ugyldig forespørsels-ID.'},400);
      if(request.method==='PATCH'){let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}return updateOrder(env,id,data);}
      if(request.method==='DELETE'){const out=await env.DB.prepare('DELETE FROM orders WHERE id=?').bind(id).run();return out.meta?.changes?json({ok:true}):json({error:'Forespørselen finnes ikke.'},404);}
    }
    if(path==='/api/admin/services'&&request.method==='GET'){
      const {results=[]}=await env.DB.prepare('SELECT id,name,description,price_from,active,sort_order,created_at,updated_at FROM services ORDER BY sort_order,id').all();return json({services:results});
    }
    if(path==='/api/admin/services'&&request.method==='POST'){
      let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}return saveService(env,data);
    }
    if(path==='/api/admin/services/seed'&&request.method==='POST'){
      const count=await env.DB.prepare('SELECT COUNT(*) AS count FROM services').first();if(Number(count?.count)>0)return json({message:'Tjenestelisten inneholder allerede oppføringer.'},409);
      const statements=SERVICE_STARTERS.map(([name,description,order])=>env.DB.prepare('INSERT INTO services(name,description,active,sort_order) VALUES(?,?,1,?)').bind(name,description,order));await env.DB.batch(statements);return json({ok:true,message:'Standardtjenestene er lagt inn.'});
    }
    if(path.startsWith('/api/admin/services/')){
      const id=Number(path.slice('/api/admin/services/'.length));if(!Number.isInteger(id)||id<1)return json({error:'Ugyldig tjeneste-ID.'},400);
      if(request.method==='PATCH'){let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}return saveService(env,data,id);}
      if(request.method==='DELETE'){const out=await env.DB.prepare('DELETE FROM services WHERE id=?').bind(id).run();return out.meta?.changes?json({ok:true}):json({error:'Tjenesten finnes ikke.'},404);}
    }
    if(path==='/api/admin/settings'&&request.method==='GET'){
      const {results=[]}=await env.DB.prepare('SELECT setting_key,setting_value FROM site_settings').all();return json({settings:responseSettings(results)});
    }
    if(path==='/api/admin/settings'&&request.method==='PUT'){
      let data;try{data=await readJson(request);}catch{return json({error:'Ugyldig forespørsel.'},400);}
      const statements=[];for(const key of SETTING_KEYS){const value=clean(data[key],key==='response_note'?500:300);if(key==='contact_email'&&value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return json({error:'Sjekk e-postadressen.'},400);if(key==='social_url'&&value&&!/^https:\/\//i.test(value))return json({error:'Bruk en sikker https-lenke for sosiale medier.'},400);statements.push(env.DB.prepare('INSERT INTO site_settings(setting_key,setting_value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_at=CURRENT_TIMESTAMP').bind(key,value));}
      await env.DB.batch(statements);return json({ok:true});
    }
    return json({error:'Fant ikke adminfunksjonen.'},404);
  }
  return page('Fant ikke siden',404,'text/plain; charset=utf-8');
}
export default {fetch(request,env){return route(request,env).catch(()=>json({error:'Det oppstod en serverfeil. Prøv igjen senere.'},500));}};
