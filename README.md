# Misanthropy

App Android pessoal (antigo "812"), glassmorphism leve em CSS sobre fundo AMOLED (`#000000`).
O `applicationId` continua `app.oitodoze.app812` e o esquema `app812://` também: trocá-los
impediria a atualização por cima das instalações existentes.

| Aba | O que faz |
|---|---|
| **Hoje** | Dias da semana em blocos, cartões deslizantes com números em matriz de pontos (água, semana, jornada), barra de água com atalhos de ml, histórico com desfazer, mosaico (sequência, treino de hoje, média de 7 dias), rotina de protocolos e contadores. |
| **Treino** | Faixa renderizada (cor + graus), sequência/recorde, dias no mês, horas de tatame, heatmap de 18 semanas, modalidades (jiu-jitsu, no-gi, musculação, calistenia, muay thai…), histórico editável, tarefas. |
| **Looksmax** | Pesquisa em Reddit (subs de looksmax/queda de cabelo/skincare), fóruns (looksmax.org, lookism.net, hairlosstalk, tressless…), estudos (Europe PMC/PubMed), Wikipedia, YouTube e web. A capa à esquerda é o preview real do link (`og:image`). Protocolos com dose, adesão, check-ins de eficácia e efeitos colaterais. Salvos. |
| **Chat** | **Público**: um chat único para todo mundo que instalou o app, com apelido e foto de cada um, @menções com notificação e toque no nome para ver o perfil. **Só eu**: conversa privada com texto, fotos, vídeos e voz guardados em `files/chat` (memória privada do app); no navegador, IndexedDB. |
| **Perfil** | Foto, apelido, @username e bio; posts de foto, vídeo ou texto em grade de 3 colunas. Perfis dos outros abrem pelo chat. |
| **Notas** | Dois blocos (Geral e Treino), documento em vidro, modelos, fixar, mover, compartilhar, autosave. |

## Backend social (Supabase)

Chat público, perfis e posts usam o projeto Supabase `cugkqkzoohwwyrfooysh`, em tabelas próprias
(`mz_profiles`, `mz_messages`, `mz_posts`) com RLS, limite de envio no banco e mídia no bucket
`misanthropy`. O app só leva a chave publicável. Cada aparelho entra com uma conta anônima.
Como o projeto tem captcha no cadastro, o app cria a conta pela Edge Function `mz-join`
(limite de 10 contas por hora por rede).

**Push (FCM)**: menções disparam o gatilho `mz_push_on_mention`, que chama a Edge Function
`mz-push`; ela envia pelo Firebase para os tokens em `mz_push_tokens`. Para ligar:
1. No Firebase, adicione o app Android `app.oitodoze.app812` e baixe o `google-services.json`.
   Coloque em `android/app/google-services.json` (ou no secret `GOOGLE_SERVICES_JSON` do GitHub).
   O CI só liga o push no APK se o arquivo for desse pacote.
2. Em Configurações do projeto → Contas de serviço, gere uma chave privada e salve o JSON inteiro
   como secret `FCM_SERVICE_ACCOUNT` nas Edge Functions do Supabase. Sem ele, `mz-push` não faz nada.
Sem push, as menções avisam com o app aberto ou em segundo plano.
A chave do Firebase está no Vault do Supabase (`mz_fcm_service_account`, lida por `mz_fcm_sa()`, só service role).

**Conta oficial e manutenção**: `@misanthropy` posta pelo SQL `select mz_admin_post('texto com @menção')`, que só roda com
acesso de dono ao banco (não existe pela API pública). Erros de todos os aparelhos chegam em `mz_errors`
(o app só escreve, ninguém lê pela API; guarda 14 dias).

## Como obter o APK

Todo push dispara o workflow **APK Misanthropy** (aba *Actions*): typecheck, build, APK assinado e verificado
(`apksigner` v2/v3, `zipalign`, SHA-256), enviado como *artifact*.

Uma **Release** (o que o app baixa e instala sozinho) só é publicada quando:

1. o APK foi assinado com **a chave oficial do 812** — o certificado está fixado no workflow
   (`SIGNING_CERT_SHA256`); com outra chave o APK não instalaria por cima e o build não publica;
2. a versão de `package.json` ainda não tem Release.

### Lançar uma atualização
1. Suba a versão em `package.json`: `1.0.N` → `1.0.N+1` (o `N` vira o `versionCode`; o updater compara por ele).
2. Escreva as novidades em `RELEASE_NOTES.md` (linhas começando com `- ` viram o cartão de atualização).
3. Push num branch que tenha a chave (veja abaixo). O app avisa sozinho em até ~20 min ou em *Ajustes → Procurar atualização*.

### Chave de assinatura (importante)
A partir da v1.0.8 o 812 usa uma **chave nova** (a das versões 1.0.1–1.0.7 ficou no repositório antigo).
Por isso a v1.0.8 precisa ser instalada **manualmente, desinstalando a versão antiga antes**. Daí em diante,
o app se atualiza sozinho.

A chave foi criada pelo primeiro build e está no **cache das Actions**, visível só no branch que a criou e
válida por 7 dias sem builds. **Torne-a permanente (uma vez só):**
1. GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained*: crie um token só para
   este repositório com a permissão **Secrets: Read and write**.
2. Neste repositório: *Settings → Secrets and variables → Actions → New repository secret*, nome `ADMIN_TOKEN`.
3. Rode o workflow de novo no mesmo branch (*Actions → APK 812 → Run workflow*). Ele copia a chave para os secrets
   `KEYSTORE_B64` / `KEYSTORE_PASSWORD`. Depois disso ela vale em qualquer branch e o `ADMIN_TOKEN` pode ser apagado.

## Desenvolvimento
```bash
npm ci
npm run dev                 # navegador
npm test                    # testes unitários (vitest)
npx vite build && npm run e2e  # teste ponta a ponta no Chromium
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease -PversionCode=9 -PversionName=1.0.9
node scripts/icons.mjs      # regenera ícones a partir de scripts/icon-source.jpg
```
Requer Node 24+ e JDK 21.

## Créditos
Liquid Glass portado de [ui-layouts/uilayouts](https://github.com/ui-layouts/uilayouts) (MIT, ver `THIRD_PARTY_ui-layouts_LICENSE.txt`).
Ícones [Lucide](https://lucide.dev) (ISC). Fontes Inter e Source Serif 4 (OFL).
