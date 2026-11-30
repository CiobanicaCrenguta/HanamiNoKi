# Hanami: pornire pe laptop

Ai nevoie de Node 24 sau mai nou (`node -v`) și de un subreddit de test unde ești moderatoare.

## O singură dată

```
cd "%USERPROFILE%\Documents\hanami"
npm install
npx devvit login
```

`devvit login` deschide browserul. Fii logată pe Reddit acolo și apasă **Allow**.

Numele aplicației e în `devvit.json` (`"name": "hanami-daily"`). Numele trebuie să fie unic pe tot Reddit-ul. Dacă e ocupat, la pasul următor primești o eroare: schimbă-l (de exemplu `hanami-garden`) și rulează din nou.

## Ca să vezi jocul pe Reddit

```
npm run build
npx devvit playtest NUMELE_SUBREDDITULUI
```

Fără „r/” în față. `playtest` urcă aplicația pe subreddit-ul de test și o reîncarcă la fiecare modificare. Pe subreddit, din meniul cu trei puncte al comunității, alegi **Hanami: new daily post** ca să creezi postarea jocului.

## Dacă ceva nu merge

- **`node` nu e recunoscut:** instalează Node 24 LTS de pe nodejs.org, apoi deschide un terminal nou.
- **Eroare la `devvit login`:** rulează din nou comanda. Dacă browserul nu se deschide, copiază linkul din terminal în browser.
- **Orice altceva:** deschide Claude Code în folderul acesta și spune-i ce scrie în terminal.
