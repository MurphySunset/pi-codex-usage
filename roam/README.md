# Codex Usage

Dans **Plugins → Add plugin**, saisir `git:github.com/MurphySunset/pi-codex-usage`.
La jauge affiche les quotas du compte Codex connecté dans Pi CLI sur le serveur,
uniquement pour les propriétaires de Roam. Les prévisions utilisent les relevés
en mémoire (10 minutes minimum). Si la connexion expire, la renouveler dans Pi CLI.

## Développement

Depuis ce dossier, avec Node 26.15.1 ou plus récent : `npm ci`, puis `npm test`
(reconstruit `quota.js` avant les tests) et `npm run check` (découverte depuis
la racine du dépôt). Sous Windows, le vérificateur npm peut nécessiter le mode
développeur pour créer des liens symboliques. Pour reconstruire uniquement :
`npm run build`. Inclure le fichier généré dans le commit ; la CI vérifie son contenu.
