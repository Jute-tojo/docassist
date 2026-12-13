# DocAssist — frontend

Dashboard React (Vite + TypeScript, sans dépendance UI) pour l'API FastAPI du dossier `backend/`.

## Lancer

```bash
cp .env.example .env        # VITE_API_URL=http://localhost:8000
npm install
npm run dev                 # http://localhost:5173
```

L'origine du front doit figurer dans `CORS_ORIGINS` côté backend (par défaut `http://localhost:5173`).

## Structure

- `src/lib/` — client API (`api.ts`), contextes auth/toasts, routeur hash, formatage des dates
- `src/components/` — coque (sidebar), icônes, modales, rendu des réponses avec citations `[n]`
- `src/pages/` — Auth, Discussions (chat + historique), Bibliothèque (import PDF), Widget, Compte
- `public/widget.js` — widget popup autonome (vanilla JS, Shadow DOM) à coller sur n'importe quel site
- `public/demo.html` — page de test : `/demo.html?key=pk_...&api=http://localhost:8000`

## Widget

```html
<script src="https://VOTRE-FRONT/widget.js" data-key="pk_..." data-api="https://VOTRE-API" defer></script>
```

Attributs optionnels : `data-title`, `data-welcome`, `data-color`, `data-position` (`left`/`right`),
`data-teaser` (`false` pour désactiver), `data-suggestions` (séparées par `|`), `data-placeholder`.
Le code prêt à copier est généré dans l'onglet **Widget** du dashboard, avec aperçu en direct.
