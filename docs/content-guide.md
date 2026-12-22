# Écrire du contenu

Une compétence = `content/skills/<id>.json` + `content/solutions/<id>.json`. Types exacts : `src/content/types.ts`. Vérification : `npx vitest run tests/content.test.ts` (exécute réellement le Python et le SQL). Pour une seule compétence : `SKILL=<id> npx vitest run tests/content.test.ts`.

## Forme
```json
{
  "id": "py-exemple", "line": "python", "order": 1, "title": "Titre court", "status": "brouillon",
  "summary": "Une phrase : ce que tu sauras faire.",
  "requires": ["autre-id"],
  "lesson": {
    "blocks": [
      { "kind": "text", "text": "Paragraphe. **gras** et `code` seulement." },
      { "kind": "code", "lang": "python", "code": "...", "caption": "Ce qu'il faut remarquer" },
      { "kind": "table", "head": ["Opération", "Coût"], "rows": [["...", "..."]] },
      { "kind": "key", "text": "L'idée à retenir." }
    ],
    "sources": [{ "title": "Page précise", "url": "https://..." }]
  },
  "say": "Consigne d'explication orale d'une minute.",
  "sayPoints": ["Point attendu 1", "Point attendu 2", "Point attendu 3"],
  "exercises": []
}
```
`line` : `algo`, `python`, `sql`, `socle`, `entretien`. `content/solutions/<id>.json` = `{ "<exerciseId>": "code complet" }`, pour chaque exercice `code` et `sql`.

## Exercices
Champs communs : `id` (`<skill>-01`…, unique), `type`, `level` (0, 1, 2), `prompt`, `explain` (pourquoi, 1 à 3 phrases), `source` (URL précise).

| type | champs propres |
|---|---|
| `recall` | `answer` (réponse modèle, courte) |
| `mcq` | `choices` (3 ou 4), `answer` (indice), `code?`, `lang?` |
| `predict` | `lang: "python"`, `code`, `answer` : sortie exacte de `print`, 3 lignes au plus |
| `bug` | `lang`, `code`, `answer` : numéro de la ligne fautive (à partir de 1), `fix` : la ligne corrigée, indentation comprise. Python : `check` (échoue avant correction, passe après). SQL : `setup`, `expected` (idem) |
| `parsons` | `lang: "python"`, `lines` (4 à 7, ordre juste, indentation incluse), `distractors` (1 à 3), `check` : tests Python. Un seul ordre doit être valable : le test essaie toutes les permutations |
| `fill` | `lang`, `code` avec `___` à chaque trou, `blanks` : une liste de réponses acceptées par trou, `options` : étiquettes proposées (bonnes réponses incluses). Python : `check`. SQL : `setup`, `expected` |
| `code` | `starter` (signature), `tests` : `[{ "call": "f([1])", "expected": "1" }]`, 5 à 10, cas limites compris ; le premier tiers est visible |
| `sql` | `setup` (CREATE + INSERT, avec NULL et doublons si pertinent), `starter`, `expected` (lignes), `ordered` (bool), `extra` : 1 ou 2 autres `{ "setup", "expected" }` cachés |

`check` est une liste comme `tests`. `call` et `expected` sont des expressions Python comparées par `==`.

## Dosage par compétence
- algo, python : 11 exercices : 2 recall, 1 mcq, 2 predict, 1 bug, 2 parsons, 1 fill, 2 code.
- sql : 10 : 2 recall, 2 mcq, 1 bug, 2 fill, 3 sql.
- socle : 9 : 3 recall, 4 mcq, 2 fill ou bug. `lang: "text"` pour une commande ou un fichier, sans `check` ; `lang: "python"` avec `check` dès que le sujet s'y prête (tests, statistiques, ML, LLM).
- entretien : 6 : 4 recall, 2 mcq.

## Règles de fond
- Original : contextes inventés (capteurs, trajets, files d'attente, logs, transactions). Pas d'énoncé reconnaissable d'un site.
- Le `prompt` d'un exercice `code` ou `sql` ne nomme ni la technique ni la complexité attendue. Il précise entrée vide, doublons, égalités.
- Deux exercices `code` d'une même compétence : contextes différents.
- Les distracteurs d'un QCM sont des erreurs réelles et plausibles, de longueur proche de la bonne réponse. Varier la position de la bonne réponse.
- Français simple, tutoiement, phrases courtes. Leçon : 150 à 300 mots, au moins un exemple résolu commenté.
- Python 3.14 standard, sans bibliothèque externe. SQL : dialecte SQLite, en signalant les différences avec PostgreSQL.
- Tout est en `brouillon`.
- Sources et sous-thèmes par compétence : `docs/research/sources.json` (`sources[].skills`, `topics[].skill`). `requires`, `order` et `title` : `docs/research/curriculum.json`.
