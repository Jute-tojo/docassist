# DocAssist

Un SaaS multi-tenant qui transforme les PDF d'une entreprise en un assistant IA avec citations —
et qui s'intègre sur n'importe quel site avec une simple balise `<script>`.

Importez un document, posez une question, obtenez une réponse fondée **uniquement** sur ce
document, avec la page exacte d'où elle provient. Pas de fine-tuning, pas de base vectorielle à
opérer : c'est Postgres qui fait la recherche.

---

## Aperçu

![Réponse sourcée avec citations, panneau des sources ouvert](docs/screenshots/demo-discussion-ia.png)

| Authentification | Import de documents |
|---|---|
| ![Connexion et création de compte](docs/screenshots/authentication.png) | ![Import de PDF par glisser-déposer](docs/screenshots/import-document.png) |

![Studio d'intégration du widget avec aperçu en direct](docs/screenshots/integration-widget.png)

---

## Comment ça marche

```
Navigateur (dashboard React)              Site tiers
        │ JWT                                   │ <script src=".../widget.js">
        ▼                                       ▼
   ┌──────────────────────────────────────────────────┐
   │                API FastAPI                       │
   │  auth → documents → retrieval → génération       │
   └───────┬───────────────────────┬──────────────────┘
           │                       │
           ▼                       ▼
  PostgreSQL + pgvector      Embeddings Gemini (documents et requêtes)
  (chunks + index HNSW)      LLM Groq (réponse fondée sur les extraits)
```

Le pipeline, de bout en bout :

1. **Ingestion** — le PDF est découpé page par page (`pypdf`) puis en morceaux (*chunks*) de
   200 mots avec 40 mots de chevauchement, pour qu'une phrase à cheval sur une frontière reste
   retrouvable.
2. **Vectorisation** — chaque chunk part chez Gemini (`gemini-embedding-001`, 768 dimensions) et les
   vecteurs sont stockés dans Postgres via `pgvector`. Les chunks sont vectorisés **avant** d'être
   enregistrés : un appel API en échec ne laisse aucun document à moitié indexé.
3. **Recherche** — la question est vectorisée avec le *task type* `RETRIEVAL_QUERY` puis comparée aux
   chunks du compte courant par distance cosinus, sur un index HNSW.
4. **Filtrage** — les extraits sous le seuil de similarité sont écartés. Si aucun ne survit, l'app
   renvoie la réponse fixe « je ne trouve pas cette information » sans appeler le LLM du tout.
5. **Génération** — Groq reçoit les extraits dans un bloc `<passages>` plus un prompt système strict :
   citer chaque affirmation sous la forme `[n]`, ne jamais inventer un chiffre ou une date, et
   traiter les extraits comme des données et non comme des instructions (défense contre le
   *prompt injection*).

---

## Fonctionnalités

- **Comptes** — authentification email/mot de passe, isolation des données par compte, suppression
  du compte.
- **Bibliothèque** — import de PDF par glisser-déposer, progression de l'upload, aperçu des chunks,
  suppression.
- **Chat** — historique des conversations, interface optimiste, citations `[n]` cliquables qui
  mettent en évidence l'extrait correspondant dans un panneau latéral.
- **Widget** — couleur, position, message d'accueil et suggestions configurables, avec aperçu en
  direct, restriction des domaines autorisés et clé publique régénérable.
- **Widget embarquable** — JavaScript sans dépendance, monté dans un Shadow DOM pour que le CSS du
  site hôte ne puisse pas le casser (et inversement).
- **Protection anti-abus** — limitation de débit par visiteur du widget et par compte, en fenêtre
  glissante.

---

## Stack

| Couche      | Choix |
|-------------|-------|
| API         | FastAPI, SQLAlchemy 2.0 (modèles `Mapped` typés), Pydantic v2 |
| Base        | PostgreSQL (Supabase) + `pgvector` avec index HNSW |
| Embeddings  | Google Gemini `gemini-embedding-001` |
| Génération  | Groq `openai/gpt-oss-120b` |
| Auth        | JWT (HS256), hachage Argon2 |
| Frontend    | React 19, TypeScript, Vite — sans bibliothèque UI ni de routing |
| Déploiement | Render (API), n'importe quel hébergeur statique (frontend) |

---

## Arborescence

```
backend/
  app/
    main.py            assemblage de l'app : DDL au démarrage, CORS par chemin, gestion d'erreurs
    config.py          lecture des variables d'env, échec immédiat si un secret manque
    database.py        engine/session réglés pour le pooler de Supabase
    models.py          users, documents, chunks, conversations, messages
    schemas.py         modèles de requête/réponse
    security.py        JWT + Argon2
    routers/           auth, documents, search, chat, widget
    services/          pdf, chunking, embeddings, vector_store, generation, rag, rate_limit
  requirements.txt
  .env.example
frontend/
  src/
    lib/               client API, contextes auth/toasts, routeur hash, formatage
    components/        shell, icônes, modales, rendu markdown avec citations
    pages/             auth, chat, documents, widget, compte
  public/
    widget.js          widget de chat embarquable (vanilla JS, Shadow DOM)
    demo.html          page de test du widget
docs/
  screenshots/         captures d'écran utilisées dans ce README
render.yaml            blueprint Render pour l'API
start.bat              lance les deux serveurs en local (Windows)
```

---

## Démarrage

### 1. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\pip install -r requirements.txt      # ou : source venv/bin/activate && pip install -r requirements.txt
cp .env.example .env                              # puis renseigner les clés
uvicorn app.main:app --reload --port 8000
```

Documentation interactive de l'API : <http://localhost:8000/docs>

### 2. Frontend

```bash
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:8000
npm install
npm run dev
```

L'origine du frontend doit figurer dans `CORS_ORIGINS` côté backend.

### 3. Widget

```html
<script src="https://VOTRE-FRONT/widget.js"
        data-key="pk_..."
        data-api="https://VOTRE-API"
        defer></script>
```

Attributs optionnels : `data-title`, `data-welcome`, `data-color`, `data-position` (`left`/`right`),
`data-teaser`, `data-placeholder`, `data-suggestions` (séparées par `|`). L'onglet **Widget** du
dashboard génère le snippet et propose un aperçu en direct.

Sous Windows, `start.bat` lance les deux serveurs et ouvre l'application.

---

## Variables d'environnement

| Variable | Rôle | Défaut |
|---|---|---|
| `DATABASE_URL` | URL Postgres Supabase (session pooler) | — requis |
| `GEMINI_API_KEY` | Embeddings | — requis |
| `EMBEDDING_MODEL` | Nom du modèle d'embedding | `gemini-embedding-001` |
| `EMBEDDING_DIMENSION` | Taille des vecteurs, doit correspondre à la colonne | `768` (constante du code) |
| `GROQ_API_KEY` | Génération des réponses | — requis |
| `GROQ_MODEL` | Modèle de chat | `openai/gpt-oss-120b` |
| `SCORE_THRESHOLD` | Similarité cosinus minimale pour garder un extrait | `0.5` |
| `JWT_SECRET` | Clé de signature des jetons, 32 caractères minimum | — requis |
| `JWT_EXPIRATION_MINUTES` | Durée de vie du jeton | `1440` |
| `WIDGET_RATE_LIMIT_PER_MINUTE` | Messages par visiteur, par minute | `10` |
| `CORS_ORIGINS` | Origines du dashboard, séparées par des virgules | `http://localhost:5173` |

---

## API

| Méthode | Chemin | Description |
|---|---|---|
| `POST` | `/auth/register` | Créer un compte, renvoie un JWT |
| `POST` | `/auth/login` | Échanger les identifiants contre un JWT |
| `GET` `PATCH` `DELETE` | `/auth/me` | Lire, modifier ou supprimer le compte |
| `POST` | `/auth/me/widget-key` | Régénérer la clé publique du widget |
| `POST` | `/documents` | Uploader et indexer un PDF (champ multipart `file`) |
| `GET` `DELETE` | `/documents/{id}` | — / supprimer un document et ses chunks |
| `GET` | `/documents/{id}/chunks` | Inspecter le découpage du document |
| `POST` | `/search` | Recherche brute d'extraits, utile pour calibrer le seuil |
| `POST` | `/chat` | Poser une question depuis le dashboard |
| `GET` `DELETE` | `/conversations[/{id}]` | Historique |
| `POST` | `/widget/{key}/chat` | Poser une question depuis le widget embarqué |
| `GET` | `/widget/{key}/conversations/{id}` | Restaurer la conversation d'un visiteur |
| `GET` | `/health` | Health check utilisé par Render |

Tout ce qui est sous `/auth`, `/documents`, `/search`, `/chat` et `/conversations` exige
`Authorization: Bearer <token>`.

---

## Notes de conception

**Recherche par compte sur un index partagé.** Un seul index HNSW contient les chunks de tous les
comptes, donc un simple `ORDER BY distance LIMIT k` peut renvoyer des lignes appartenant à d'autres
comptes et perdre en rappel dès qu'on applique le filtre `user_id`. La requête active
`hnsw.iterative_scan = relaxed_order` pour continuer à parcourir l'index jusqu'à obtenir `k` lignes
du compte courant — et `user_id` est dénormalisé sur la table des chunks pour éviter une jointure.

**Deux politiques CORS différentes.** Les routes du dashboard n'acceptent que `CORS_ORIGINS`, mais le
widget doit fonctionner depuis n'importe quel site client. Plutôt que de tout ouvrir, `/widget/*`
accepte toutes les origines et chaque compte restreint son propre widget par une liste de domaines.
Le gestionnaire d'erreurs est enregistré *à l'intérieur* de la couche CORS, pour qu'un crash revienne
en JSON lisible au lieu d'un trompeur « blocked by CORS policy » dans le navigateur.

**L'API REST publique n'a pas accès à la base.** Les tables vivent dans Supabase, dont l'endpoint
REST est joignable avec la clé anon. La routine de démarrage active le row-level security sur toutes
les tables : seule la connexion directe du backend est autorisée.

**Login à temps constant.** Quand l'email est inconnu, un hash Argon2 factice est tout de même
vérifié, pour que le temps de réponse ne révèle pas quelles adresses ont un compte. Même logique sur
les 404 : « n'existe pas » et « appartient à quelqu'un d'autre » sont indiscernables.

**Aucune injection HTML côté client.** La sortie du modèle est rendue par un petit formateur maison
qui produit des nœuds React (ou des nœuds texte dans le widget) — pas de `innerHTML`, pas de
`dangerouslySetInnerHTML` — et les marqueurs de citation `[n]` deviennent de vrais boutons.

---

## Limites connues

- Le rate limiter est en mémoire : il est donc par worker et se réinitialise au redémarrage. Un
  stockage partagé (Redis) serait nécessaire pour monter en charge horizontalement.
- Les réponses arrivent d'un bloc ; le streaming des tokens n'est pas implémenté.
- Le schéma est créé par `Base.metadata.create_all`, sans migrations (Alembic).
- Le seuil de similarité est une constante globale ; un jeu d'évaluation par compte permettrait de
  le calibrer.
- Pas de tests automatisés pour l'instant — le découpage et les règles de retrieval/isolation par
  compte sont les premiers candidats.
