# 812

App Android pessoal com visual iOS 26/27 **Liquid Glass**, fundo AMOLED (`#000000`).

| Aba | O que faz |
|---|---|
| **Hoje** | Água com botão grande sobre a foto (refração real WebGL), atalhos de ml, quantidade personalizada, histórico com horário, desfazer. Resumo do treino, contadores que você define, rotina de protocolos do dia. |
| **Treino** | Faixa renderizada (cor + graus), sequência/recorde, dias no mês, horas de tatame, heatmap de 18 semanas, modalidades (jiu-jitsu, no-gi, musculação, calistenia, muay thai…), histórico editável, tarefas. |
| **Looksmax** | Pesquisa em Reddit (subs de looksmax/queda de cabelo/skincare), fóruns (looksmax.org, lookism.net, hairlosstalk, tressless…), estudos (Europe PMC/PubMed), Wikipedia, YouTube e web. A capa à esquerda é o preview real do link (`og:image`). Protocolos com dose, adesão, check-ins de eficácia e efeitos colaterais. Salvos. |
| **Notas** | Dois blocos (Geral e Treino), documento em liquid glass, modelos, fixar, mover, compartilhar, autosave. |

## Como obter o APK

Todo push dispara o workflow **APK 812** (aba *Actions*), que compila, assina, verifica a assinatura
(`apksigner` v2/v3, `zipalign`, SHA-256) e publica em **Releases**. Abra a Release mais recente no celular e baixe o `.apk`.

### Assinatura permanente (recomendado)
Sem configurar nada, a chave fica no cache das Actions (expira após 7 dias sem builds; aí a próxima versão
exigirá desinstalar a anterior). Para uma chave permanente, crie em *Settings → Secrets and variables → Actions*:

- `KEYSTORE_B64`: `base64 -w0 sua-chave.jks`
- `KEYSTORE_PASSWORD`: senha da keystore (alias `app812`)

Gerar uma chave: `keytool -genkeypair -keystore sua-chave.jks -alias app812 -keyalg RSA -keysize 4096 -validity 10000`

## Desenvolvimento
```bash
npm ci
npm run dev                 # navegador
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease
node scripts/icons.mjs      # regenera ícones a partir de scripts/icon-source.jpg
```
Requer Node 24+ e JDK 21.

## Créditos
Liquid Glass portado de [ui-layouts/uilayouts](https://github.com/ui-layouts/uilayouts) (MIT, ver `THIRD_PARTY_ui-layouts_LICENSE.txt`).
Ícones [Lucide](https://lucide.dev) (ISC). Fontes Inter e Source Serif 4 (OFL).
