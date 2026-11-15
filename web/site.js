const menuButton=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
menuButton.addEventListener('click',()=>{const open=nav.classList.toggle('open');menuButton.setAttribute('aria-expanded',String(open));});
nav.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');menuButton.setAttribute('aria-expanded','false');}));
document.querySelector('#year-now').textContent=new Date().getFullYear();
const form=document.querySelector('#request-form');
const result=document.querySelector('#request-result');
const output=document.querySelector('#request-text');
let copyText='';
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=form.querySelector('[type=submit]');button.disabled=true;button.innerHTML='SENDER …';
  const payload=Object.fromEntries(new FormData(form));
  try{const response=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json();if(!response.ok)throw new Error(data.error||'Forespørselen kunne ikke sendes. Prøv igjen.');copyText=`Forespørselsnummer: ${data.order_no}\nPIN-kode: ${data.pin}`;output.textContent=copyText;result.querySelector('.result-kicker').textContent='FORESPØRSEL REGISTRERT';result.hidden=false;form.reset();result.scrollIntoView({behavior:'smooth',block:'nearest'});}catch(error){output.textContent=error.message;result.hidden=false;result.querySelector('.result-kicker').textContent='NOE GIKK GALT';}finally{button.disabled=false;button.innerHTML='SEND FORESPØRSEL <span>↗</span>';}
});
document.querySelector('#copy-request').addEventListener('click',async event=>{const button=event.currentTarget;try{await navigator.clipboard.writeText(copyText);button.innerHTML='KOPIERT <span>✓</span>';}catch{button.innerHTML='KOPIER NUMMER OG PIN <span>⧉</span>';}});
const trackForm=document.querySelector('#track-form');
if(trackForm)trackForm.addEventListener('submit',async event=>{event.preventDefault();const target=document.querySelector('#track-result');target.textContent='HENTER STATUS …';const params=new URLSearchParams(new FormData(trackForm));try{const response=await fetch(`/api/track?${params}`);const data=await response.json();if(!response.ok)throw new Error(data.error||'Fant ikke forespørselen.');target.textContent=`Status: ${data.status}\nTjeneste: ${data.service}\nBil: ${data.car}\nMottatt: ${new Date(data.created_at).toLocaleString('nb-NO')}`;}catch(error){target.textContent=error.message;}});
const serviceColors=['service-green','service-blue','service-purple','service-steel'];
function node(tag,text,className){const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;}
async function loadPublicContent(){
  try{const response=await fetch('/api/services',{cache:'no-store'});const data=await response.json();if(response.ok&&data.services?.length)renderServices(data.services);}catch{}
  try{const response=await fetch('/api/site-settings',{cache:'no-store'});const data=await response.json();if(response.ok)renderContact(data.settings||{});}catch{}
}
function renderServices(services){
  const grid=document.querySelector('.service-grid');if(!grid)return;grid.replaceChildren();
  services.forEach((service,index)=>{const card=node('article',null,'service-card '+serviceColors[index%serviceColors.length]);const top=node('div',null,'card-top');top.append(node('span',String(index+1).padStart(2,'0')),node('span','↗','card-icon'));const symbol=node('div','⌁','service-symbol');const heading=node('h3',service.name.toUpperCase());const description=node('p',service.description);const price=node('div',service.price_from?`FRA ${Number(service.price_from).toLocaleString('nb-NO')} KR`:'FORESPØRSEL','price');const link=node('a',null,'text-link');link.href='#bestill';link.dataset.service=service.name;link.append(document.createTextNode('SPØR OM TJENESTEN '),node('span','↗'));link.addEventListener('click',()=>{const select=document.querySelector('#service');select.value=service.name;});card.append(top,symbol,heading,description,price,link,node('div',null,'card-glow'));grid.append(card);});
  const select=document.querySelector('#service');const previous=select.value;select.replaceChildren(new Option('Velg tjeneste',''),...services.map(s=>new Option(s.name,s.name)),new Option('Annet / usikker','Annet / usikker'));if([...select.options].some(o=>o.value===previous))select.value=previous;
}
function renderContact(settings){
  const box=document.querySelector('#contact-details'),note=document.querySelector('#contact-note');if(!box)return;box.replaceChildren();if(settings.response_note)note.textContent=settings.response_note;
  const entries=[['E-post',settings.contact_email,'mailto:'],['Telefon',settings.contact_phone,'tel:'],['Sted',settings.location,''],['Åpningstider',settings.opening_hours,''],['Sosiale medier',settings.social_url,'']];let count=0;
  for(const [label,value,prefix] of entries){if(!value)continue;count++;const row=node('div',null,'contact-row');row.append(node('span',label.toUpperCase(),'contact-label'));if(prefix&&value){const link=node('a',value);link.href=prefix+value;if(prefix==='mailto:')link.textContent=value;}else if(label==='Sosiale medier'){const link=node('a','Åpne profil ↗');link.href=value;link.target='_blank';link.rel='noopener noreferrer';row.append(link);box.append(row);continue;}else row.append(node('strong',value));box.append(row);}
  if(!count)box.append(node('p','Kontaktinformasjon kommer snart.','muted-contact'));
}
loadPublicContent();
