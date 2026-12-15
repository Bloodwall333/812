# Misanthropy 1.0.57

- YouTube: janela flutuante do Android quando o player oficial permanece visível e respeita as dimensões mínimas do YouTube. Ao bloquear ou ocultar o vídeo, a reprodução pausa.
- Reprodução opcional do próximo vídeo do canal, com opção para desativar.
- Abertura interna de links de vídeo colados no Cinema, preservando o retorno à aba.
- Testes Android ampliados: clique em vídeo, trailer e link, confirmação da atividade em primeiro plano e reprodução real do player oficial. Capturas incluídas no artefato de testes.

- Acabamento do player: vídeo arredondado, controles compactos integrados à superfície de reprodução, seleção de velocidade sob demanda e interface do Cinema. Preservados os controles e a identificação exigidos pelo player oficial.
- Cinema: contraste do seletor, superfícies sem recortes quadrados, proporções de capas e espaçamento da dock.
- Dev: biblioteca compacta com ações por ícones, cartões de repositórios refinados, seletores e espaçamento consistentes.
- Corrigida a referência de métodos Java que impedia a compilação do player.

- Player: checagem de incorporação no catálogo, preservação do estado de erro, comandos testados e diagnóstico separado da disponibilidade do YouTube. O teste Android confirma a abertura e retorno. Se o YouTube exigir login no emulador, o resultado da reprodução é registrado como bloqueado, não como aprovado; a reprodução em aparelho físico fica pendente nesse caso.
