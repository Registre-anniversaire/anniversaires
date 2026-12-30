/* Registre des anniversaires : application (téléphone et ordinateur) */
{
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const JOURS=[31,29,31,30,31,30,31,31,30,31,30,31];
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const plat=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pl=n=>n+(n>1?' personnes':' personne');
let resp=false,gens=[],filtre=0,edit=null,pret=false,efface=null,minuteur,clePublique='',invite=null;

/* Validation */
const dateValide=(j,m)=>Number.isInteger(j)&&Number.isInteger(m)&&m>=1&&m<=12&&j>=1&&j<=JOURS[m-1];
const cle=p=>[plat(p.nom),plat(p.prenom),p.jour,p.mois].join(';');

/* Tri : le mois, puis le jour, puis le nom */
const comparer=(a,b)=>a.mois-b.mois||a.jour-b.jour||a.nom.localeCompare(b.nom,'fr')||a.prenom.localeCompare(b.prenom,'fr');

/* Nombre de jours avant le prochain anniversaire (29 février fêté le 28 hors année bissextile) */
function attente(p){
  const d=new Date(),a=d.getFullYear(),auj=Date.UTC(a,d.getMonth(),d.getDate());
  const le=y=>{const der=new Date(Date.UTC(y,p.mois,0)).getUTCDate();return Date.UTC(y,p.mois-1,Math.min(p.jour,der))};
  let t=le(a);if(t<auj)t=le(a+1);
  return Math.round((t-auj)/864e5);
}
const quand=n=>n===0?"C'est aujourd'hui":n===1?'Demain':'Dans '+n+' jours';

function dessiner(){
  const nb=MOIS.map((_,i)=>gens.filter(p=>p.mois===i+1).length),max=Math.max(...nb,1);
  if(!$('bougies').children.length)$('bougies').innerHTML=MOIS.map((_,i)=>`<button data-m="${i+1}"><span class="n"></span><span class="fl"></span><span class="ci"></span></button>`).join('');
  [...$('bougies').children].forEach((b,i)=>{
    const n=nb[i];b.className=n?'':'vide';b.setAttribute('aria-pressed',filtre===i+1);
    b.setAttribute('aria-label',MOIS[i]+' : '+pl(n));
    b.children[0].textContent=n||'';b.children[1].hidden=!n;b.children[2].style.height=(n?40+70*n/max:32)+'px';
    /* Un membre voit un gâteau décoratif : rien sur les inscriptions */
    b.disabled=!resp;
    if(!resp){b.className='';b.setAttribute('aria-label',MOIS[i]);b.children[1].hidden=false;b.children[2].style.height=[62,84,70,96,76,104][i<6?i:11-i]+'px'}
  });
  $('lettres').innerHTML=MOIS.map((m,i)=>`<i class="${filtre===i+1?'on':''}">${m[0].toUpperCase()}</i>`).join('');

  if(pret){
    const s=$('suite');
    if(!resp)s.textContent='Écris ton nom et ta date d’anniversaire, et c’est fini.';
    else if(!gens.length)s.textContent='Le gâteau attend sa première bougie.';
    else{
      const min=Math.min(...gens.map(attente)),qui=gens.filter(p=>attente(p)===min);
      const noms=qui.slice(0,3).map(p=>p.prenom+' '+p.nom).join(', ')+(qui.length>3?' et '+(qui.length-3)+' de plus':'');
      s.textContent=pl(gens.length)+(gens.length>1?' inscrites':' inscrite')+'. '+(min===0?"Aujourd'hui, on fête "+noms+' !':'Prochain : '+noms+', '+quand(min).toLowerCase()+'.');
    }
  }
  const q=plat($('q').value.trim());
  const vus=gens.filter(p=>(!filtre||p.mois===filtre)&&(!q||plat(p.prenom+' '+p.nom+' '+p.prenom).includes(q)));
  $('tl').textContent=filtre?MOIS[filtre-1][0].toUpperCase()+MOIS[filtre-1].slice(1):'Liste des anniversaires';
  $('tous').hidden=!filtre;$('lq').hidden=!gens.length;
  $('liste').innerHTML=MOIS.map((m,i)=>{
    const g=vus.filter(p=>p.mois===i+1);
    return g.length?`<div class="mois"><h3>${m}</h3><ul>${g.map(p=>{const n=attente(p),nom=esc(p.prenom+' '+p.nom);return `<li class="${n?'':'auj'}"><b class="j">${esc(p.jour)}</b><div>${nom}<small>${quand(n)}</small></div>${resp?`<button class="lien" data-e="${esc(p.id)}" aria-label="Modifier ${nom}">Modifier</button><button class="lien" data-s="${esc(p.id)}" aria-label="Supprimer ${nom}">Supprimer</button>`:''}</li>`}).join('')}</ul></div>`:'';
  }).join('');
  $('rien').hidden=!pret||vus.length>0;
  $('rien').textContent=!gens.length?"Personne n'est encore inscrit. Remplis le formulaire : chaque personne allume la bougie de son mois.":q?'Aucun résultat pour cette recherche.':'Aucun anniversaire ce mois-ci.';
}

const dire=(t,non)=>{$('msg').textContent=t;$('msg').className=non?'non':''};


/* ---------- Serveur ---------- */
const memo={lire:k=>{try{return localStorage.getItem(k)||''}catch{return ''}},ecrire:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}}};
const CLE='anniv-code';
const LIBRE=typeof CODE_GROUPE==='string'?CODE_GROUPE.trim().toUpperCase():'';
let code=LIBRE||memo.lire(CLE);
/* Mode essai, tant que config.js est vide : mêmes règles que le service, mais la liste reste dans ce navigateur. */
function essai(action,q){
  let l=[];try{l=JSON.parse(memo.lire('anniv-essai')||'[]')}catch{}
  const garder=()=>{memo.ecrire('anniv-essai',JSON.stringify(l))};
  const propre=p=>{const x={nom:String(p.nom).toLocaleUpperCase('fr'),prenom:String(p.prenom),jour:p.jour,mois:p.mois};x.id=cle(x);return x};
  const non=erreur=>({ok:false,erreur}),oui=x=>{garder();return{ok:true,liste:l,...x}};
  if(action==='inscrire'||action==='modifier'){
    const p=propre(q.personne);
    if(l.some(x=>x.id===p.id&&!(action==='modifier'&&x.id===q.id)))return non('Cette personne est déjà inscrite.');
    if(action==='modifier')l=l.filter(x=>x.id!==q.id);
    l.push(p);return oui();
  }
  if(action==='supprimer'){l=l.filter(x=>x.id!==q.id);return oui()}
  if(action==='importer'){
    let n=0;for(const b of q.personnes){const p=propre(b);if(!l.some(x=>x.id===p.id)){l.push(p);n++}}
    return oui({ajoutees:n,ignorees:q.personnes.length-n});
  }
  return{ok:true,liste:l,responsable:true,cle:''};
}
/* Le corps part en texte simple : le navigateur n'envoie pas de requête préalable, qu'Apps Script refuserait. */
async function appel(action,q){
  let r;
  if(!SERVICE)r=essai(action,q);
  else try{r=await(await fetch(SERVICE,{method:'POST',body:JSON.stringify({...q,action,code})})).json()}
  catch{throw new Error('Pas de réponse. Vérifie Internet et réessaie.')}
  if(!r.ok){const e=new Error(r.erreur||'Erreur inconnue.');e.acces=r.code==='acces';throw e}
  if('responsable'in r)resp=r.responsable;
  if(r.liste&&resp){gens=r.liste.filter(p=>dateValide(p.jour,p.mois)).sort(comparer);pret=true;dessiner()}
  return r;
}
/* Le code est aussi gardé là où le service de notification peut le lire. */
async function retenir(c){
  memo.ecrire(CLE,c);
  try{const k=await caches.open('anniv-memo');c?await k.put('code',new Response(c)):await k.delete('code')}catch{}
}

