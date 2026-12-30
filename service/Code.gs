/**
 * Registre des anniversaires : service gratuit, dans le compte Google du propriétaire.
 * À coller dans une feuille Google vide : Extensions > Apps Script. Lancer « installer » une fois,
 * puis Déployer > Nouveau déploiement > Application Web (exécuter en tant que : moi ; accès : tout le monde).
 * La feuille contient les codes d'accès : elle doit rester privée.
 */
const FUSEAU = 'Africa/Porto-Novo';
const MAX_PERSONNES = 2000;
const MOIS_JOURS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/* ---------- Installation et menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Anniversaires')
    .addItem('Ajouter un responsable', 'ajouterResponsable')
    .addItem('Envoyer les rappels maintenant', 'rappels').addToUi();
}

/** À lancer une seule fois. La relancer ne change ni les codes ni la liste. */
function installer() {
  const f = SpreadsheetApp.getActiveSpreadsheet();
  if (!f.getSheetByName('Accès')) {
    const p = f.getSheets()[0].setName('Personnes');
    p.getRange('A:E').setNumberFormat('@');
    p.getRange(1, 1, 1, 5).setValues([['Nom', 'Prénom', 'Jour', 'Mois', 'Inscrit le']]).setFontWeight('bold');
    p.setFrozenRows(1);
    const a = f.insertSheet('Accès');
    a.getRange('A:E').setNumberFormat('@');
    a.getRange(1, 1, 1, 5).setValues([['Nom', 'Code', 'Rôle (groupe / responsable)', 'Actif (écrire non pour bloquer)', 'E-mail pour les rappels (facultatif)']]).setFontWeight('bold');
    a.setFrozenRows(1);
    a.appendRow(['Tout le groupe', nouveauCode_(), 'groupe', 'oui', '']);
    a.appendRow(['Administrateur', nouveauCode_(), 'responsable', 'oui', '']);
    const n = f.insertSheet('Appareils');
    n.getRange('A:C').setNumberFormat('@');
    n.getRange(1, 1, 1, 3).setValues([['Adresse de notification (ne pas modifier)', 'Accès', 'Dernier envoi']]).setFontWeight('bold');
    n.setFrozenRows(1);
  }
  cles_();
  // Deux passages chaque matin : le second rattrape un échec du premier, sans doublon.
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  [6, 8].forEach(h => ScriptApp.newTrigger('rappels').timeBased().inTimezone(FUSEAU).everyDays(1).atHour(h).create());
}

function ajouterResponsable() {
  const ui = SpreadsheetApp.getUi(), rep = ui.prompt('Nom du responsable ?'), nom = texte_(rep.getResponseText());
  if (rep.getSelectedButton() !== ui.Button.OK || !nom) return;
  if (acces_().some(a => a.nom === nom)) { ui.alert('Ce nom existe déjà. Choisis-en un autre.'); return; }
  const code = nouveauCode_();
  onglet_('Accès').appendRow([nom, code, 'responsable', 'oui', '']);
  ui.alert('Code de ' + nom + ' : ' + code + '\nEnvoie-le-lui en privé.');
}

/* ---------- Réponses à l'application ---------- */

function doGet() { return sortie_({ ok: true, service: 'Registre des anniversaires' }); }

function doPost(e) {
  let rep;
  try { rep = traiter_(JSON.parse(e.postData.contents)); }
  catch (err) {
    rep = { ok: false, erreur: err.public ? err.message : 'Problème côté serveur. Réessaie dans un instant.', code: err.acces ? 'acces' : '' };
    if (!err.public) console.error(err);
  }
  return sortie_(rep);
}

