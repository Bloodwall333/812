# Fase 1: critérios de fechamento

Publicação bloqueada. Versão de desenvolvimento não incrementada. React + Capacitor preservados.

Migração Lucide -> Phosphor: primeiro componentes compartilhados e controles de navegação; depois telas de conteúdo por grupos (Casa, Social, Void, Intelligence); por último ícones de mídia e player. Cada substituição deve manter aria-label, tamanho e semântica, evitando substituir ícones de marca. Teste visual e E2E por grupo. Não remover dependência Lucide até o inventário de imports ficar vazio.

Medições pendentes: dispositivo físico, Perfetto e GPU overdraw. Comparar 60 s de alternância de abas, scroll longo e repouso com dock e laboratório. Registrar p50/p95 de frame, jank, GPU e bateria; sem medições não declarar ganho de FPS.

A fase seguinte não foi iniciada. A aprovação da auditoria exige CI verde e validação física.