function modeEdition(p){
  edit=p?p.id:null;
  $('tf').textContent=p?'Modifier cette personne':resp?'Inscrire une personne':'M’inscrire';
  $('ok').textContent=p?'Enregistrer':resp?'Inscrire':'M’inscrire';$('annule').hidden=!p;
}
const vider=()=>['nom','prenom','jour','mois'].forEach(i=>$(i).value='');


/* ---------- Entrée avec le code ---------- */
function montrer(dedans){
  $('entree').hidden=dedans;
  /* Page du code : on retire le gâteau pour que le champ soit visible tout de suite */
  $('gateau').hidden=!dedans;document.querySelector('header').style.paddingBottom=dedans?'':'26px';document.querySelector('main').classList.toggle('chef',resp&&!!SERVICE);document.querySelector('main').hidden=!dedans;$('pied').hidden=!dedans;
  $('annee').hidden=!resp;$('cinst').hidden=!resp||installe;
  document.querySelector('main').classList.toggle('seul',!resp);modeEdition(null);
  $('sortir').textContent=!LIBRE?'Changer de code':resp?'Quitter l’espace responsable':'Espace responsable';
  $('role').textContent=resp?'Tu es responsable de ce registre.':'Seuls les responsables voient les anniversaires. Une erreur dans ton inscription ? Préviens-les.';
  $('zimp').hidden=$('imp').hidden=!resp;$('tio').textContent=resp?'Importer ou exporter':'Exporter la liste';
}
function formulaire(valeur,message){
  $('suite').textContent=LIBRE?'Réservé aux responsables.':'Entre le code du groupe pour ouvrir la liste.';
  document.querySelector('#entree h2').textContent=LIBRE?'Espace responsable':'Entrer dans le registre';
  $('lcode').textContent=LIBRE?'Code responsable':'Code du groupe ou code responsable';
  $('retour').hidden=!LIBRE;$('code').type=LIBRE?'password':'text';$('okcode').disabled=false;$('code').value=valeur;montrer(false);$('mcode').textContent=message;
}
/* Le lien #responsable ouvre la page du code ; sans lui, on est membre */
const PAGE='responsable',membre=()=>{history.replaceState(null,'',location.pathname);location.reload()};
$('retour').onclick=membre;
async function entrer(){
    $('suite').textContent='Ouverture du registre…';
  try{
    const e=await appel('entrer');resp=e.responsable;clePublique=e.cle;pret=true;dessiner();
    /* Avec l'entrée libre, le code responsable n'est jamais gardé : il faut le taper à chaque entrée */
    if(SERVICE)await retenir(LIBRE||code);montrer(true);etatNotif();
  }catch(e){
    if(e.acces){
      code='';if(!LIBRE)await retenir('');
    }
    formulaire(code===LIBRE?'':code,e.message);
  }
}
$('fcode').addEventListener('submit',async ev=>{
  ev.preventDefault();code=$('code').value.trim().toUpperCase();if(!code)return;
  $('okcode').disabled=true;$('mcode').textContent='Vérification…';await entrer();$('okcode').disabled=false;
});
$('sortir').onclick=async()=>{
  if(LIBRE){if(resp)return membre();location.hash=PAGE;return}
  try{const s=await abonnement();if(s){await appel('desabonner',{adresse:s.endpoint});await s.unsubscribe()}}
  catch(e){return toast(e.message)}
  await retenir('');location.reload();
};
let vu=Date.now();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pret&&resp&&Date.now()-vu>60000){vu=Date.now();appel('entrer').catch(()=>{})}});

