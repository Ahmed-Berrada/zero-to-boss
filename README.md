# Zero to Boss

Une séance courte chaque jour pour garder ses bases tech et préparer ses entretiens juniors. En français, gratuit, sans compte : la progression reste dans le navigateur.

- **Le parcours** : cinq matières (algorithmes, Python, SQL, socle tech, entretien), une étape par compétence. L'algorithmique revient une séance sur deux.
- **La séance** : révisions, leçon courte, lecture de code, code exécuté dans le navigateur, une minute à voix haute.
- **Le boss** : chaque semaine, un problème externe jamais vu, chronométré, sans IA.

Le contenu marqué « brouillon » a été écrit avec une IA, exécuté par les tests, mais pas encore relu par une personne.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # logique et contenu, Python et SQL réellement exécutés
npm run e2e        # parcours complets, ordinateur et téléphone
npm run test:srs   # attend la vraie répétition espacée (échoue tant qu'elle est provisoire)
```

## Ajouter une étape

Un fichier dans `content/skills/`, un dans `content/solutions/`. Voir `docs/content-guide.md`.

## Licences

Code : MIT (`LICENSE`). Contenu de `content/` : [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr). Éléments tiers : `THIRD_PARTY.md`.
