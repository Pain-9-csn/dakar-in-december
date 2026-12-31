# Dakar in December, Gala Night

Affiche, photocall, invitations numériques et plateforme de vote pour un gala à Dakar. Le projet a servi le soir du 30 décembre 2026.

**Version portfolio.** Les candidats sont des figurines sans visage. Les logos du client sont remplacés par deux marques inventées pour cette démonstration : Kër (« la maison », en wolof) et Aiguille.

![Écran de la salle avec les cinq Reines](captures/ecran-reines.jpg)

## Le vote du Roi et de la Reine du bal

![Le parcours sur téléphone et le panneau de la régie](captures/telephones.jpg)

- Le public vote dans la salle avec un QR code qui change chaque minute, ou depuis internet avec un lien. La salle compte pour 60 %, internet pour 40 %.
- La régie commande chaque écran de la salle depuis un téléphone : titre, bienvenue, compte à rebours, candidats, révélation.
- Ni les téléphones ni les écrans ne reçoivent le résultat avant la révélation.
- Serveur en Node.js sans dépendance, base SQLite, dessin du rideau en WebGL.

![Compte à rebours](captures/ecran-compte-a-rebours.jpg)

### L'essayer

Il faut Node.js 24 ou plus récent.

1. Dans `vote`, copier `.env.exemple` sous le nom `.env` et donner à `PANNEAU_MDP` un mot de passe d'au moins 8 caractères.
2. Lancer `npm start`, puis `npm run demo` dans un deuxième terminal : les dix figurines arrivent et le vote s'ouvre.
3. Ouvrir http://localhost:3020 pour voter, `/panneau` pour la régie et `/ecran` pour un écran de la salle.

La musique de la soirée n'est pas fournie.

## Les invitations

Chaque invité reçoit un lien à son nom, ouvre une enveloppe scellée et présente un QR code à l'entrée. Les invitations sont signées, donc impossibles à fabriquer sans la clé des organisateurs. Le contrôle à l'entrée marche sans réseau.

La clé du dossier `invitations/cle-demo` sert seulement à cette démonstration. Son mot de passe est `demo-gala-2026`.

## L'affiche et le photocall

![Affiche](visuels/affiche.jpg)

![Photocall de 5 × 3 m, version noire](visuels/photocall-noir.jpg)

## Crédits

- Polices Cinzel, Cormorant Garamond et Pinyon Script, licence SIL Open Font.
- Lecture des QR codes sur iPhone : jsQR, licence Apache 2.0.
