# Entrega do Misanthropy

A referência de cada linha indica o último código avaliado. FALTA inclui itens sem comprovação de aceite no Android. A versão publicada é a beta 1.0.54.

- 0.1 FEITO · 6be7eec · Atualização sobre a 1.0.51, certificado e abertura no Android, execução 135
- 0.2 FALTA · b4c0f8e · Migração da assinatura para Secrets
- 0.3 FEITO · 90ba816 · Disponibilidade do Cinema no Android
- 0.4 FALTA · 44b1368 · Início, meta de água e idioma no Android

- 0.5 FEITO · f210e80 · Português nas 14 abas em Chromium e medidas do Início em 320, 360 e 393 px

- 0.6 FEITO · b4c0f8e · PR 2, execução 147, assinatura oficial em cache, atualização de 1.0.51 e quatro rótulos no Android

[Execução 177](https://github.com/Bloodwall333/812/actions/runs/49463282614) · APK de teste 1.0.55, certificado da 1.0.51, atualização e duas aberturas no Android 14. Capturas de Cinema com classificação 14, Minha lista vazia e YouTube com vídeo. O Worker 259160f retornou 20 títulos e 50 vídeos. A implantação automática ainda depende dos Secrets. O teste não comprova persistência da lista nem reprodução externa.

## Fase 2

- 2.1 FALTA · 259160f · Worker ativo e validado na execução 177, falta deploy pela CI
- 2.2 FALTA · 44b1368 · SQLite
- 2.3 FALTA · 44b1368 · Cofre
- 2.4 FALTA · 44b1368 · Navegação
- 2.5 FEITO · f210e80 · Orçamento e ícones

## Fase 3

- 3.1 FEITO · 90ba816 · Dados
- 3.2 FALTA · eb13bbb · Logos
- 3.3 FEITO · 90ba816 · Classificação BR
- 3.4 FALTA · eb13bbb · Onde assistir
- 3.5 FALTA · eb13bbb · Trailer
- 3.6 FALTA · eb13bbb · Lista local
- 3.7 FALTA · eb13bbb · Prateleiras
- 3.8 FALTA · 90ba816 · YouTube abriu no Android, falta validar reprodução e avatar

## Fase 4

- 4.0 FALTA · 44b1368 · Preparação
- 4.1 FALTA · 44b1368 · Registro
- 4.2 FALTA · 44b1368 · Tela do Kit
- 4.3 FALTA · 44b1368 · Dados públicos
- 4.4 FALTA · 44b1368 · Segurança
- 4.5 FALTA · 44b1368 · Utilidades
- 4.6 FALTA · 44b1368 · Política
- 4.7 FALTA · 44b1368 · Aceite

## Fase 5

- 5.1 FALTA · 44b1368 · Movimentos
- 5.2 FALTA · 44b1368 · Árvore de habilidades
- 5.3 FALTA · 44b1368 · Nível e rotina
- 5.4 FALTA · 44b1368 · Registro
- 5.5 FALTA · 44b1368 · Remoção da Praça
- 5.6 FALTA · 44b1368 · Contador
- 5.7 FALTA · 44b1368 · Integração
- 5.8 FALTA · 44b1368 · Aceite

## Fase 6

- 6.1 FALTA · 44b1368 · Mixamo e Y Bot
- 6.2 FALTA · 44b1368 · Visual
- 6.3 FALTA · 44b1368 · Poses
- 6.4 FALTA · 44b1368 · Mascote
- 6.5 FALTA · 44b1368 · Aceite

## Fase 7

- 7.1 FALTA · 44b1368 · Em alta
- 7.2 FALTA · 44b1368 · Repositórios e CI
- 7.3 FALTA · 44b1368 · Bots
- 7.4 FALTA · 44b1368 · Recursos
- 7.5 FALTA · 44b1368 · Prompts
- 7.6 FALTA · 44b1368 · Aceite

## Fase 8

- 8.1 FALTA · 44b1368 · Abertura
- 8.2 FALTA · 44b1368 · Índice
- 8.3 FALTA · 44b1368 · Fontes
- 8.4 FALTA · 44b1368 · Resultados
- 8.5 FALTA · 44b1368 · Desempenho
- 8.6 FALTA · 44b1368 · Aceite

## Serviços e música

- 1.1 FEITO · 5fb8157 · Endereço central, verificação da conta antiga e KV
- 1.2 FALTA · 259160f · Smoke real aprovado, deploy automático depende de CLOUDFLARE_API_TOKEN
- 1.3 FEITO · 259160f · Saúde, versão, KV e presença dos serviços no Worker
- 1.6 FALTA · 259160f · Limites por instância, sem coordenação global por IP
- 9.1 FALTA · 7719c8b · Código local do Square e capturas de referência
- 9.2 FALTA · 7719c8b · Retoques de acessibilidade e contraste
- 9.3 FALTA · 259160f · Descoberta e metadados
- 9.4 FALTA · 7719c8b · SoundCloud
- 9.5 FALTA · 7719c8b · Fila, transições e letras
- 9.6 FALTA · 7719c8b · Integração e desempenho
- 9.7 FALTA · 7719c8b · Recuperação de reprodução

## Cinema e Dev — continuidade da 1.0.55

- PARCIAL · Proxy de imagens ligado ao roteador, cache TMDB de sete dias, validação de formato e tamanho, componente de fallback no Cinema/YouTube e testes unitários adicionados. Diagnóstico real no aparelho e no emulador, demais telas, srcset, cache do catálogo e validação visual ainda pendentes.
- NÃO FEITO · Publicação assinada, validação do CI e seções Dev: pendentes.

- PARCIAL · Dev: paginação de repositórios públicos, busca e filtros, estados traduzidos, detalhe interno com metadados e linguagens, chips roláveis e sinal dos bots traduzido. Repositórios privados não são expostos por este Worker sem autenticação de usuário; adicionar autenticação é pré-requisito. Sete abas, virtualização, biblioteca, telemetria e validação ainda pendentes.

- PARCIAL · Heartbeat: clientes Node e Python, teste de compatibilidade e preparação dos cinco segredos no workflow. Bots externos ainda precisam receber os clientes e segredos; implantação e teste em produção não realizados.
- BLOQUEIO CONFIRMADO · CI do Worker: CLOUDFLARE_API_TOKEN ausente. CI de publicação anterior: assinatura oficial indisponível nesta branch (KEYSTORE_B64 e KEYSTORE_PASSWORD). Não foi gerada chave substituta.

- PARCIAL · Conectar GitHub: token fine-grained no cofre Android existente, consultas GET diretamente ao GitHub, lista autenticada com paginação e filtros privados/públicos, sete abas de detalhe. Sem envio de nomes privados ao Worker. README em texto seguro (Markdown completo pendente), cache de seção e teste no dispositivo pendentes. Permissões efetivas do token são determinadas na emissão pelo usuário.

## Investigação da execução 187

- A atualização sobre 1.0.51 e o certificado oficial passaram. As capturas Android mostram tela preta em abertura.png e launcher em falha.png. A asserção Mostrar Intelligence falhou após erro de ColorBuffer e textura do emulador 37.3.10 com swiftshader_indirect. Causa gráfica é hipótese, não confirmação de ausência de falha do app.
- Alterado apenas o modo gráfico do emulador para SwiftShader atual sem Vulkan; preservadas as verificações existentes e adicionadas evidências de saída do processo e crash no momento da falha. Nova execução necessária.
- Pushes 184 e 186: cache de assinatura não encontrado no escopo da branch e secrets de assinatura ausentes. Não substituir chave nem liberar publicação sem validação Android.
- 812-edge: execução 12 aprovada após nova tentativa com configuração da Cloudflare.

## 1.0.56 — início do player oficial

- PARCIAL: Activity isolada com IFrame Player API, navegação de links de vídeo, pausa ao sair, retomada de posição, tela cheia nativa, compartilhamento e erro de incorporação. Mantidos os controles oficiais e nenhuma reprodução oculta. Login, lista local de salvos, canal, descrição, comentários, fila, cache de cota e teste instrumentado de reprodução ainda pendentes. Não concluído sem capturas Android.
- PARCIAL: histórico recente com cartões 16:9 e seletor centralizado. Detalhe de filme e demais ajustes de layout pendentes.

- PARCIAL · Biblioteca inicial com 61 adaptações CC0 em português, atribuição por item, categorias, busca, favoritos, editor em folha inferior, duplicação, variáveis e persistência local. Catálogo remoto e importação/exportação ainda pendentes; testes e capturas Android não concluídos.

- PARCIAL · Dock global de sete posições fixas, botão Mais com navegação secundária interna, mesma lente de vidro, FAB e recolhimento preservados. Testes E2E adaptados ao novo contrato de navegação (sem remover os percursos existentes). Validação no Android pendente.

- PARCIAL · Treino: steppers, atalhos de duração, níveis segmentados, área de rolagem com proteção de dock/FAB, ajustes da barra fixa. Home: sequência acima de zero separada e carrossel com cartão inteiro. Cinema: segmentos com indicador animado, detalhe horizontal e pôster sobreposto, botão de retorno e metadados. Dev: seletores em folha e ajustes de português. Capturas e testes finais pendentes.

- PARCIAL · Recursos: status real do Worker, idade do heartbeat, contagem agregada de requisições e latência deste aparelho, quota GitHub retornada pela API direta. Nenhum IP, consulta, token ou caminho privado é registrado. Consumo global de Workers, KV, D1 e Pages ainda indisponível; a tela o identifica em vez de inventar valores. Testes unitários adicionados.

- PARCIAL · Player: barra de progresso e velocidade via API oficial, lista local no Android, progresso do histórico, descrição segura com capítulos, comentários e vídeos do canal paginados, folha de conta sem login, chave secundária opcional em caso de quota. Links de outros sites ainda usam navegador explícito (Custom Tab pendente); PiP, autoplay do próximo, compartilhamentos recebidos e teste real de reprodução/rotação ainda pendentes. Não sobrepor controles do YouTube. Não há reprodução em segundo plano.

## 1.0.57

- Implementação de PiP e reprodução opcional do próximo vídeo no player oficial. A janela flutuante só continua reproduzindo quando o player está visível e respeita o mínimo de 200 × 200 CSS px; caso contrário pausa. Nenhuma reprodução oculta ou com tela bloqueada. Nenhuma extração de mídia.
- Campo para abrir link oficial no Cinema. Teste no APK real verifica atividade do app após vídeo, trailer e link, além da reprodução do exemplo oficial e retorno à tela anterior. Testes existentes mantidos; resultado e capturas dependem do CI.
- A validação de PiP em aparelho físico e o conjunto completo de capturas de renders ainda exigem inspeção após o build.

### Estabilização da 1.0.57

- #201: indisponibilidade de dependência Kotlin do Square; #202: referências Java no WebViewClient corrigidas; #203/#204: coleta XML e encerramento do emulador; #205: trailer e vídeo internos confirmados, falha ao identificar campo; #206: Maven Central HTTP 429 antes da compilação Android.
- Retentativa limitada a falhas de transporte Maven; armazenamento somente das dependências Gradle baixadas, antes do teste Android. Testes e pin permanecem intactos. O teste Android usa o campo EditText associado ao botão da própria linha e confirma a URL exata. O E2E web também verifica URL inválida, player correto e retorno em três tamanhos. Validação completa pendente do CI.

### Validação do player após #208

O #208 confirmou o bloqueio externo de login/antibot. A identificação de origem por loadDataWithBaseURL já atende à documentação oficial; mantida a configuração padrão de Media Integrity e sem extrair streams. O catálogo usa status.embeddable já retornado pelo Worker, sem nova rota ou chamada. Os testes determinísticos executam os callbacks do HTML real e verificam play, pause e estado de erro. No emulador, a classificação externa só é aceita quando a exigência de login coincide com código 101/150 e o fallback oficial está visível; erros desconhecidos, de identificação, ausência do player e falhas de navegação continuam bloqueantes. O resultado da reprodução efetiva é registrado separadamente no artefato. Validação física pendente se o provedor recusar.

### Suspensão temporária do YouTube — decisão do proprietário

O build #209 falhou. A integração incorporada foi desativada no aplicativo por uma flag local que prevalece sobre flags remotas e cache offline. Activity nativa desabilitada no manifesto; player web não montado; trailers, aba, lista de vídeos e consultas de histórico suspensos. Os dados locais e código do player foram preservados. Links comuns continuam seguindo o navegador padrão, sem player interno. Worker compartilhado e assinatura inalterados. Os testes de navegação das funções removidas foram substituídos por verificações de ausência, preservando os testes unitários do código dormente e o teste Android de abertura, Cinema, detalhes e lista. Não se declara reprodução validada.
