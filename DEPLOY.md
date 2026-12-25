# Board Empire server

Node + WebSocket server for the game. Authoritative state, rooms survive the host closing the tab,
players reconnect into their seat after a refresh.

## Run locally
    npm install
    SITE_DIR=. PORT=8080 npm start
Then open http://localhost:8080

SITE_DIR is the folder holding index.html, main.js, ui.js, engine.js, board.js, styles.css, sounds.js.
The server swaps the peerjs script tag for `window.SERVER_MODE=true`, so the same files serve both
the peer-to-peer site and this server.

## Deploy (needs a host that runs Node, free tiers with no card)
- Render: New > Web Service > build `npm install`, start `npm start`, env SITE_DIR=. (free instance)
- Koyeb: same, run command `npm start`, port 8080, env PORT is set by the platform.
- Deno Deploy: needs the Node compat entry; Render or Koyeb is simpler.

Rooms live in memory. A restart clears live games; add a JSON/Redis store if that matters.

## Static files

The server serves the client from `public/` (override with `SITE_DIR`). The current
client files are already copied there; when the site changes, refresh them with:

    cp ../site/{index.html,main.js,ui.js,engine.js,board.js,flags.js,sounds.js,net.js,styles.css,peerjs.min.js} public/

Tested locally on port 8099: two players, purchase, reload-and-reconnect, three maps.