/* ---------- Inscription, modification, suppression ---------- */
$('form').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const net=i=>$(i).value.trim().replace(/;/g,' ').replace(/\s+/g,' '),nb=i=>/^\d+$/.test(net(i))?+net(i):NaN;
  const p={nom:net('nom').toLocaleUpperCase('fr'),prenom:net('prenom'),jour:nb('jour'),mois:nb('mois')};
  const faux=(i,t)=>{dire(t,true);$(i).focus()};
  if(!p.nom)return faux('nom','Écris le nom.');
  if(!p.prenom)return faux('prenom','Écris le prénom.');
  if(!dateValide(p.jour,p.mois))return faux(p.mois>=1&&p.mois<=12?'jour':'mois',"Cette date n'existe pas. Exemple : jour 25, mois 12.");
  $('ok').disabled=true;dire('Enregistrement…');
  try{
    const modif=edit;
    await appel(modif?'modifier':'inscrire',{id:modif,personne:p});
    dire(!resp?'C’est noté, '+p.prenom+' ! Anniversaire le '+p.jour+' '+MOIS[p.mois-1]+'.':p.prenom+' '+p.nom+(modif?' : modification enregistrée.':' : inscription enregistrée.'));
    vider();modeEdition(null);
  }catch(e){dire(e.message,true)}
  $('ok').disabled=false;
});
$('annule').onclick=()=>{vider();modeEdition(null);dire('')};

