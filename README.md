# Analyse des stocks avec le mode code de l’AI SDK

Une comparaison pédagogique utilisant Groq GPT-OSS 20B et des données de stock déterministes. Le mode code permet au modèle d’écrire du JavaScript qui appelle des outils hôtes dans le bac à sable isolé officiel. Le programme peut joindre et filtrer les données, puis effectuer des calculs avant de renvoyer un résultat compact.

## Approches

- **Classique** expose quatre outils bruts et laisse le modèle coordonner les appels.
- **Optimisée** expose des outils réutilisables de projection des produits et de filtrage des offres.
- **Mode code** fait passer les appels aux outils bruts par le mode code officiel. Les schémas de sortie décrivent les enregistrements renvoyés.

Le scénario A classe les déficits positifs. Le scénario B sélectionne aussi l’offre réalisable la moins chère pour chacun des trois premiers produits. Les égalités sont départagées par identifiant croissant. En l’absence d’offre, le fournisseur et le coût valent null. Les prix et les coûts sont exprimés en centimes entiers.

## Installation

Utilisez Node.js 22.13+ et pnpm. Lancez `pnpm install`, copiez `.env.example` vers `.env` et renseignez votre clé Groq. Gardez cette clé confidentielle. Choisissez un modèle de conversation Groq compatible avec les appels d’outils via `GROQ_MODEL`. La température reste à 0.

`GROQ_REASONING_EFFORT=auto` laisse Groq choisir son réglage. Pour un modèle compatible, vous pouvez préciser `none`, `default`, `low`, `medium` ou `high` selon les valeurs qu’il accepte. Les limites locales de débit restent conservatrices et peuvent bloquer une requête trop volumineuse.

```powershell
pnpm typecheck
pnpm test
pnpm run traditional --scenario A
pnpm run optimized --scenario A
pnpm run code --scenario B --verbose
pnpm run compare --scenario A
pnpm run compare --scenario B
```

Ajoutez `--size 40` pour choisir une taille de 10 à 100 produits. Les comparaisons s’exécutent séquentiellement. Chaque exécution enregistre dans `results/` un fichier JSON contenant la réponse, la référence, les mesures et la trace. Le mode détaillé affiche les appels aux outils et les programmes générés. Le bac à sable natif nécessite un système compatible. Sous Linux, il requiert Bubblewrap et des espaces de noms autorisés. Windows utilise AppContainer.

## Démonstration en 60 secondes

- Ouvrez `src/agents/traditional.ts` pour montrer les outils appelés directement.
- Montrez `src/agents/optimized.ts` pour les outils avec filtres et projections.
- Dans `src/agents/code.ts`, repérez `codeModeTool`, les mêmes outils métier, `experimental_toolCallers` et `generateText`. Le développeur configure ces éléments, puis le LLM génère le JavaScript exécuté dans le bac à sable.
- Pour afficher le programme généré, les appels et le résultat, lancez `pnpm run code --scenario B --verbose`. La comparaison complète reste disponible avec `pnpm run compare --scenario B`.

Ajoutez `--trace` pour afficher également la trace JSON complète. Les fichiers de résultats contiennent toujours les détails enregistrés.

## Mesures

La fonction fetch compte les tentatives HTTP et les jetons déclarés, espace les requêtes, vérifie l’utilisation locale sur une fenêtre glissante et les en-têtes du fournisseur, puis réessaie au maximum deux fois en cas de 429. Aucun budget local de session n’est actuellement imposé. Les limites de débit et les quotas du fournisseur restent applicables. D’autres processus peuvent avoir consommé le quota du compte. Les estimations réservent une capacité de génération et évaluent la taille de l’entrée. Elles sont conservées lorsque la réponse ne fournit pas de mesure.

Les octets bruts correspondent aux résultats des outils hôtes sérialisés en UTF-8. Les octets transmis au modèle comptent les messages de rôle outil sérialisés dans la requête HTTP, y compris l’historique répété et le tableau vide. Cette mesure exclut les descriptions des outils et les autres textes du prompt. Le temps d’attente inclut l’espacement des requêtes et les limites de débit. Le temps actif correspond à la durée totale diminuée de l’attente.

## Recorded experiments

One dataset of 40 products was used. Values below are single runs. Tokens marked * are estimates for HTTP errors without reported usage. Times are seconds. All failed runs remain in `results/`.

| Scenario | Approach | Correct | Tokens | HTTP | Host calls | Programs | Raw / model tool bytes | Elapsed / wait |
|---|---|---|---:|---:|---:|---:|---:|---:|
| A | Traditional | Yes | 3940 | 3 | 2 | 0 | 2723 / 5697 | 14.46 / 11.61 |
| A | Optimized | No | 2935 | 2 | 1 | 0 | 1491 / 1900 | 13.46 / 10.72 |
| A | Code, initial | No | 2052* | 1 | 0 | 0 | 0 / 2 | 39.59 / 38.65 |
| A | Code, corrected | Yes | 2275 | 2 | 2 | 1 | 2723 / 302 | 36.34 / 34.43 |
| B | Traditional | Yes | 10104 | 5 | 4 | 0 | 3697 / 14605 | 127.75 / 123.03 |
| B | Optimized | Yes | 6748 | 3 | 2 | 0 | 2784 / 6276 | 120.17 / 116.35 |
| B | Code, initial | No | 3132* | 1 | 0 | 0 | 0 / 2 | 6.96 / 5.34 |
| B | Code, corrected | Yes | 4235 | 2 | 4 | 1 | 3697 / 332 | 18.67 / 15.67 |

The initial A run used a 1200-token per-call output cap. Optimized output was truncated. The cap was raised to 2200 for B and subsequent runs. Both initial Code Mode requests failed Groq tool-call JSON parsing. The raw tools lacked output schemas, so the catalog could not describe result fields. After adding schemas and clarifying JSON escaping, one corrected run per scenario succeeded. A optimized was not rerun. The corrected Code Mode runs therefore differ in configuration from the initial runs.

For B, the corrected program performed the join, ranking and dependent supplier and quote calls in the sandbox. It returned the correct answer and used fewer reported tokens and HTTP requests than the other recorded B runs. For A it also reduced tool-message bytes. These results cannot establish a general advantage. The sample is small, the implementation changed mid-experiment, and rate pacing dominates elapsed time. Generated programs can fail to parse or calculate correctly.

Across all eight runs, 19 HTTP requests consumed 30,237 reported tokens. Two failed requests lacked usage, with 5,184 estimated tokens reserved. Local budget accounting totals 35,421 tokens.

For a 60-second Short, use the saved B Code Mode trace to show the generated program and compact result. To run it live, use `pnpm run code --scenario B --verbose`. Live rate-limit waits may exceed a minute.

## Références

- [Annonce de l’AI SDK 7.1](https://vercel.com/blog/ai-sdk-7-1#code-mode)
- [Documentation du mode code](https://ai-sdk.dev/docs/ai-sdk-core/code-mode)
- [Documentation du fournisseur Groq](https://ai-sdk.dev/providers/ai-sdk-providers/groq)
- [Limites de débit Groq](https://console.groq.com/docs/rate-limits)
