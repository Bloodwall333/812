# 812

App Android pessoal com visual iOS 26/27 **Liquid Glass**, fundo AMOLED (`#000000`).

| Aba | O que faz |
|---|---|
| **Hoje** | Água com botão grande sobre a foto (refração real WebGL), atalhos de ml, quantidade personalizada, histórico com horário, desfazer. Resumo do treino, contadores que você define, rotina de protocolos do dia. |
| **Treino** | Faixa renderizada (cor + graus), sequência/recorde, dias no mês, horas de tatame, heatmap de 18 semanas, modalidades (jiu-jitsu, no-gi, musculação, calistenia, muay thai…), histórico editável, tarefas. |
| **Looksmax** | Pesquisa em Reddit (subs de looksmax/queda de cabelo/skincare), fóruns (looksmax.org, lookism.net, hairlosstalk, tressless…), estudos (Europe PMC/PubMed), Wikipedia, YouTube e web. A capa à esquerda é o preview real do link (`og:image`). Protocolos com dose, adesão, check-ins de eficácia e efeitos colaterais. Salvos. |
| **Notas** | Dois blocos (Geral e Treino), documento em liquid glass, modelos, fixar, mover, compartilhar, autosave. |

## Como obter o APK

Todo push dispara o workflow **APK 812** (aba *Actions*): typecheck, build, APK assinado e verificado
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