$('liste').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  const p=gens.find(g=>g.id===(b.dataset.e||b.dataset.s));if(!p)return;
  if(b.dataset.e){
    modeEdition(p);for(const i of['nom','prenom','jour','mois'])$(i).value=p[i];
    dire('');$('tf').scrollIntoView({block:'start'});$('nom').focus({preventScroll:true});return;
  }
  b.disabled=true;
  try{await appel('supprimer',{id:p.id});if(edit===p.id){vider();modeEdition(null)}toast(p.prenom+' '+p.nom+' : supprimé.',true);efface=p}
  catch(x){b.disabled=false;toast(x.message)}
};
$('bougies').onclick=e=>{const b=e.target.closest('button');if(!b||!pret)return;filtre=filtre===+b.dataset.m?0:+b.dataset.m;dessiner();if(filtre)$('tl').scrollIntoView({block:'start'})};
$('tous').onclick=()=>{filtre=0;dessiner()};
$('q').oninput=dessiner;

function toast(t,annulable){
  clearTimeout(minuteur);$('tt').textContent=t;$('ta').hidden=!annulable;$('toast').hidden=false;
  minuteur=setTimeout(()=>{$('toast').hidden=true;efface=null},8000);
}
$('ta').onclick=async()=>{
  const p=efface;if(!p)return;efface=null;$('toast').hidden=true;
  try{await appel('inscrire',{personne:p})}catch(x){toast(x.message)}
};

/* ---------- Import et export ---------- */
/* Une ligne : NOM;Prénom;JJ/MM ou NOM;Prénom;JJ;MM */
$('imp').onclick=async()=>{
  const bonnes=[],rate=[];
  for(const l of $('lot').value.split(/\r?\n/).filter(l=>l.trim())){
    const c=l.replace(/^\ufeff/,'').split(/[;\t]/).map(x=>x.trim().replace(/^"(.*)"$/,'$1')),d=c.slice(2).join('/').match(/^(\d{1,2})\/(\d{1,2})\/?$/);
    const p=d&&{nom:c[0],prenom:c[1],jour:+d[1],mois:+d[2]};
    if(p&&p.nom&&p.prenom&&dateValide(p.jour,p.mois))bonnes.push(p);else rate.push(l);
  }
  if(!bonnes.length){$('mio').textContent='Aucune ligne correcte. Exemple : DOSSOU;Amina;25/12';return}
  $('imp').disabled=true;$('mio').textContent='Import en cours…';
  try{
    const r=await appel('importer',{personnes:bonnes});
    $('lot').value=rate.join('\n');
    $('mio').textContent='Importées : '+r.ajoutees+'. Déjà inscrites : '+r.ignorees+'. Lignes incorrectes : '+rate.length+(rate.length?' (laissées dans la case pour correction).':'.');
  }catch(e){$('mio').textContent=e.message}
  $('imp').disabled=false;
};
const deux=n=>String(n).padStart(2,'0');
$('cop').onclick=async()=>{
  const t=MOIS.map((m,i)=>{const g=gens.filter(p=>p.mois===i+1);return g.length?m.toUpperCase()+'\n'+g.map(p=>deux(p.jour)+' : '+p.prenom+' '+p.nom).join('\n'):''}).filter(Boolean).join('\n\n');
  try{await navigator.clipboard.writeText(t);$('mio').textContent='Liste copiée, prête à coller dans WhatsApp.'}
  catch{$('mio').textContent='Copie refusée par le navigateur. Utilise le téléchargement.'}
};

