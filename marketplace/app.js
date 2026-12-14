"use strict";

// ---------------------------------------------------------------------------
// Données de démonstration
// ---------------------------------------------------------------------------

const ZONES = [
  { id: "fidjrosse", nom: "Fidjrossè (pilote)", active: true },
  { id: "cotonou", nom: "Cotonou — autre quartier", active: false },
  { id: "calavi", nom: "Godomey / Abomey-Calavi", active: false },
  { id: "seme", nom: "Sèmè-Podji / Agblangandan", active: false },
  { id: "porto", nom: "Porto-Novo", active: false },
];

// Grille des tarifs de livraison (FCFA) — taille de l'objet × zone.
// Étalonnage : zem de rue 200–700 F en ville, colis standard Le Coursier
// 1 000 F intra-Cotonou / 1 500 F Calavi / 3 000 F Porto-Novo.
// Taille S et M : livraison à moto (zem) ; taille G : tricycle (obligatoire pour
// les objets volumineux, d'où le tarif plus élevé).
const TARIFS = {
  fidjrosse: { S: 500, M: 1000, G: 2500 },
  cotonou: { S: 700, M: 1200, G: 3000 },
  calavi: { S: 1000, M: 1500, G: 3500 },
  seme: { S: 1000, M: 1500, G: 3500 },
  porto: { S: 1500, M: 2500, G: 4500 },
};

const TAILLES = {
  S: "Petit objet (téléphone, accessoires…)",
  M: "Moyen objet (électroménager léger…)",
  G: "Gros objet (meuble, réfrigérateur…) — tricycle",
};

// Supplément au-delà de la zone de référence : 100 F/km routier,
// majoration +500 F le dimanche et les jours fériés.
const SUPPLEMENT_KM = 100;
const MAJORATION_FERIE = 500;

// Flotte de livreurs (zone pilote). tailleMax : plus gros objet transportable.
const LIVREURS_INIT = [
  { id: "l1", nom: "Alain D.", vehicule: "Moto", tailleMax: "M", zone: "Fidjrossè", dispo: true, courses: 142, note: 4.9 },
  { id: "l2", nom: "Serge K.", vehicule: "Moto", tailleMax: "M", zone: "Fidjrossè", dispo: true, courses: 87, note: 4.6 },
  { id: "l3", nom: "Espoir T.", vehicule: "Tricycle", tailleMax: "G", zone: "Fidjrossè", dispo: true, courses: 35, note: 4.8 },
  { id: "l4", nom: "Nadia A.", vehicule: "Moto", tailleMax: "M", zone: "Fidjrossè", dispo: true, courses: 12, note: 4.3 },
];

const estAnnonceVendeur = (id) => typeof id === "string" && id.startsWith("u");

const VENDEURS = {
  v1: { nom: "Rachidou Électronique", note: 4.8, avis: 126, serieux: true },
  v2: { nom: "Maison Kansou", note: 4.5, avis: 54, serieux: true },
  v3: { nom: "Junior Tech", note: 3.9, avis: 11, serieux: false },
  v4: { nom: "Votre boutique", note: 0, avis: 0, serieux: false },
};

const ANNONCES = [
  {
    id: "a1",
    titre: "iPhone 12 — 64 Go, très bon état",
    prix: 185000,
    taille: "S",
    zone: "fidjrosse",
    vendeur: "v1",
    categorie: "electronique",
    livrable: true,
    livraisonOfferte: false,
    verifieDepot: true,
    desc: "iPhone 12 64 Go, batterie à 89 %, aucun rayure sur l'écran. Avec chargeur et coque.",
    photosVendeur: { fond: "linear-gradient(135deg,#64748b,#334155)", texte: "Photo du vendeur — iPhone 12 face avant" },
    photosEquipe: [
      { fond: "linear-gradient(135deg,#059669,#065f46)", texte: "Photo équipe — iPhone 12, allumé, écran testé", date: "13/12", ref: "PH-0231" },
      { fond: "linear-gradient(135deg,#059669,#065f46)", texte: "Photo équipe — iPhone 12, arrière et ports", date: "13/12", ref: "PH-0232" },
    ],
  },
  {
    id: "a2",
    titre: "Réfrigérateur LG 200 L",
    prix: 210000,
    taille: "G",
    zone: "fidjrosse",
    vendeur: "v2",
    categorie: "electromenager",
    livrable: true,
    livraisonOfferte: true,
    verifieDepot: false,
    desc: "Réfrigérateur LG deux portes, froid en très bon état, contrôle sur place avant livraison.",
    photosVendeur: { fond: "linear-gradient(135deg,#94a3b8,#475569)", texte: "Photo du vendeur — Réfrigérateur LG" },
    photosEquipe: [],
  },
  {
    id: "a3",
    titre: "Casque Bluetooth JBL Tune 510",
    prix: 15000,
    taille: "S",
    zone: "fidjrosse",
    vendeur: "v3",
    categorie: "electronique",
    livrable: true,
    livraisonOfferte: false,
    verifieDepot: true,
    desc: "Casque sans fil JBL, autonomie 40 h, neuf sous blister.",
    photosVendeur: { fond: "linear-gradient(135deg,#78716c,#44403c)", texte: "Photo du vendeur — Casque JBL" },
    photosEquipe: [
      { fond: "linear-gradient(135deg,#059669,#065f46)", texte: "Photo équipe — Casque JBL, blister scellé", date: "12/12", ref: "PH-0227" },
    ],
  },
];

