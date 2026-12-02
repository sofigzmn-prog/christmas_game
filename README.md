# Santa's Brief Night

A one-off Christmas party game for the Marketing team: about 16 players, about 30 minutes, run from the host's shared screen. The host plays too.

- **`/`**: join page. Each person enters their name and **one baby photo** before the party.
- **`/host`**: host screen. Lobby, Emoji Decode, Baby Photos, Holiday Trivia, Party Bingo, Finale.

Baby photos are stored under random tokens. The host screen downloads them **without names**, and asks the server who's in a photo only when Reveal is pressed. That's why the host can play the photo round fairly.

## Set up (about 5 minutes)

1. Push this folder to a GitHub repo and import it in Netlify (*Add new site → Import an existing project*). Build settings come from `netlify.toml`.
2. In Netlify, go to *Site configuration → Environment variables* and add **`HOST_KEY`** with any password you like. Then redeploy.
3. Open `https://YOUR-SITE.netlify.app/host`, enter the host key in the Lobby, and post the join link in Slack.
4. Register yourself on the join page as well.

There's nothing else to configure. Photos go to Netlify Blobs, which comes with every Netlify site.

## On the day

Open `/host` on the laptop you'll share from, in the browser where you saved the host key. Scores are kept in that browser.

## After the party

In the Lobby or on the Finale screen, click **Delete everything**. That removes every player and photo from the server. Then delete the site in Netlify, if you like.

## Local development

```bash
npm install
npm i -g netlify-cli
echo "HOST_KEY=dev" > .env
npm run dev          # netlify dev: site + function + local Blobs on http://localhost:8888
```

`npm run build` checks the content JSON, then builds into `dist/`.

## Editing the questions

All content is in `src/content/`. `npm run check` (which also runs on every build) catches typos.

| File | Fields |
|---|---|
| `emoji.json` | `emoji`, `answer`, `kind` (`"Movie"` or `"Song"`) |
| `trivia.json` | `category`, `question`, `options` (2–4), `answer` (must match one option exactly), `note` (optional) |
| `bingo.json` | list of strings, at least 8 |
| `game.json` | `emojiClues`, `triviaQuestions`, `maxPlayers` |

Since the host is also a player, the emoji and trivia answers should be written by someone else, or the host should skip scoring themselves in those rounds. Add new items at the end of a file, because saved games refer to items by position.

## How it fits together

```
index.html / src/join.js       join page (resizes the photo on the phone before upload)
host.html  / src/host.js       host screen: rendering, navigation, events
netlify/functions/api.mjs      the whole backend: /api/register, players, photos, photo, reveal, player, wipe
src/api.js                     host-side client (sends the host key)
src/state.js                   game state S, saved to localStorage
src/scoring.js                 points, awards, ranking, bingo lines
src/players.js                 merges sign-ups from the server into the game
src/photos.js                  photo cache for the host, by anonymous token
src/views/*.js                 one file per screen
src/styles/*.css               split stylesheets
```

| Endpoint | Who | Returns |
|---|---|---|
| `POST /api/register` | anyone | creates or updates one player (name + photo) |
| `GET /api/players` | anyone | names and whether a photo is in, **never** which photo |
| `GET /api/photos`, `/api/photo?t=` | host key | shuffled tokens / image bytes |
| `GET /api/reveal?t=` | host key | the name for one photo |
| `DELETE /api/player?id=`, `POST /api/wipe` | host key | removal |

Players can open the join link again on the same device to change their name or photo. Each device keeps a private edit token, so nobody can overwrite someone else's entry.
