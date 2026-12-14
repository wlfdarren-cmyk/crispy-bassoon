# Kolé Market — Prototype

Prototype statique de marketplace de confiance pour Cotonou (mobile-first, sans dépendance).

**Démo en ligne** : https://wlfdarren-cmyk.github.io/crispy-bassoon/ (racine du site, déployé depuis cette branche).

Ouvrir `index.html` dans un navigateur, ou servir le dossier :

```bash
npx serve marketplace
```

## Fonctionnalités couvertes

- **Badges** : badge bleu « Vendeur sérieux » sur le profil, badge « Certifié / Non certifié » par annonce.
- **Photos équipe** : pour l'électronique, photos certifiées datées avec numéro de référence (PH-xxxx), affichées à côté des photos du vendeur.
- **Paiement bloqué** : Mobile Money (MTN MoMo / Moov Money, simulé), l'argent reste chez la plateforme ; le vendeur n'est payé qu'après confirmation de réception.
- **Contrôle des produits** : petits objets « vérifié par nous au dépôt », gros objets « contrôlés sur place avant livraison ».
- **Retours** : délai de 48 h pour signaler un problème avec remboursement (simulé), avis après livraison.
- **Livraison** : frais affichés avant le paiement, option « livraison offerte par le vendeur », grille tarifaire par taille (S/M/G) et par zone.
- **Zone pilote** : Fidjrossè uniquement, autres zones marquées « bientôt ».
- **Portail vendeur** : onglet « Vendre » pour publier une annonce (titre, prix, taille, description, livraison offerte). Les annonces du vendeur naissent « Non certifié », en attente du passage de l'équipe.
- **Tableau de bord vendeur** : onglet « Vendeur » — annonces publiées avec leur statut de certification, commandes reçues, argent bloqué en attente, total encaissé, litiges remboursés.
- **Gestion des livreurs** : onglet « Livreurs » — flotte de la zone pilote (moto/tricycle), disponibilité, affectation des livraisons vérifiées (les gros objets partent en tricycle), libération automatique du livreur à la confirmation de réception ou au remboursement.
- **Simulateur de frais** : dans l'onglet « Tarifs », estimation live par taille, zone, kilomètres en plus et majoration jour férié.

## Grille tarifaire de livraison (FCFA)

| Taille | Fidjrossè | Cotonou (autre quartier) | Godomey / Calavi | Sèmè-Podji | Porto-Novo |
|---|---|---|---|---|---|
| S — petit objet (moto) | 500 | 700 | 1 000 | 1 000 | 1 500 |
| M — moyen objet (moto) | 1 000 | 1 200 | 1 500 | 1 500 | 2 500 |
| G — gros objet (tricycle) | 2 500 | 3 000 | 3 500 | 3 500 | 4 500 |

Étalonnage sur les prix constatés : zémidjan de rue 200–700 F en ville (jusqu'à 1 200 F en app),
colis standard 1 000 F intra-Cotonou, 1 500 F Abomey-Calavi et 3 000 F Porto-Novo chez les coursiers
locaux (grille Le Coursier, juillet 2025). La taille G part en tricycle, d'où le saut de tarif.
Au-delà de la zone de référence : +100 F/km routier ; dimanches et fériés : +500 F.

## Données de démonstration

3 annonces et 3 vendeurs fictifs, état persisté dans le `localStorage` du navigateur.