function traiter_(q) {
  const code = String(q.code || '').trim().toUpperCase();
  const qui = code && acces_().find(a => a.actif && a.code === code);
  if (!qui) { Utilities.sleep(1000); const e = refus_('Code inconnu ou désactivé.'); e.acces = true; throw e; }
  const chef = qui.role === 'responsable';
  if (['importer', 'modifier', 'supprimer', 'abonner', 'essai'].indexOf(q.action) >= 0 && !chef) throw refus_('Action réservée aux responsables.');

  switch (q.action) {
    case 'entrer': return { ok: true, responsable: chef, nom: qui.nom, cle: chef ? cles_().publique : '', liste: chef ? liste_() : null };
    case 'inscrire': {
      const r = inscrire_([q.personne], true);
      return chef ? r : { ok: true };   // un membre s'inscrit, mais ne reçoit jamais la liste
    }
    case 'importer': return inscrire_(Array.isArray(q.personnes) ? q.personnes.slice(0, MAX_PERSONNES) : [], false);
    case 'modifier': return modifier_(q.id, personne_(q.personne));
    case 'supprimer': return supprimer_(q.id);
    case 'abonner': return abonner_(q.adresse, qui.nom);
    case 'desabonner': verrou_(() => oublier_(String(q.adresse))); return { ok: true };
    case 'essai': return essai_(q.adresse, qui.nom);
    case 'rappel': return rappel_(q.adresse);
  }
  throw refus_('Demande inconnue.');
}

/* ---------- Les personnes ---------- */

/** Vérifie une personne. Renvoie null si une information est fausse. */
function personne_(b) {
  b = b || {};
  const nom = texte_(b.nom).toUpperCase(), prenom = texte_(b.prenom), jour = Number(b.jour), mois = Number(b.mois);
  if (!nom || !prenom || !(mois >= 1 && mois <= 12) || mois % 1 || jour % 1 || !(jour >= 1 && jour <= MOIS_JOURS[mois - 1])) return null;
  const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return { id: [plat(nom), plat(prenom), jour, mois].join(';'), nom: nom, prenom: prenom, jour: jour, mois: mois };
}

/** Les lignes correctes de la feuille, avec leur numéro. On peut donc aussi la remplir à la main. */
function lignes_() {
  return onglet_('Personnes').getDataRange().getDisplayValues().slice(1)
    .map((v, i) => { const p = personne_({ nom: v[0], prenom: v[1], jour: v[2], mois: v[3] }); if (p) p.ligne = i + 2; return p; }).filter(Boolean);
}
function liste_() { return lignes_().map(p => ({ id: p.id, nom: p.nom, prenom: p.prenom, jour: p.jour, mois: p.mois })); }

function inscrire_(brutes, seule) {
  let ajoutees = 0, ignorees = 0;
  verrou_(() => {
    const connues = {}, nouvelles = [], actuelles = lignes_();
    actuelles.forEach(p => { connues[p.id] = true; });
    const date = Utilities.formatDate(new Date(), FUSEAU, 'yyyy-MM-dd HH:mm');
    brutes.forEach(b => {
      const p = personne_(b);
      if (seule && !p) throw refus_('Nom, prénom ou date incorrect.');
      if (seule && connues[p.id]) throw refus_('Cette personne est déjà inscrite.');
      if (!p || connues[p.id]) { ignorees++; return; }
      if (actuelles.length + nouvelles.length >= MAX_PERSONNES) throw refus_('Le registre est plein.');
      connues[p.id] = true;
      nouvelles.push([p.nom, p.prenom, String(p.jour), String(p.mois), date]);
    });
    ajoutees = nouvelles.length;
    if (ajoutees) {
      const o = onglet_('Personnes'), debut = o.getLastRow() + 1;
      if (debut + ajoutees - 1 > o.getMaxRows()) o.insertRowsAfter(o.getMaxRows(), ajoutees);
      o.getRange(debut, 1, ajoutees, 5).setNumberFormat('@').setValues(nouvelles);
    }
  });
  return { ok: true, ajoutees: ajoutees, ignorees: ignorees, liste: liste_() };
}