// ---------------------------------------------------------------------------
// État (persisté en localStorage)
// ---------------------------------------------------------------------------

let zoneActive = "fidjrosse";
let commandes = [];
let annoncesUtilisateur = [];
let compteurAnnonces = 0;
let livreurs = LIVREURS_INIT.map((l) => ({ ...l }));

function toutesAnnonces() {
  return ANNONCES.concat(annoncesUtilisateur);
}

function chargerEtat() {
  try {
    const brut = localStorage.getItem("kole-market");
    if (brut) {
      const etat = JSON.parse(brut);
      commandes = etat.commandes || [];
      zoneActive = etat.zoneActive || "fidjrosse";
      annoncesUtilisateur = etat.annoncesUtilisateur || [];
      compteurAnnonces = etat.compteurAnnonces || annoncesUtilisateur.length;
      if (Array.isArray(etat.livreurs) && etat.livreurs.length) {
        livreurs = etat.livreurs;
      }
    }
  } catch (e) {
    commandes = [];
  }
}

function sauverEtat() {
  localStorage.setItem(
    "kole-market",
    JSON.stringify({ commandes, zoneActive, annoncesUtilisateur, compteurAnnonces, livreurs })
  );
}

function libererLivreur(commande) {
  if (!commande.livreurId) return;
  const l = livreurs.find((x) => x.id === commande.livreurId);
  if (l) l.dispo = true;
  commande.livreurId = null;
  commande.livreur = null;
}

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

const fcfa = (n) => n.toLocaleString("fr-FR") + " FCFA";
const etoiles = (note) => "★".repeat(Math.round(note)) + "☆".repeat(5 - Math.round(note));
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let vue = "home";
let annonceCourante = null;
let paiementEnCours = null;

function badgeSerieux(vendeur) {
  return vendeur.serieux
    ? '<span class="badge badge-vendeur-serieux">✓ Vendeur sérieux</span>'
    : '<span class="badge badge-non-certifie">Nouveau vendeur</span>';
}

function badgeCertifie(annonce) {
  return annonce.photosEquipe.length > 0
    ? '<span class="badge badge-certifie">✔ Certifié</span>'
    : '<span class="badge badge-non-certifie">Non certifié</span>';
}

function badgeLivraison(annonce) {
  if (!annonce.livrable) return "";
  return annonce.livraisonOfferte
    ? '<span class="badge badge-livraison-offerte">Livraison offerte par le vendeur</span>'
    : "";
}

function badgeControle(annonce) {
  return annonce.verifieDepot
    ? '<span class="badge badge-verifie-depot">Vérifié par nous au dépôt</span>'
    : '<span class="badge badge-verifie-depot">Contrôlé sur place avant livraison</span>';
}

// ---------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------

