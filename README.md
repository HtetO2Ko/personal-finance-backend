# Personal Finance Backend

Backend API for a personal finance application. The current API includes health
checking, user registration, login, and access-token renewal. PostgreSQL is used
for persistence through Prisma ORM.

## Requirements

- Node.js and npm
- PostgreSQL 15 or newer

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local environment file:

   ```bash
   cp .env.example .env
   ```

3. Set the values in `.env`:

   | Variable | Purpose |
   | --- | --- |
   | `DATABASE_URL` | PostgreSQL connection string |
   | `JWT_SECRET` | Secret used to sign access and refresh tokens |
   | `ADMIN_BOOTSTRAP_SECRET` | One-time secret used to create the first root admin |
   | `PORT` | HTTP port (defaults to `5050`) |
   | `NODE_ENV` | Runtime environment |

   Use separate, randomly generated values for `JWT_SECRET` and
   `ADMIN_BOOTSTRAP_SECRET`. For example, generate each with:

   ```bash
   openssl rand -hex 32
   ```

   Do not commit `.env` or share its secrets.

4. Apply the committed database migrations:

   ```bash
   npm run db:migrate
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

The server listens at `http://localhost:5050` by default. Check
`http://localhost:5050/health` to verify it is running.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the API with watch mode |
| `npm run build` | Compile TypeScript into `dist/` |
| `npm start` | Run the compiled server |
| `npm run typecheck` | Typecheck without generating build output |
| `npm test` | Run unit and HTTP integration tests (persistence is mocked) |
| `npm run db:migrate` | Apply planned Prisma migrations |
| `npm run db:migrate:plan -- --name <name>` | Plan a migration |
| `npm run contract:emit` | Regenerate Prisma contract JSON and TypeScript types |

When changing `src/prisma/contract.prisma`, regenerate the contract and plan a
migration before applying it.

## API

All authentication endpoints are mounted under `/api/auth`.

### Health check

`GET /health`

Returns the API status.
