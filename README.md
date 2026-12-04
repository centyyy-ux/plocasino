# SHUFFLE App — backend + kasyno + admin

Folder gotowy pod **Neon Postgres** i **Vercel**.

## Co jest w środku

| ścieżka | opis |
|---|---|
| `sql/schema.sql` | tabele: users, promo, redemptions, rounds, admin_actions |
| `app/api/auth/*` | register, login, logout (JWT cookie) |
| `app/api/me` | aktualny user + saldo |
| `app/api/promo/redeem` | kody promocyjne |
| `app/api/bet` | zapis rundy + saldo na serwerze |
| `app/api/admin/*` | lista userów, ustaw saldo, ban |
| `app/admin` | prosty panel admina |
| `public/casino.html` | UI kasyna podpięte pod API |
| `public/api-bridge.js` | fetch wrapper |
| `scripts/init-db.js` | wgraj schema |
| `scripts/seed.js` | utwórz admina |

---

## 1. Baza (Neon — darmowy Postgres)

1. Wejdź na [https://neon.tech](https://neon.tech) → założ konto → **Create project**.
2. Skopiuj **connection string** (`postgresql://...`).
3. W SQL Editor Neon wklej całą zawartość `sql/schema.sql` → Run  
   **albo** lokalnie po ustawieniu `.env.local`:
   ```bash
   npm run db:init
   ```

---

## 2. Lokalnie

```bash
cd shuffle-app
cp .env.example .env.local
```

Edytuj `.env.local`:

```env
DATABASE_URL=postgresql://...z-neon...
JWT_SECRET=jakis-super-dlugi-losowy-ciag-min-32-znaki
ADMIN_USER=admin
ADMIN_PASS=twoje-mocne-haslo
```

```bash
npm install
npm run db:init    # schema + kody promo
npm run db:seed    # konto admin
npm run dev
```

- Kasyno: http://localhost:3000/casino.html  
- Admin: http://localhost:3000/admin  
- Zaloguj się adminem z seeda → panel `/admin`

---

## 3. Vercel + domena

```bash
npm i -g vercel
vercel login
cd shuffle-app
vercel
```

W dashboardzie Vercel → Project → **Settings → Environment Variables**:

- `DATABASE_URL` = ten sam connection string z Neon  
- `JWT_SECRET` = ten sam co lokalnie  
- (opcjonalnie) `ADMIN_USER` / `ADMIN_PASS` tylko do seeda lokalnego

Deploy:

```bash
vercel --prod
```

**Domena:** Vercel → Project → **Domains** → dodaj swoją domenę (DNS jak każe Vercel).

Po deployu schema już musi być na Neon (raz `db:init` / SQL Editor). Seed admina też raz lokalnie albo ręcznie w SQL:

```sql
-- przykład: ustaw role admin istniejącego usera
UPDATE users SET role = 'admin' WHERE username_lc = 'twojnick';
```

---

## 4. Kontrola nad graczami

Jako **admin** (`role = 'admin'`):

- `/admin` — lista kont, saldo, ban/unban  
- API:
  - `GET /api/admin/users`
  - `POST /api/admin/balance` `{ "userId": "...", "balance": 100 }`
  - `POST /api/admin/ban` `{ "userId": "...", "banned": true, "reason": "..." }`

Każda akcja admina leci do `admin_actions` (audit).

Saldo gracza jest w Postgres — **nie w localStorage**.  
Rundy opcjonalnie w `rounds` przez `POST /api/bet`.

---

## 5. Frontend ↔ API

`public/api-bridge.js` + `casino.html`:

- login / register / logout → cookie sesji  
- promo → serwer dolicza saldo  
- po grze `pay()` / przegrana → `POST /api/bet` synchronizuje balance  

**Uwaga:** wynik gry (win/loss) nadal liczy przeglądarka.  
Pełna kontrola „nie da się oszukać devtools” = przenieść RNG gier na serwer (kolejny krok).  
Na start masz trwałe konta, saldo, kody, bany, log rund.

---

## 6. Kody promo

W bazie po `schema.sql`:

`SHUFFLE100`, `WELCOME50`, `START25`, `VIP500`, `BONUS200`, `TEST10`, `MEGA1000`

Dodanie kodu:

```sql
INSERT INTO promo_codes (code, amount, active) VALUES ('NOWY', 75, TRUE);
```

---

## 7. Checklist przed publiczną domeną

- [ ] `JWT_SECRET` długi i tajny  
- [ ] admin z mocnym hasłem  
- [ ] Neon nie jest publicznie otwarty bez hasła  
- [ ] Vercel env ustawione na Production  
- [ ] przetestowany login / kod / ban / zmiana salda  

---

## Szybki test API (curl)

```bash
# register
curl -c cookies.txt -X POST http://localhost:3000/api/auth/register \
  -H 'content-type: application/json' \
  -d '{"username":"gracz1","password":"test1234"}'

# me
curl -b cookies.txt http://localhost:3000/api/me

# promo
curl -b cookies.txt -X POST http://localhost:3000/api/promo/redeem \
  -H 'content-type: application/json' \
  -d '{"code":"START25"}'
```