function vueAccueil() {
  const annonces = toutesAnnonces().filter((a) => a.zone === zoneActive);
  return `
    <div class="intro">
      <h1>Achetez en confiance à Cotonou</h1>
      <p>Votre argent reste bloqué chez nous jusqu'à la livraison confirmée. Le vendeur n'est payé qu'après.</p>
    </div>
    <div class="zones">
      ${ZONES.map(
        (z) =>
          `<button data-zone="${z.id}" class="${z.id === zoneActive ? "active" : ""}" ${z.active ? "" : "disabled"}>${z.nom}${z.active ? "" : " (bientôt)"}</button>`
      ).join("")}
    </div>
    ${annonces
      .map(
        (a) => `
      <article class="annonce" data-annonce="${a.id}">
        <div class="visuel" style="background:${a.photosVendeur.fond}">📦</div>
        <div class="corps">
          <h3>${escapeHtml(a.titre)}</h3>
          <div class="prix">${fcfa(a.prix)}</div>
          <div class="meta">
            ${badgeCertifie(a)}
            ${badgeLivraison(a)}
            ${badgeControle(a)}
            <span class="etoiles">${etoiles(VENDEURS[a.vendeur].note)}</span>
            <span>${VENDEURS[a.vendeur].nom}</span>
          </div>
        </div>
      </article>`
      )
      .join("")}
  `;
}

function vueAnnonce(a) {
  const vendeur = VENDEURS[a.vendeur];
  const tarif = a.livraisonOfferte ? 0 : TARIFS[zoneActive][a.taille];
  return `
    <div class="photo-bloc">
      <div class="etiquette">Photo du vendeur</div>
      <div class="photo" style="background:${a.photosVendeur.fond}">${escapeHtml(a.photosVendeur.texte)}</div>
    </div>
    ${
      a.photosEquipe.length
        ? `
    <div class="photo-bloc">
      <div class="etiquette">Photos de notre équipe — à comparer avec celles du vendeur
        <span class="badge badge-certifie">✔ Certifié</span>
      </div>
      ${a.photosEquipe
        .map(
          (p) => `
        <div class="photo certifiee" style="background:${p.fond};margin-bottom:8px">
          ${escapeHtml(p.texte)}
          <div class="reference">Prise le ${p.date} · Réf. ${p.ref} — non réutilisable sur une autre annonce</div>
        </div>`
        )
        .join("")}
    </div>`
        : ""
    }
    <div class="Bloc-info">
      <h2>${escapeHtml(a.titre)}</h2>
      <div class="prix">${fcfa(a.prix)}</div>
      <div class="meta" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
        ${badgeSerieux(vendeur)}
        ${badgeControle(a)}
        ${badgeLivraison(a)}
      </div>
      <p class="desc">${escapeHtml(a.desc)}</p>
    </div>
    <div class="Bloc-info">
      <div class="vendeur-ligne">
        <div class="avatar">${escapeHtml(vendeur.nom[0])}</div>
        <div>
          <div style="font-weight:700;font-size:14px">${escapeHtml(vendeur.nom)}</div>
          <div class="notes">${
            vendeur.avis > 0
              ? `<span class="etoiles">${etoiles(vendeur.note)}</span> ${vendeur.note} · ${vendeur.avis} avis après livraison`
              : "Nouveau vendeur — pas encore d'avis"
          }</div>
        </div>
      </div>
    </div>
    <div class="Bloc-info">
      <h2>Livraison &amp; paiement</h2>
      <div class="recap-ligne"><span>Article</span><span>${fcfa(a.prix)}</span></div>
      <div class="recap-ligne">
        <span>Livraison (${TAILLES[a.taille].split(" (")[0]}, ${ZONES.find((z) => z.id === zoneActive).nom.replace(" (pilote)", "")})</span>
        <span>${a.livraisonOfferte ? "Offerte par le vendeur" : fcfa(tarif)}</span>
      </div>
      <div class="recap-ligne total"><span>Total à payer</span><span>${fcfa(a.prix + tarif)}</span></div>
      <p class="desc" style="margin-top:8px">🔒 Votre argent est bloqué chez Kolé Market. Le vendeur n'est payé qu'après la livraison, quand vous confirmez avoir reçu le bon produit. Vous avez 48 h pour signaler un problème.</p>
    </div>
    <button class="btn btn-principal" id="btn-payer">Payer ${fcfa(a.prix + tarif)} en Mobile Money</button>
  `;
}

