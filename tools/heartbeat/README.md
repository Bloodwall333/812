# Heartbeat dos bots

Configure `HB_BOT` (behanc, playbot, pix, downloader ou inluvianna), `HB_SECRET` (o mesmo valor do segredo correspondente no Worker) e, opcionalmente, `EDGE_URL`.

Node 18+ (ESM): copie heartbeat.js (renomeie para heartbeat.mjs se o projeto usar CommonJS) e chame `startHeartbeat({version:'1.0'})` após iniciar o bot.

Python 3.9+: copie heartbeat.py e chame `start_heartbeat(version="1.0")` após iniciar o bot.

O envio ocorre a cada 60 segundos. A função devolvida encerra o monitor. Não registre os segredos. A versão deve ser numérica com até quatro componentes; getError/get_error pode devolver network, timeout, storage, runtime ou None/null.