function modifier_(id, p) {
  if (!p) throw refus_('Nom, prénom ou date incorrect.');
  verrou_(() => {
    const l = lignes_();
    if (p.id !== id && l.some(x => x.id === p.id)) throw refus_('Cette personne est déjà inscrite.');
    onglet_('Personnes').getRange(trouver_(l, id).ligne, 1, 1, 4).setValues([[p.nom, p.prenom, String(p.jour), String(p.mois)]]);
  });
  return { ok: true, liste: liste_() };
}
function supprimer_(id) {
  verrou_(() => onglet_('Personnes').deleteRow(trouver_(lignes_(), id).ligne));
  return { ok: true, liste: liste_() };
}
function trouver_(l, id) {
  const p = l.find(x => x.id === id);
  if (!p) throw refus_('Personne introuvable. Recharge la page.');
  return p;
}

/* ---------- Les rappels du matin ---------- */

/** Personnes fêtées dans n jours. Les natifs du 29 février sont fêtés le 28 les années non bissextiles. */
function fetes_(n) {
  const a = Utilities.formatDate(new Date(), FUSEAU, 'yyyy-MM-dd').split('-').map(Number);
  const d = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)), jour = d.getUTCDate(), mois = d.getUTCMonth() + 1;
  const bissextile = new Date(Date.UTC(d.getUTCFullYear(), 2, 0)).getUTCDate() === 29;
  return lignes_().filter(p => p.mois === mois && (p.jour === jour || (mois === 2 && jour === 28 && !bissextile && p.jour === 29)));
}

function message_() {
  const noms = l => l.slice(0, 5).map(p => p.prenom + ' ' + p.nom).join(', ') + (l.length > 5 ? ' et ' + (l.length - 5) + ' de plus' : '');
  const auj = fetes_(0), demain = fetes_(1);
  if (auj.length) return { titre: auj.length > 1 ? 'Anniversaires aujourd’hui' : 'Anniversaire aujourd’hui', texte: noms(auj) + (demain.length ? '\nDemain : ' + noms(demain) : '') };
  if (demain.length) return { titre: demain.length > 1 ? 'Anniversaires demain' : 'Anniversaire demain', texte: noms(demain) };
  return null;
}

/** Lancée chaque matin par Google. Un appareil ou un e-mail déjà servi aujourd'hui est sauté. */
function rappels() {
  const m = message_(), jour = Utilities.formatDate(new Date(), FUSEAU, 'yyyy-MM-dd');
  if (!m) return;
  const actifs = acces_().filter(a => a.actif && a.role === 'responsable'), memo = PropertiesService.getScriptProperties();
  // Par petits groupes : chaque téléphone réveillé vient ensuite demander le texte au service.
  const attente = appareils_().filter(a => a.dernier !== jour && actifs.some(r => r.nom === a.nom)), jetons = {};
  for (let i = 0; i < attente.length; i += 20) {
    if (i) Utilities.sleep(3000);
    const lot = attente.slice(i, i + 20), resultats = pousserLot_(lot.map(a => a.adresse), jetons);
    verrou_(() => {
      const o = onglet_('Appareils'), perdus = [];
      appareils_().forEach(x => {
        const k = lot.findIndex(a => a.adresse === x.adresse);
        if (k < 0) return;
        if (resultats[k] === 'ok') o.getRange(x.ligne, 3).setValue(jour);
        if (resultats[k] === 'expire') perdus.push(x.ligne);
      });
      perdus.reverse().forEach(n => o.deleteRow(n));
    });
  }
  const faits = JSON.parse(memo.getProperty('mails') || '{}'), envoyes = faits.jour === jour ? faits.a : [];
  actifs.filter(r => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(r.mail) && envoyes.indexOf(r.mail) < 0).forEach(r => {
    try { MailApp.sendEmail(r.mail, m.titre, m.texte); envoyes.push(r.mail); memo.setProperty('mails', JSON.stringify({ jour: jour, a: envoyes })); }
    catch (e) { console.error(e); }
  });
}

/* ---------- Les appareils abonnés ---------- */