function vuePaiement(a) {
  const tarif = a.livraisonOfferte ? 0 : TARIFS[zoneActive][a.taille];
  const total = a.prix + tarif;
  return `
    <div class="titre-page">Paiement sécurisé</div>
    <div class="sous-titre">L'argent reste chez la plateforme jusqu'à la livraison confirmée.</div>
    <div class="Bloc-info">
      <div class="recap-ligne"><span>${escapeHtml(a.titre)}</span><span>${fcfa(a.prix)}</span></div>
      <div class="recap-ligne"><span>Livraison</span><span>${a.livraisonOfferte ? "Offerte" : fcfa(tarif)}</span></div>
      <div class="recap-ligne total"><span>Total</span><span>${fcfa(total)}</span></div>
    </div>
    <div class="moyens">
      <div class="moyen choisi" data-moyen="mtn"><span class="logo-momo mtn">MTN</span> MTN MoMo</div>
      <div class="moyen" data-moyen="moov"><span class="logo-momo moov">MOOV</span> Moov Money</div>
    </div>
    <input class="tel" id="tel" type="tel" placeholder="Numéro Mobile Money (ex. 97 00 00 00)">
    <button class="btn btn-principal" id="btn-confirmer">Bloquer ${fcfa(total)}</button>
    <div class="alerte-retour" style="margin-top:14px">
      Après la livraison, vous avez <strong>48 h</strong> pour signaler un problème. Si le produit ne correspond pas à l'annonce, vous êtes remboursé.
    </div>
  `;
}

function vueCommande(cmd) {
  const a = toutesAnnonces().find((x) => x.id === cmd.annonceId);
  const etapes = [
    { t: "Fonds bloqués chez Kolé Market", d: cmd.datePaiement, ok: true },
    {
      t: a.taille === "G" ? "Produit contrôlé sur place avant départ" : "Produit vérifié au dépôt",
      d: cmd.dateControle,
      ok: cmd.etape >= 2,
    },
    { t: "En livraison" + (cmd.livreur ? " — " + cmd.livreur : ""), d: cmd.dateLivraison, ok: cmd.etape >= 3 },
    { t: "Reçu et confirmé — vendeur payé", d: cmd.dateConfirmation, ok: cmd.etape >= 4 },
  ];
  return `
    <div class="titre-page">Commande — ${escapeHtml(a.titre)}</div>
    <div class="note-message">🔒 Fonds bloqués : ${fcfa(cmd.total)} conservés par la plateforme. Le vendeur ne reçoit rien tant que vous n'avez pas confirmé.</div>
    <ul class="etapes">
      ${etapes
        .map(
          (e) => `
        <li class="${e.ok ? "fait" : ""}">
          <span class="puce">${e.ok ? "✓" : "•"}</span>
          <span>${escapeHtml(e.t)}${e.ok && e.d ? `<span class="date-etape">${e.d}</span>` : ""}</span>
        </li>`
        )
        .join("")}
    </ul>
    <div class="Bloc-info">
      <h2>Délai de retour</h2>
      <p class="desc">Vous avez 48 h après la livraison pour signaler un problème. Passé ce délai, le vendeur est payé.</p>
    </div>
    ${
      cmd.etape === 1
        ? `<button class="btn btn-secondaire" id="btn-verifier">Simuler la vérification produit (dépôt / sur place)</button>
      <div style="height:8px"></div>`
        : ""
    }
    ${
      cmd.etape === 2
        ? `<button class="btn btn-secondaire" id="btn-aller-livreurs">Affecter un livreur</button>
      <div style="height:8px"></div>`
        : ""
    }
    ${
      cmd.etape === 3
        ? `
      <button class="btn btn-vert" id="btn-confirmer-reception">✓ J'ai reçu le bon produit — libérer le paiement</button>
      <div style="height:8px"></div>
      <button class="btn btn-rouge" id="btn-signaler">Signaler un problème (remboursement)</button>`
        : ""
    }
    ${
      cmd.etape === 4
        ? `
      <div class="avis-bloc">
        <div class="titre-avis">Votre avis après livraison</div>
        ${cmd.avis ? `<p class="desc">${etoiles(cmd.avis.note)} — ${escapeHtml(cmd.avis.texte)}</p>` : `
        <input class="tel" id="avis-texte" placeholder="Votre avis sur ce vendeur…">
        <button class="btn btn-principal" id="btn-avis">Publier mon avis</button>`}
      </div>`
        : ""
    }
    ${
      cmd.etape === 5
        ? `<div class="note-message" style="background:#fef3f2;border-color:var(--rouge);color:#912018">Remboursement de ${fcfa(cmd.total)} envoyé sur votre Mobile Money. Le vendeur a été signalé.</div>`
        : ""
    }
  `;
}

