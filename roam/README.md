# Subscriptions Quota

Dans **Plugins → Add plugin**, saisir `git:github.com/MurphySunset/pi-subscriptions-quota`.
La jauge Codex affiche les quotas du compte Codex connecté dans Pi CLI sur le serveur,
uniquement pour les propriétaires de Roam. Les prévisions utilisent les relevés
en mémoire (10 minutes minimum). Si la connexion expire, la renouveler dans Pi CLI.

La jauge OpenCode Go affiche les quotas restants de l'abonnement OpenCode Go du provider
configuré dans Pi Roam sur le serveur : fenêtre glissante de 5 heures, limite hebdomadaire
et enveloppe mensuelle, avec leur réinitialisation. Elle interroge l'endpoint d'usage avec
la clé du provider, résolue côté serveur ; la clé ne quitte jamais le serveur.
Si la clé est refusée, reconnecter le provider OpenCode Go dans les réglages de Pi Roam.

## Développement

Depuis ce dossier, avec Node 26.15.1 ou plus récent : `npm ci`, puis `npm test`
(reconstruit `quota.js` et `opencode-quota.js` avant les tests) et `npm run check`
(découverte depuis la racine du dépôt). Sous Windows, le vérificateur npm peut
nécessiter le mode développeur pour créer des liens symboliques. Pour reconstruire
uniquement : `npm run build`. Inclure les fichiers générés dans le commit ; la CI
vérifie leur contenu.
