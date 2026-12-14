# Sinal de atividade

No celular, abra o painel do 812-edge, Configurações, Variáveis e Secrets. Para o bot escolhido, cadastre HB_SECRET_BEHANC, HB_SECRET_PLAYBOT, HB_SECRET_PIX, HB_SECRET_DOWNLOADER ou HB_SECRET_INLUVIANNA com um valor aleatório exclusivo. No painel do bot, defina BOT_ID com o nome em minúsculas e HB_SECRET com o mesmo valor. Use a opção de segredo do painel. Não salve esses dados no código.

O monitor só aceita códigos de erro network, storage, timeout e runtime. Não envie nomes de usuários, mensagens ou rastros de exceção. O alerta depende de TG_CRASH_TOKEN e TG_CRASH_CHAT. No plano gratuito o KV tem mil escritas por dia. Não ative o envio contínuo a cada minuto em produção com este armazenamento. Para cinco bots é necessário agregar medições antes de persistir.

## Python 3.11

Execute a função abaixo com asyncio.create_task(heartbeat()) dentro do loop principal. O exemplo usa httpx e Linux.

```python
import asyncio, hashlib, hmac, json, os, time, httpx

async def heartbeat():
    bot = os.environ["BOT_ID"]
    secret = os.environ["HB_SECRET"].encode()
    started = time.monotonic()
    async with httpx.AsyncClient(timeout=8) as client:
        while True:
            stamp = str(int(time.time()))
            with open("/proc/self/statm") as fp:
                memory = int(fp.read().split()[1]) * os.sysconf("SC_PAGE_SIZE") // 1048576
            body = json.dumps(dict(uptime=int(time.monotonic()-started),memory=memory,version="1.0"))
            sig = hmac.new(secret, f"{bot}.{stamp}.{body}".encode(), hashlib.sha256).hexdigest()
            try:
                await client.post("https://812-edge.kenedyreichskonkordat.workers.dev/hb/"+bot,
                    content=body, headers={"X-812-Time":stamp,"X-812-Signature":sig})
            except httpx.HTTPError:
                pass
            await asyncio.sleep(60)
```

## Node

```js
import {createHmac} from 'node:crypto'
async function heartbeat(){
 const {BOT_ID:bot,HB_SECRET:key}=process.env
 const stamp=String(Math.floor(Date.now()/1000))
 const body=JSON.stringify({version:'1.0',uptime:process.uptime(),memory:process.memoryUsage().rss/1048576})
 const signature=createHmac('sha256',key).update(bot+'.'+stamp+'.'+body).digest('hex')
 await fetch('https://812-edge.kenedyreichskonkordat.workers.dev/hb/'+bot,{method:'POST',body,signal:AbortSignal.timeout(8000),headers:{'X-812-Time':stamp,'X-812-Signature':signature}}).catch(()=>{})
}
void heartbeat()
setInterval(heartbeat,60000)
```