function vueCommandes() {
  if (!commandes.length) {
    return `<div class="titre-page">Mes commandes</div><div class="vide">Aucune commande pour l'instant.<br>Achetez votre premier article pour tester le paiement bloqué.</div>`;
  }
  return `<div class="titre-page">Mes commandes</div>` +
    commandes
      .slice()
      .reverse()
      .map((c) => {
        const a = toutesAnnonces().find((x) => x.id === c.annonceId);
        return `
        <article class="annonce" data-commande="${c.id}">
          <div class="corps">
            <h3>${escapeHtml(a.titre)}</h3>
            <div class="prix">${fcfa(c.total)}</div>
            <div class="meta">
              <span class="badge ${c.etape === 5 ? "badge-non-certifie" : "badge-vendeur-serieux"}">${STATUTS_COMMANDE[c.etape]}</span>
              <span>${c.datePaiement}</span>
            </div>
          </div>
        </article>`;
      })
      .join("");
}

function vueVendre() {
  return `
    <div class="titre-page">Publier une annonce</div>
    <div class="sous-titre">Zone pilote : ${ZONES.find((z) => z.active).nom}. Votre annonce sera « Non certifié » jusqu'au passage de l'équipe, qui prendra des photos datées avec numéro de référence.</div>
    <div class="Bloc-info">
      <input class="champ" id="v-titre" placeholder="Titre de l'annonce (ex. iPhone 11, 64 Go)">
      <input class="champ" id="v-prix" type="number" min="100" placeholder="Prix en FCFA (ex. 120000)">
      <select class="champ" id="v-taille">
        <option value="S">Petit objet (moto) — livraison 500 F</option>
        <option value="M">Moyen objet (moto) — livraison 1 000 F</option>
        <option value="G">Gros objet (tricycle) — livraison 2 500 F</option>
      </select>
      <textarea class="champ" id="v-desc" rows="3" placeholder="Description : état, accessoires inclus, défauts éventuels…"></textarea>
      <label class="case"><input type="checkbox" id="v-offerte"> Offrir la livraison (je prends les frais à ma charge — rend l'annonce plus attractive)</label>
      <button class="btn btn-principal" id="btn-publier">Publier mon annonce</button>
    </div>
    <div class="alerte-retour">
      Rappel : si l'annonce ne correspond pas au produit réel (photos d'équipe à l'appui), l'acheteur est remboursé
      dans les 48 h et votre badge peut être retiré après plainte.
    </div>
  `;
}

const STATUTS_COMMANDE = {
  1: "Fonds bloqués",
  2: "Vérification",
  3: "En livraison — à confirmer",
  4: "Terminée — vendeur payé",
  5: "Remboursée",
};

