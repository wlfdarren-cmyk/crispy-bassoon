# Kolé Market — Prototype

Prototype statique de marketplace de confiance pour Cotonou (mobile-first, sans dépendance).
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

## Données de démonstration

3 annonces et 3 vendeurs fictifs, état persisté dans le `localStorage` du navigateur.
