# Mise en service des notifications CÉLESTE MARKET

Le code du site et le Worker sont prêts, mais les notifications ne peuvent être envoyées qu'après la configuration des clés privées et des paramètres ci-dessous. Ne placez JAMAIS le fichier JSON du compte de service dans GitHub ou dans `app.js`.

## 1. Activer Firebase Cloud Messaging

1. Ouvrir Firebase Console : https://console.firebase.google.com/
2. Sélectionner le projet CÉLESTE MARKET.
3. Ouvrir Paramètres du projet > Cloud Messaging.
4. Dans Configuration Web Push, générer une paire de clés.
5. Copier la **clé publique VAPID**.

Dans `firebase-config.js`, remplacer :
`REMPLACER_PAR_LA_CLE_VAPID_PUBLIQUE`
par la clé publique VAPID. Cette clé publique peut être dans le code du site.

Vérifier aussi que Firebase Cloud Messaging API est activée dans Google Cloud Console.

## 2. Créer le compte de service du Worker

Dans Google Cloud Console > IAM et administration > Comptes de service :

1. Créer un compte de service dédié, par exemple `celeste-market-notifications`.
2. Lui attribuer les droits nécessaires pour lire Firestore (rôle **Cloud Datastore Viewer** ou un rôle personnalisé équivalent) et envoyer via Firebase Cloud Messaging (rôle **Firebase Cloud Messaging API Admin**).
3. Créer une clé JSON et la télécharger temporairement.
4. Ne jamais envoyer cette clé dans une conversation et ne jamais la committer dans GitHub.

## 3. Déployer le Worker Cloudflare

1. Ouvrir https://dash.cloudflare.com/ puis Workers & Pages.
2. Créer un Worker nommé `celeste-market-notifications`.
3. Copier le contenu du fichier `cloudflare/notifications-worker.js` dans son éditeur et déployer.
4. Dans Settings > Variables and Secrets, ajouter :
   - Secret `FIREBASE_SERVICE_ACCOUNT` : contenu intégral du fichier JSON du compte de service.
   - Variable `FIREBASE_PROJECT_ID` : `gen-lang-client-0923372859`.
   - Variable `FIRESTORE_DATABASE_ID` : `ai-studio-android-maisonso-6054a0c1-8c53-4284-867d-c58a6ce65920`.
   - Variable `ALLOWED_ORIGIN` : origine exacte du site, par exemple `https://votre-domaine.com` (sans chemin ni slash final).
5. Créer un namespace Cloudflare Workers KV, par exemple `CM_NOTIFIED_ORDERS`, puis l'attacher au Worker avec le nom de binding **NOTIFIED_ORDERS**.
6. Enregistrer et redéployer le Worker.
7. Copier son URL HTTPS.

Dans `firebase-config.js`, remplacer `REMPLACER_PAR_URL_WORKER` par l'URL HTTPS du Worker.

## 4. Publier les règles Firestore

Le fichier `firestore.rules` du dépôt contient maintenant la règle `admin_push_tokens`. Dans Firebase Console > Firestore Database > Règles, publier le contenu complet de ce fichier. Les règles existantes des commandes, paiements, invitations et administrateurs doivent rester présentes.

## 5. Activer sur chaque téléphone administrateur

1. Ouvrir le site en HTTPS dans Chrome sur Android.
2. Installer CÉLESTE MARKET depuis le menu Chrome > Installer l'application / Ajouter à l'écran d'accueil.
3. Se connecter à l'espace administrateur, déverrouiller le coffre-fort.
4. Appuyer sur **Activer les notifications** et autoriser les notifications.
5. Répéter sur chaque appareil de chaque administrateur.

Le Worker envoie « Nouvelle commande reçue » aux appareils qui ont enregistré leur jeton. La vibration dépend du navigateur, du système Android, du mode Ne pas déranger et des réglages de notification de l'application.

## 6. Test

Après déploiement et activation sur au moins un téléphone, créer une commande test depuis un autre appareil. Vérifier que le document de commande est créé dans `store_orders`, que les jetons sont enregistrés dans `admin_push_tokens`, puis que le téléphone reçoit l'alerte.

Le Worker accepte uniquement un identifiant de commande existant et récent et mémorise les identifiants déjà traités dans KV pour éviter les renvois. Configurez aussi une règle de limitation de débit Cloudflare sur la route du Worker.
