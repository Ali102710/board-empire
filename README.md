# Board Empire - server build

Node + `ws` server that holds the rooms, so a game survives the host closing the tab
and players come back to their seat after a refresh.

## Run locally

    npm install
    npm start          # http://localhost:8099 (PORT overrides)

## Deploy on Render (free, no card)

1. Create a free GitHub account, then a new public repository.
2. Put this folder's contents in it (git init, commit, push).
3. On render.com: New > Web Service > connect the repo. Render reads `render.yaml`:
   runtime node, build `npm install`, start `npm start`, plan free.
4. Wait for the first build, then open the https URL Render gives you.

Notes: the free instance sleeps after 15 minutes with nobody connected; the first
visitor waits about a minute for it to wake. Rooms live in memory, so a restart or a
sleep clears a game in progress.

## Client files

The server serves the client from `public/`. After changing the site, refresh it:

    cp ../site/{index.html,main.js,ui.js,engine.js,board.js,flags.js,sounds.js,net.js,styles.css,peerjs.min.js} public/
