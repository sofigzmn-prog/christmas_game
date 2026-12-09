# Jingle & Mingle

A one-off Christmas party game for the Marketing team: about 16 players, about 30 minutes, on a video call. The host plays too.

- **`/` (player app):** before the party, each person signs up with their name and **one baby photo**. During the party they keep it open, on a laptop or phone: every question appears there, they answer there, and they see the live leaderboard.
- **`/host` (host screen):** shared in the call. The host moves through the rounds and presses **Reveal**. Reveal locks the answers and scores everyone automatically.

Rounds: Emoji Decode (multiple choice against a 30-second clock, faster right answers score more), Baby Photos (pick a name from a dropdown, then everyone votes for the cutest baby), Holiday Trivia (also 30 seconds a question, scored by speed), and the Finale: a drumroll, then **Reveal final score** raises the podium from 3rd to 1st, on the shared screen and on every player's screen at the same time.

**Nothing is given away early:**
- Players get each question without its answer.
- The questions and answers stay on the server, behind the host key, and are never in the public JavaScript.
- Baby photos reach the host screen under random tokens, with no names attached. The server gives the name only on Reveal.
- Nobody can guess their own photo or vote for themselves.

## Set up (about 5 minutes)

1. Push this folder to a GitHub repo and import it in Netlify (*Add new site → Import an existing project*). Build settings come from `netlify.toml`.
2. In Netlify, go to *Site configuration → Environment variables* and add **`HOST_KEY`** with any password you like. Then redeploy.
3. Open `https://YOUR-SITE.netlify.app/host`, enter the host key in the Lobby, and post the join link in Slack.
4. Register yourself on the join page as well.

There's nothing else to configure. Photos go to Netlify Blobs, which comes with every Netlify site.

## On the day

1. Open `/host` on the laptop you'll share from, in the browser where you saved the host key. The leaderboard should say **● Live on players' screens**.
2. Everyone opens the join link and keeps it open. Anyone playing on a different computer from the one they signed up on uses the **personal link** shown on their "You're registered" screen.
3. To play as well, the host opens the join link in a second tab or on their phone. Not playing? Add your own baby photo under **Your baby photo** in the Lobby instead: it's in the Baby Photos round and the cutest-baby vote, but you don't answer questions or appear on the leaderboard. Players never see this option.
4. For each question: show it, wait for the "n of N answered" counter, then press **Reveal** (or R). In Emoji Decode and Holiday Trivia, each clue or question stays hidden until you press **Start** (or S); after that, **Next** starts the next one right away. The 30-second countdown shows on the host screen and on every player's screen, and the clue locks and scores itself when time runs out (Reveal ends it early). Use the arrow keys to move on. To correct a score, tap a name under "Who got it?" or use **Adjust** on the leaderboard.

Scores live in the host's browser and are pushed to players' screens after every change. When someone scores, their row lights up and their points count up to the new total, then the rows slide into their new order. After Rounds 1 and 2 a results screen shows the same on everyone's screen. After Round 3, **To the finale** goes straight to the drumroll, and the scores stay hidden until the podium has risen.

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
| `emoji.json` | `emoji`, `answer`, `kind` (`"Movie"`, `"Song"`, `"Book"` or `"TV Show"`) |
| `trivia.json` | `category`, `question`, `options` (2–4), `answer` (must match one option exactly), `note` (optional) |
| `game.json` | `emojiClues`, `emojiSeconds` (time per clue), `emojiPoints` (`max` for an instant right answer, falling to `min` at the buzzer), `triviaQuestions`, `triviaSeconds`, `triviaPoints` (same idea as the emoji ones), `maxPlayers` |

Emoji clues become multiple choice on their own: the right title plus three others of the same kind. Add new items at the end of a file, because saved games refer to items by position.

## How it fits together

```
index.html / src/player.js     player app: sign-up, answering, live leaderboard
host.html  / src/host.js       host screen: rendering, navigation, events
netlify/functions/api.mjs      the whole backend: /api/register, players, photos, photo, reveal, player, wipe
src/api.js                     host-side client (sends the host key)
src/state.js                   game state S, saved to localStorage
src/scoring.js                 points, awards, ranking, leaderboard movement
src/players.js                 merges sign-ups from the server into the game
src/photos.js                  photo cache for the host, by anonymous token
src/views/*.js                 one file per screen
src/styles/*.css               split stylesheets
```

| Endpoint | Who | Returns |
|---|---|---|
| `POST /api/register` | anyone | creates or updates one player (name + photo) |
| `GET /api/players` | anyone | names and whether a photo is in, **never** which photo |
| `GET /api/live` | anyone | what's on screen now: question and options, the answer only once revealed, the leaderboard |
| `POST /api/answer` | registered player | saves their choice while the question is open |
| `GET /api/live-photo` | anyone | the baby photo currently on screen |
| `PUT /api/live`, `GET /api/answers?k=` | host key | publish the screen / read the answers |
| `GET /api/content` | host key | emoji and trivia, answers included |
| `GET /api/photos`, `/api/photo?t=` | host key | shuffled tokens / image bytes |
| `GET /api/reveal?t=` | host key | the name for one photo |
| `DELETE /api/player?id=`, `POST /api/wipe` | host key | removal |

Players can open the join link again on the same device to change their name or photo. Each device keeps a private edit token, so nobody can overwrite someone else's entry.