function vueVendeur() {
  const mesCommandes = commandes.filter((c) => estAnnonceVendeur(c.annonceId));
  const bloques = mesCommandes.filter((c) => c.etape >= 1 && c.etape <= 3).reduce((s, c) => s + c.total, 0);
  const encaisse = mesCommandes.filter((c) => c.etape === 4).reduce((s, c) => s + c.total, 0);
  const remboursees = mesCommandes.filter((c) => c.etape === 5).length;
  return `
    <div class="titre-page">Tableau de bord vendeur</div>
    <div class="sous-titre">Vos annonces, vos commandes reçues et l'argent en attente de libération.</div>
    <div class="Bloc-info">
      <div class="recap-ligne"><span>Annonces publiées</span><span><strong>${annoncesUtilisateur.length}</strong></span></div>
      <div class="recap-ligne"><span>Commandes reçues</span><span><strong>${mesCommandes.length}</strong></span></div>
      <div class="recap-ligne"><span>Argent bloqué (à venir)</span><span><strong>${fcfa(bloques)}</strong></span></div>
      <div class="recap-ligne"><span>Total encaissé</span><span><strong>${fcfa(encaisse)}</strong></span></div>
      ${remboursees ? `<div class="recap-ligne"><span>Remboursements (litiges)</span><span><strong>${remboursees}</strong></span></div>` : ""}
    </div>
    <div class="Bloc-info">
      <h2>Mes annonces</h2>
      ${
        annoncesUtilisateur.length
          ? annoncesUtilisateur
              .map(
                (a) => `
        <div class="recap-ligne">
          <span>${escapeHtml(a.titre)}<br><small>${badgeCertifie(a)} ${badgeControle(a)}</small></span>
          <span>${fcfa(a.prix)}</span>
        </div>`
              )
              .join("") +
            `<p class="desc">Les annonces restent « Non certifié » jusqu'au passage de l'équipe : photos datées + numéro de référence.</p>`
          : `<p class="desc">Aucune annonce. Publiez-en une depuis l'onglet « Vendre ».</p>`
      }
    </div>
    <div class="Bloc-info">
      <h2>Commandes reçues</h2>
      ${
        mesCommandes.length
          ? mesCommandes
              .map((c) => {
                const a = toutesAnnonces().find((x) => x.id === c.annonceId);
                return `
        <div class="recap-ligne">
          <span>${escapeHtml(a.titre)}<br><small>${STATUTS_COMMANDE[c.etape]} · ${c.datePaiement}</small></span>
          <span>${fcfa(c.total)}</span>
        </div>`;
              })
              .join("")
          : `<p class="desc">Aucune commande pour l'instant. Achetez une de vos annonces pour tester le parcours complet.</p>`
      }
    </div>
  `;
}

function vueLivreurs() {
  const aAffecter = commandes.filter((c) => c.etape === 2 && estAnnonceVendeur(c.annonceId));
  return `
    <div class="titre-page">Gestion des livreurs</div>
    <div class="sous-titre">Flotte de la zone pilote. Les gros objets (G) partent obligatoirement en tricycle.</div>
    ${
      aAffecter.length
        ? `
    <div class="Bloc-info">
      <h2>Livraisons à affecter</h2>
      ${aAffecter
        .map((c) => {
          const a = toutesAnnonces().find((x) => x.id === c.annonceId);
          const eligibles = livreurs.filter((l) => l.dispo && (a.taille === "G" ? l.tailleMax === "G" : true));
          return `
        <div style="padding:8px 0;border-bottom:1px dashed #e5e7eb">
          <div style="font-size:13px;font-weight:600">${escapeHtml(a.titre)} — ${TAILLES[a.taille].split(" (")[0]}</div>
          <select class="champ" id="choix-livreur-${c.id}" style="margin:8px 0">
            ${
              eligibles.length
                ? eligibles.map((l) => `<option value="${l.id}">${l.nom} — ${l.vehicule} · ${l.note}★</option>`).join("")
                : `<option value="">Aucun livreur disponible pour cet objet</option>`
            }
          </select>
          <button class="btn btn-principal" id="btn-affecter" data-cmd="${c.id}" ${eligibles.length ? "" : "disabled"}>Affecter</button>
        </div>`;
        })
        .join("")}
    </div>`
        : ""
    }
    <div class="Bloc-info">
      <h2>Flotte (${livreurs.filter((l) => l.dispo).length}/${livreurs.length} disponibles)</h2>
      ${livreurs
        .map(
          (l) => `
        <div class="recap-ligne">
          <span>${escapeHtml(l.nom)} — ${l.vehicule} · ${l.zone}<br>
          <small>${l.dispo ? '<span class="badge badge-certifie">Disponible</span>' : '<span class="badge badge-verifie-depot">En course</span>'} ${l.note}★ · ${l.courses} courses · objets jusqu'à ${l.tailleMax}</small></span>
          <span>${l.vehicule === "Tricycle" ? "🛺" : "🏍️"}</span>
        </div>`
        )
        .join("")}
    </div>
    <div class="alerte-retour">
      Règle appliquée : un livreur redevient disponible quand l'acheteur confirme la réception (le vendeur est payé) ou quand la commande est remboursée.
    </div>
  `;
}

function fraisSimules(taille, zoneId, kmSup, ferie) {
  const base = TARIFS[zoneId][taille];
  const km = Math.max(0, parseInt(kmSup, 10) || 0);
  return base + km * SUPPLEMENT_KM + (ferie ? MAJORATION_FERIE : 0);
}

function vueTarifs() {
  return `
    <div class="titre-page">Grille des tarifs de livraison</div>
    <div class="sous-titre">Frais à la charge de l'acheteur, affichés avant le paiement. Le vendeur peut les offrir.</div>
    <table class="tarifs">
      <tr><th>Taille de l'objet</th>${ZONES.map((z) => `<th>${z.nom}</th>`).join("")}</tr>
      ${Object.keys(TAILLES)
        .map(
          (t) => `
        <tr>
          <td><strong>${t}</strong><br>${TAILLES[t]}</td>
          ${ZONES.map((z) => `<td class="montant">${fcfa(TARIFS[z.id][t])}${z.active ? "" : "<br><small style='color:var(--gris)'>bientôt</small>"}</td>`).join("")}
        </tr>`
        )
        .join("")}
    </table>
    <p class="remise">
      Zone pilote : Fidjrossè. Les achats hors Fidjrossè ouvrent après le test — les tarifs sont déjà affichés pour
      préparer l'extension (étalonnés sur les prix constatés : zem 200–700 F en ville, colis standard
      1 000 F intra-Cotonou chez les coursiers locaux).<br><br>
      Supplément au-delà de la zone de référence : +${fcfa(SUPPLEMENT_KM)}/km routier.
      Dimanches et jours fériés : +${fcfa(MAJORATION_FERIE)}.
    </p>
    <div class="Bloc-info">
      <h2>Simulateur de frais</h2>
      <select class="champ" id="sim-taille">
        ${Object.keys(TAILLES).map((t) => `<option value="${t}">${t} — ${TAILLES[t]}</option>`).join("")}
      </select>
      <select class="champ" id="sim-zone">
        ${ZONES.map((z) => `<option value="${z.id}">${z.nom}</option>`).join("")}
      </select>
      <input class="champ" id="sim-km" type="number" min="0" placeholder="Km au-delà de la zone (optionnel)">
      <label class="case"><input type="checkbox" id="sim-ferie"> Dimanche ou jour férié (+${fcfa(MAJORATION_FERIE)})</label>
      <div class="resultat-sim" id="sim-total">—</div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Rendu & navigation