$('csv').onclick=()=>{
  const s=v=>{v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const t='\ufeffNom;Prénom;Jour;Mois\r\n'+gens.map(p=>[s(p.nom),s(p.prenom),p.jour,p.mois].join(';')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv'}));a.download='anniversaires.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};

/* ---------- Notifications (responsables seulement) ---------- */
const iPhone=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installe=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const possible='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const sw=possible||'serviceWorker'in navigator?navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null):Promise.resolve(null);
const abonnement=async()=>possible?(await sw)?.pushManager.getSubscription():null;
const octets=c=>Uint8Array.from(atob(c.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-c.length%4)%4)),x=>x.charCodeAt(0));

async function etatNotif(){
  $('cnot').hidden=!resp||!clePublique;if(!resp||!clePublique)return;
  const s=await abonnement();
  if(s)await appel('abonner',{adresse:s.endpoint}).catch(()=>{});
  $('bnot').hidden=!possible;$('btest').hidden=!s;
  $('bnot').textContent=s?'Désactiver':'Activer sur cet appareil';
  $('tnot').textContent=!possible?(iPhone?'Sur iPhone, installe d’abord l’application (voir plus bas), puis ouvre-la depuis l’écran d’accueil.':'Ce navigateur ne permet pas les notifications. Utilise Chrome.')
    :s?'Activées. Chaque matin où il y a un anniversaire, le jour même ou le lendemain, cet appareil est prévenu.'
    :'Reçois un message le matin quand il y a un anniversaire le jour même ou le lendemain, même si l’application est fermée.';
}
$('bnot').onclick=async()=>{
  $('bnot').disabled=true;$('mnot').textContent='';
  try{
    const s=await abonnement();
    if(s){await appel('desabonner',{adresse:s.endpoint});await s.unsubscribe()}
    else{
      if(await Notification.requestPermission()!=='granted')throw new Error('Notifications refusées. Autorise-les pour ce site dans les réglages du navigateur.');
      const r=await sw;if(!r)throw new Error('Ce navigateur ne permet pas les notifications.');
      let n;try{n=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:octets(clePublique)})}
      catch{throw new Error('L’activation a échoué. Vérifie Internet et réessaie.')}
      try{await appel('abonner',{adresse:n.endpoint})}catch(e){await n.unsubscribe();throw e}
    }
  }catch(e){$('mnot').textContent=e.message}
  await etatNotif();$('bnot').disabled=false;
};
$('btest').onclick=async()=>{
  $('btest').disabled=true;$('mnot').textContent='Envoi…';
  try{await appel('essai',{adresse:(await abonnement())?.endpoint});$('mnot').textContent='Essai envoyé. Il arrive dans quelques secondes.'}
  catch(e){$('mnot').textContent=e.message}
  $('btest').disabled=false;
};

/* ---------- Installation ---------- */
$('tinst').textContent=iPhone?'Dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Au premier lancement, entre de nouveau le code.':'Dans Chrome, ouvre le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».';
addEventListener('beforeinstallprompt',e=>{e.preventDefault();invite=e;$('binst').hidden=false;$('tinst').textContent='Ajoute l’application sur cet appareil, avec son icône.'});
addEventListener('appinstalled',()=>{$('cinst').hidden=true});
$('binst').onclick=async()=>{if(!invite)return;invite.prompt();await invite.userChoice;invite=null;$('binst').hidden=true};

/* ---------- Démarrage ---------- */
/* Un lien ne peut jamais contenir le code responsable. Sans entrée libre, #CODE reste possible pour le groupe. */
const lireHash=()=>{try{return decodeURIComponent(location.hash.slice(1)).trim()}catch{return ''}};
const pageCode=()=>LIBRE&&lireHash().toLowerCase()===PAGE;
if(!pageCode()&&location.hash){if(!LIBRE)code=lireHash().toUpperCase();history.replaceState(null,'',location.pathname)}
addEventListener('hashchange',()=>{if(pageCode()&&!resp){formulaire('','');$('code').focus()}else if(LIBRE&&!pageCode())membre()});
dessiner();
if(!SERVICE){$('essai').hidden=false;$('sortir').hidden=true;$('role').hidden=true}
if(pageCode())formulaire('','');
else if(code||!SERVICE)entrer();else formulaire('','');
}
