# Fase 1: critérios de fechamento

Publicação bloqueada. Versão de desenvolvimento não incrementada. React + Capacitor preservados.

Migração Lucide -> Phosphor: primeiro componentes compartilhados e controles de navegação; depois telas de conteúdo por grupos (Casa, Social, Void, Intelligence); por último ícones de mídia e player. Cada substituição deve manter aria-label, tamanho e semântica, evitando substituir ícones de marca. Teste visual e E2E por grupo. Não remover dependência Lucide até o inventário de imports ficar vazio.

Medições pendentes: dispositivo físico, Perfetto e GPU overdraw. Comparar 60 s de alternância de abas, scroll longo e repouso com dock e laboratório. Registrar p50/p95 de frame, jank, GPU e bateria; sem medições não declarar ganho de FPS.

A fase seguinte não foi iniciada. A aprovação da auditoria exige CI verde e validação física.

## Re-auditoria

- Textos do usuário protegidos: saudação (nome), nomes de protocolos, dose/frequência/área e contadores em Home; observações e modalidades personalizadas em Training; sugestões de menção no Chat; bio e corpo de publicações no Perfil. Dashboard/Launcher já protegiam prévias de mensagens; Ux já protegia mensagens e bio. Clipes possui títulos estáticos e campo input, sem texto do usuário renderizado como nó de texto.
- Primeira migração Phosphor: TabBar, Launcher, Avatar, UpdateCard, ActivityBot, ErrorCenter e controles compartilhados de ui.tsx. ToolIcon e tabIcons já utilizavam Phosphor. Restante das telas fica para o grupo seguinte.
- Capturas de tela do Chromium produzidas pelo E2E para inspeção visual; não substituem comparação física.
- Nenhum cancelamento automático por push: concorrência por run. Freeze da release mantido.