// ---------------------------------------------------------------------------

const app = document.getElementById("app");

function rendre() {
  const btnBack = document.getElementById("btn-back");
  btnBack.style.visibility = ["home", "orders", "tarifs", "vendre", "vendeur", "livreurs"].includes(vue)
    ? "hidden"
    : "visible";

  if (vue === "home") app.innerHTML = vueAccueil();
  else if (vue === "annonce") app.innerHTML = vueAnnonce(annonceCourante);
  else if (vue === "paiement") app.innerHTML = vuePaiement(paiementEnCours);
  else if (vue === "commande") app.innerHTML = vueCommande(commandeOuverte);
  else if (vue === "orders") app.innerHTML = vueCommandes();
  else if (vue === "tarifs") app.innerHTML = vueTarifs();
  else if (vue === "vendre") app.innerHTML = vueVendre();
  else if (vue === "vendeur") app.innerHTML = vueVendeur();
  else if (vue === "livreurs") app.innerHTML = vueLivreurs();

  document.querySelectorAll(".topnav button").forEach((b) =>
    b.classList.toggle("active", b.dataset.nav === vue || (b.dataset.nav === "home" && vue === "annonce"))
  );
  window.scrollTo(0, 0);
  if (vue === "tarifs") majSimulateur();
  sauverEtat();
}

function majSimulateur() {
  const sortie = document.getElementById("sim-total");
  if (!sortie) return;
  const taille = document.getElementById("sim-taille").value;
  const zoneId = document.getElementById("sim-zone").value;
  const km = document.getElementById("sim-km").value;
  const ferie = document.getElementById("sim-ferie").checked;
  const zone = ZONES.find((z) => z.id === zoneId);
  const base = TARIFS[zoneId][taille];
  const total = fraisSimules(taille, zoneId, km, ferie);
  const details = [];
  if (parseInt(km, 10) > 0) details.push(`${fcfa(parseInt(km, 10) * SUPPLEMENT_KM)} de km en plus`);
  if (ferie) details.push(`${fcfa(MAJORATION_FERIE)} jour férié`);
  sortie.textContent = `${fcfa(total)} — ${taille} vers ${zone.nom.replace(" (pilote)", "")}` +
    (details.length ? ` (dont ${details.join(" + ")})` : ` (base ${fcfa(base)})`);
}

let commandeOuverte = null;

function ouvrirAnnonce(id) {
  annonceCourante = toutesAnnonces().find((a) => a.id === id);
  vue = "annonce";
  rendre();
}

function dateCourte() {
  return new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) +
    " " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

