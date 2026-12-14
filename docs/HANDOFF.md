# Handoff — 14/12/2026
Release publicada: v1.0.50, run 49303954140 verde. APK oficial: https://github.com/Bloodwall333/812/releases/download/v1.0.50/Misanthropy-v1.0.50.apk
- Hotfix 1.0.51: fase-hotfix-51, commits 97a5a7c (idioma), f503759 (FAB Home), 2b29ac6 (clearance e bump), run 49310723874. Não integrar até CI integralmente verde; publicar apenas pela branch de release.
- Fase 2: Worker/KV existentes 812-edge e 812-kv; run 49307817270 verde. P1 falhou em 49307817246: forum.test.ts importava módulo removido. Removido somente teste da funcionalidade descontinuada em 3dc03e7, run 49310799897. Medir bundle após CI e reconciliar hotfix antes de integrar. P4–P9 pendentes.
- Fase 3: branch fase-3 criada da release 1.0.50, módulo de catálogo oficial isolado em 4f7737b; runs 49310987685 e 49310987764. Ainda não conectado ao Worker publicado. Sem secrets TMDB_TOKEN/YT_KEY, flag cinema permanece desligada. Próximos: controle de cota/acesso, integração edge, UI e testes de atribuição e links oficiais.
- Não promover para estável nem alterar recursos Cloudflare existentes fora de 812-. Não exportar credenciais. Testes locais npm indisponíveis neste ambiente; CI é a evidência.
