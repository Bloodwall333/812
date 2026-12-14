# Misanthropy — roteiro
Status [x] somente após CI verde; itens em implementação permanecem abertos.

## Parte A — Fase 1 / publicação beta
- [x] A1 concorrência por branch
- [ ] A2 gates de beta com APK assinado e emulador
- [ ] A3 promoção manual
- [ ] A4 canais beta/estável e testes
- [x] A5 migração Phosphor, verificadores e conteúdo do usuário
- [ ] E4 novidades da versão
- [ ] A6 beta v1.0.50

## Fase 2 — Fundação
- [ ] 2.1 Worker 812-edge, cache, flags, limites, health e deploy
- [ ] 2.2 SQLite e FTS5 / fallback
- [ ] 2.3 cofre Android
- [ ] 2.4 navegação: remover Clipes e UX, preservar Mídia e dados legados no .812bak, fallback home e testes de contagem da dock
- [ ] 2.5 verificadores de bundle e segredos
- [ ] E1 flags remotas
- [ ] E2 erros sem conteúdo e sourcemaps privados
- [ ] E3 backup completo sem segredos

## Fase 3 — Cinema e YouTube
- [ ] 3.1–3.8 catálogo, logos, classificação BR, provedores, trailer, lista, UI e YouTube oficial
## Fase 4 — Kit
- [ ] 4.1–4.4 registro curado, operações autorizadas e política de privacidade; sem agregação de dados de terceiros nem automação ofensiva
## Fase 5 — Treino I
- [ ] 5.1 biblioteca
- [ ] 5.2 skills
- [ ] 5.3 rotina
- [ ] 5.4 modo praça
- [ ] 5.5 contador
- [ ] E5 widget
- [ ] E6 lembretes
## Fase 6 — Treino II
- [ ] 6.1–6.5 modelo licenciado, visual, poses, desempenho e mascote
## Fase 7 — Dev
- [ ] 7.1–7.6 repos, deck, CI, bots, hospedagem e prompts
- [ ] E7 card de falhas
## Fase 8 — Busca
- [ ] 8.1–8.5 gestos, índice, fontes, resultados e benchmark
## Transversal
- [ ] E8 métricas somente locais
- [ ] E9 diagnóstico de um toque

Decisões: React/Capacitor preservado. Phosphor 2.1.10 exporta arquivos *.es.js, não *.mjs; o verificador usa o padrão de exports instalado. Canal padrão beta durante 1.0.x; voltar ao padrão estável na 1.1.0 (preservar escolha explícita). CI verde da base: run 49298023906. Promoção somente por ação manual do dono.

Ordem de integração: fase-2 bloqueia 3/4/5/7; fase-6 depende de 5; fase-8 depende de todas. Somente código validado entra na branch de release; tags beta automáticas apenas nessa branch. Não marcar remoção de dados como entregue antes do backup de ida e volta.