document.body.addEventListener("click", (e) => {
  const cible = e.target.closest("[data-nav], [data-zone], [data-annonce], [data-commande], [data-moyen], #btn-back, #btn-payer, #btn-confirmer, #btn-verifier, #btn-aller-livreurs, #btn-affecter, #btn-confirmer-reception, #btn-signaler, #btn-avis, #btn-publier");
  if (!cible) return;

  if (cible.id === "btn-back") {
    vue = annonceCourante && vue === "paiement" ? "annonce" : "home";
    rendre();
  } else if (cible.dataset.nav) {
    vue = cible.dataset.nav;
    rendre();
  } else if (cible.dataset.zone) {
    zoneActive = cible.dataset.zone;
    rendre();
  } else if (cible.dataset.annonce) {
    ouvrirAnnonce(cible.dataset.annonce);
  } else if (cible.dataset.commande) {
    commandeOuverte = commandes.find((c) => c.id === cible.dataset.commande);
    vue = "commande";
    rendre();
  } else if (cible.dataset.moyen) {
    document.querySelectorAll(".moyen").forEach((m) => m.classList.remove("choisi"));
    cible.classList.add("choisi");
  } else if (cible.id === "btn-payer") {
    paiementEnCours = annonceCourante;
    vue = "paiement";
    rendre();
  } else if (cible.id === "btn-confirmer") {
    const tel = document.getElementById("tel").value.trim();
    if (tel.replace(/\D/g, "").length < 8) {
      alert("Entrez un numéro Mobile Money valide (8 chiffres).");
      return;
    }
    const a = paiementEnCours;
    const tarif = a.livraisonOfferte ? 0 : TARIFS[zoneActive][a.taille];
    commandeOuverte = {
      id: "c" + (commandes.length + 1) + "-" + Date.now(),
      annonceId: a.id,
      total: a.prix + tarif,
      etape: 1,
      datePaiement: dateCourte(),
      dateControle: "",
      dateLivraison: "",
      dateConfirmation: "",
      avis: null,
    };
    commandes.push(commandeOuverte);
    vue = "commande";
    rendre();
  } else if (cible.id === "btn-verifier") {
    commandeOuverte.etape = 2;
    commandeOuverte.dateControle = dateCourte();
    rendre();
  } else if (cible.id === "btn-aller-livreurs") {
    vue = "livreurs";
    rendre();
  } else if (cible.id === "btn-affecter") {
    const cmd = commandes.find((c) => c.id === cible.dataset.cmd);
    const select = document.getElementById("choix-livreur-" + cible.dataset.cmd);
    const livreur = livreurs.find((l) => l.id === select.value);
    if (!cmd || !livreur) {
      alert("Choisissez un livreur disponible.");
      return;
    }
    cmd.etape = 3;
    cmd.dateLivraison = dateCourte();
    cmd.livreurId = livreur.id;
    cmd.livreur = livreur.nom + " (" + livreur.vehicule + ")";
    livreur.dispo = false;
    commandeOuverte = cmd;
    vue = "commande";
    rendre();
  } else if (cible.id === "btn-confirmer-reception") {
    commandeOuverte.etape = 4;
    commandeOuverte.dateConfirmation = dateCourte();
    libererLivreur(commandeOuverte);
    rendre();
  } else if (cible.id === "btn-signaler") {
    if (confirm("Signaler un problème ? Votre paiement de " + fcfa(commandeOuverte.total) + " sera remboursé et le vendeur signalé.")) {
      commandeOuverte.etape = 5;
      libererLivreur(commandeOuverte);
      rendre();
    }
  } else if (cible.id === "btn-publier") {
    const titre = document.getElementById("v-titre").value.trim();
    const prix = parseInt(document.getElementById("v-prix").value, 10);
    const taille = document.getElementById("v-taille").value;
    const desc = document.getElementById("v-desc").value.trim();
    const offerte = document.getElementById("v-offerte").checked;
    if (!titre || !Number.isFinite(prix) || prix < 100) {
      alert("Indiquez un titre et un prix valide (au moins 100 FCFA).");
      return;
    }
    annoncesUtilisateur.push({
      id: "u" + ++compteurAnnonces,
      titre,
      prix,
      taille,
      zone: zoneActive,
      vendeur: "v4",
      categorie: "autre",
      livrable: true,
      livraisonOfferte: offerte,
      verifieDepot: false,
      desc: desc || "Description à compléter par le vendeur.",
      photosVendeur: { fond: "linear-gradient(135deg,#a78bfa,#6d28d9)", texte: "Photo du vendeur — à charger" },
      photosEquipe: [],
    });
    alert("Annonce publiée ! Elle apparaît en haut de la liste avec le badge « Non certifié » jusqu'au passage de l'équipe.");
    vue = "home";
    rendre();
  } else if (cible.id === "btn-avis") {
    const texte = document.getElementById("avis-texte").value.trim();
    if (!texte) return;
    commandeOuverte.avis = { note: 5, texte };
    rendre();
  }
});

app.addEventListener("input", () => {
  if (vue === "tarifs") majSimulateur();
});
app.addEventListener("change", () => {
  if (vue === "tarifs") majSimulateur();
});

chargerEtat();
rendre();