function appareils_() {
  return onglet_('Appareils').getDataRange().getDisplayValues().slice(1)
    .map((v, i) => ({ ligne: i + 2, adresse: v[0], nom: v[1], dernier: v[2] })).filter(a => a.adresse);
}
/** On n'accepte que les vrais services de notification des navigateurs. */
function adresseValide_(a) {
  return typeof a === 'string' && a.length < 1000 &&
    /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\/[\x21-\x7e]+$/.test(a);
}
function abonner_(adresse, nom) {
  if (!adresseValide_(adresse)) throw refus_('Ce navigateur ne permet pas les notifications.');
  verrou_(() => {
    const a = appareils_().find(x => x.adresse === adresse);
    if (!a) onglet_('Appareils').appendRow([adresse, nom, '']);
    else if (a.nom !== nom) onglet_('Appareils').getRange(a.ligne, 2).setValue(nom);
  });
  return { ok: true };
}
function oublier_(adresse) {
  const a = appareils_().find(x => x.adresse === adresse);
  if (a) onglet_('Appareils').deleteRow(a.ligne);
}
function essai_(adresse, nom) {
  if (!appareils_().some(a => a.adresse === adresse && a.nom === nom)) throw refus_('Cet appareil n’est plus abonné. Désactive puis réactive.');
  CacheService.getScriptCache().put('essai' + empreinte_(adresse), '1', 120);
  if (pousserLot_([adresse], {})[0] !== 'ok') throw refus_('L’envoi a échoué. Désactive, réactive, puis réessaie.');
  return { ok: true };
}
/** Le téléphone, réveillé par la notification, demande ici ce qu'il doit afficher. */
function rappel_(adresse) {
  // Seul un appareil activé par un responsable peut connaître les noms. Son adresse est secrète et sert de preuve.
  const a = appareils_().find(x => x.adresse === adresse);
  if (!a || !acces_().some(r => r.actif && r.role === 'responsable' && r.nom === a.nom)) throw refus_('Action réservée aux responsables.');
  const c = CacheService.getScriptCache(), k = 'essai' + empreinte_(String(adresse));
  if (c.get(k)) { c.remove(k); return { ok: true, titre: 'Les notifications marchent', texte: 'Tu recevras ici les anniversaires du jour et du lendemain.' }; }
  const cle = 'message' + Utilities.formatDate(new Date(), FUSEAU, 'yyyy-MM-dd');
  let m = c.get(cle);
  if (m) m = JSON.parse(m); else { m = message_(); c.put(cle, JSON.stringify(m), 60); }
  return { ok: true, titre: m ? m.titre : 'Registre des anniversaires', texte: m ? m.texte : 'Ouvre l’application pour voir la liste.' };
}

