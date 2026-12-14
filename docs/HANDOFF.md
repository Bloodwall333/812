# Handoff — 14/12/2026

- P4: LocalRecordsPlugin, SQLite Android nativo com WAL, coleção explícita, CRUD paginado, sondas FTS5/FTS4/trigram. Escolha provisória: SQLite do sistema em vez de @capacitor-community/sqlite, para evitar alteração de dependências sem lockfile gerado e reduzir o APK; validar disponibilidade de FTS no Android alvo. Ainda não é índice de busca, nem migração dos dados antigos.
- P5: SecretsPlugin, AES-256-GCM, AndroidKeyStore, IV aleatório, AAD por registro e AtomicFile em noBackupFilesDir. Chave simétrica do cofre é independente da assinatura APK, que permanece intacta. Não guarda segredos no fallback web.
- MainActivity registra ambos; src/lib/localRecords.ts fornece interfaces de repositório, fallback em memória somente web e cofre Android. Consumidores, migração, exportação de registros não secretos, testes e diagnóstico ainda pendentes. Não exportar cofre.
- Commits P4/P5 aguardam CI; não marcar aceite nem mesclar antes de testes e reconciliação com hotfix 51. Nenhuma mudança no certificado ou gates.
- Fase 4/5 em branches independentes; usar repositório e operações autorizadas, sem coleta agregada de perfis. Próximo: testes P4/P5 e integração; depois inventário do Kit e biblioteca de treino. Fase 3 continua isolada.
