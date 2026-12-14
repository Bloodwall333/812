# Handoff — 14/12/2026

- Última beta publicada confirmada no handoff anterior: v1.0.50 (run 49303954140). Dono relata instalação manual de v1.0.51.
- Hotfix U1–U3: commit 346c9ff3eba879dc7c4bfed06e6bb75ccfe35e9d, run 49312187534 verde, mas publicação bloqueada corretamente pela branch fase-hotfix-51 e assinatura descartável (official=false). Integrado por fast-forward na release, sem alterar gates; run 49316259702 enfileirado, publicação ainda não confirmada. Não substituir certificado oficial.
- Fase 2: branch fase-2 divergiu da release em 8 commits próprios e 4 do hotfix no momento da inspeção. Worker/KV 812-edge e 812-kv existentes segundo handoff anterior; reconciliar hotfix e validar CI. P4 SQLite/FTS e P5 cofre Android ainda pendentes.
- Fase 3: catálogo isolado na fase-3, ainda não integrado; reconciliar hotfix e verificar CI, credenciais e flag cinema antes de publicar.
- Fases 4 e 5: branches fase-4 e fase-5 criadas da release após integração do hotfix. Nenhuma implementação nova validada ainda. Kit limitado a utilidades e operações autorizadas, sem coleta agregada de perfis de terceiros; calistenia com biblioteca, rotina, histórico, modo praça e contador local. Próximo: P4/P5 e inventário do Kit.
- Preservar gates, assinatura oficial, design system, lazy chunks e limite do bundle. Cloudflare somente prefixo 812-. Testes locais npm não executados neste turno; CI será evidência. Não promover para estável.

## Atualização — fases 4 e 5
- v1.0.51: run 49316259702 concluído com sucesso, inclusive verificação, emulador e publicação. APK oficial: https://github.com/Bloodwall333/812/releases/download/v1.0.51/Misanthropy-v1.0.51.apk
- Fase 4: inventário inicial de tools.ts, registry de 35 operações locais, Kit V2 com busca, categorias, recentes, favoritos, resultados e navegação lazy. Run 49321484604 pendente. Não inclui recon automatizado ou coleta de perfis; integração SQLite, flags, testes específicos, inventário dos outros arquivos e revisão de traduções ainda pendentes.
- Fase 5: 103 movimentos selecionados da base yuhonas/free-exercise-db com nomes pt-BR, fotos remotas e instruções originais (inglês), oito trilhas de skills com critérios por séries registradas, gerador por nível/equipamento/tempo, interface acessível pelo Treino em lazy chunk. Run 49321496389 pendente. Persistência provisória em localStorage; fotos offline, revisão de licenças das imagens, tradução integral, contador, modo praça, testes e integração P4 ainda pendentes.
- P4/P5: run 49318312077 em andamento. Nenhuma fase nova mesclada ou publicada; preservar gates e reconciliar branches antes de merge.