/** Réveille des appareils. Pour chacun : « ok », « expire » (il s'est désabonné) ou « echec ». */
function pousserLot_(adresses, jetons) {
  const c = cles_();
  const demandes = adresses.map(adresse => {
    const aud = adresse.match(/^https:\/\/[^\/]+/)[0];
    if (!jetons[aud]) jetons[aud] = jeton_({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://registre-anniversaire.github.io' }, c.privee);
    return { url: adresse, method: 'post', payload: '', muteHttpExceptions: true, followRedirects: false,
      headers: { TTL: '43200', Urgency: 'high', Authorization: 'vapid t=' + jetons[aud] + ', k=' + c.publique } };
  });
  const lire = r => {
    const n = r.getResponseCode();
    if (n >= 200 && n < 300) return 'ok';
    if (n === 404 || n === 410) return 'expire';
    console.error('Notification refusée : ' + n);
    return 'echec';
  };
  try { return UrlFetchApp.fetchAll(demandes).map(lire); }
  catch (e) {
    // Une seule adresse injoignable fait échouer tout le lot : on reprend une par une.
    return demandes.map(d => { try { return lire(UrlFetchApp.fetchAll([d])[0]); } catch (x) { console.error(x); return 'echec'; } });
  }
}

/* ---------- Signature des notifications (courbe P-256, absente d'Apps Script) ---------- */

const B = h => BigInt('0x' + h), ZERO = BigInt(0), UN = BigInt(1), DEUX = BigInt(2), TROIS = BigInt(3);
const P = B('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
const N = B('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const G = [B('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];

function mod_(a, m) { const r = a % m; return r < ZERO ? r + m : r; }
function inverse_(a, m) {
  let r = m, s = mod_(a, m), t = ZERO, u = UN;
  while (s > ZERO) { const q = r / s; [r, s] = [s, r - q * s]; [t, u] = [u, t - q * u]; }
  return mod_(t, m);
}
function somme_(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (a[0] === b[0] && mod_(a[1] + b[1], P) === ZERO) return null;
  const l = a[0] === b[0] ? mod_((TROIS * a[0] * a[0] - TROIS) * inverse_(DEUX * a[1], P), P) : mod_((b[1] - a[1]) * inverse_(b[0] - a[0], P), P);
  const x = mod_(l * l - a[0] - b[0], P);
  return [x, mod_(l * (a[0] - x) - a[1], P)];
}
function produit_(k, pt) { let r = null; while (k > ZERO) { if (k & UN) r = somme_(r, pt); pt = somme_(pt, pt); k >>= UN; } return r; }
function hex_(n) { return ('0'.repeat(64) + n.toString(16)).slice(-64); }
function nombre_(octets) { return B(octets.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('')); }
function web64_(v) { return (typeof v === 'string' ? Utilities.base64EncodeWebSafe(v, Utilities.Charset.UTF_8) : Utilities.base64EncodeWebSafe(v)).replace(/=+$/, ''); }
function octets_(hex) { return hex.match(/../g).map(h => { const b = parseInt(h, 16); return b > 127 ? b - 256 : b; }); }
function hache_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8); }
function hasard_(sel) {
  let k = ZERO;
  while (k === ZERO || k >= N) k = nombre_(hache_(sel + Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()));
  return k;
}

/** Les deux clés sont créées une seule fois : les changer couperait les abonnements. */
function cles_() {
  const m = PropertiesService.getScriptProperties();
  let j = m.getProperty('cles');
  if (!j) verrou_(() => {
    j = m.getProperty('cles');
    if (j) return;
    const d = hasard_('cle'), q = produit_(d, G);
    j = JSON.stringify({ privee: hex_(d), publique: web64_(octets_('04' + hex_(q[0]) + hex_(q[1]))) });
    m.setProperty('cles', j);
  });
  return JSON.parse(j);
}
function jeton_(contenu, privee) {
  const texte = web64_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + web64_(JSON.stringify(contenu));
  const z = nombre_(hache_(texte)), d = B(privee);
  let r = ZERO, s = ZERO;
  while (r === ZERO || s === ZERO) {
    const k = hasard_(privee + texte);
    r = mod_(produit_(k, G)[0], N);
    s = mod_(inverse_(k, N) * (z + r * d), N);
  }
  return texte + '.' + web64_(octets_(hex_(r) + hex_(s)));
}

/* ---------- Outils ---------- */

function acces_() {
  return onglet_('Accès').getDataRange().getDisplayValues().slice(1)
    .map(v => ({ nom: v[0].trim(), code: v[1].trim().toUpperCase(), role: v[2].trim().toLowerCase(), actif: v[3].trim().toLowerCase() !== 'non', mail: v[4].trim() }))
    .filter(a => a.nom && a.code.length >= 8);
}
function onglet_(n) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); }
function verrou_(f) {
  const v = LockService.getScriptLock(); v.waitLock(20000);
  try { f(); SpreadsheetApp.flush(); } finally { v.releaseLock(); }
}
/** Texte simple, sur une ligne, jamais interprété comme une formule par la feuille. */
function texte_(s) { return String(s || '').normalize('NFC').replace(/[\s;\u0000-\u001f]+/g, ' ').replace(/^[\s=+\-@']+/, '').trim().slice(0, 60); }
function empreinte_(s) { return web64_(hache_(s)); }
function nouveauCode_() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return hache_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 10).map(b => abc[(b & 255) % abc.length]).join('');
}
function refus_(m) { const e = new Error(m); e.public = true; return e; }
function sortie_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
