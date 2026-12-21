# Codex Usage
Installer ce dossier comme plugin local de Pi Roam. La jauge affiche les quotas restants du compte Codex connecté dans Pi CLI sur le serveur, uniquement pour les propriétaires de Roam. Les prévisions utilisent les relevés en mémoire (10 minutes minimum). Si la connexion expire, la renouveler dans Pi CLI.

Pour reconstruire quota.js depuis la racine du dépôt :
`npx esbuild src/roam-quota.ts --bundle --platform=node --format=esm --outfile=roam/quota.js`
