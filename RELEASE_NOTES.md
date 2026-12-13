# Misanthropy v1.0.21

## Liquid Glass de verdade no dock
- O dock agora refrata o que passa por baixo dele em vez de só desfocar. A borda é calculada como vidro de verdade: o desvio da luz segue a lei de Snell (índice 1.48), o brilho da borda segue Fresnel e as cores se separam de leve na lateral.
- Apertar o dock afunda o vidro, e ele volta com mola.
- Em aparelho fraco, ou no modo leve, o app volta sozinho pro vidro simples.

## Launcher
- O dock some na tela dos espaços: lá os próprios cartões são a navegação.
- Toque abre o espaço. Segure o cartão de trás e ele vem pra frente com animação em profundidade. O app lembra qual ficou na frente.

## Contas com login oficial
- Mastodon: login pela página oficial do seu servidor. Não precisa mais copiar token.
- Reddit: login oficial (OAuth), sem senha no app. Precisa criar uma vez um app tipo "installed app".
- X: novo. Login oficial com PKCE, publica seus posts e mostra seu perfil.
- Bluesky: continua com senha de app.
- Cada conta conectada vira um cartão de identidade com foto, nome, usuário, bio, seguidores e o estado real da conexão.
- Dá pra arrastar e reordenar os cartões. Enquanto se movem, eles soltam um rastro de pontos que volta pro cartão quando ele para.
- Desconectar revoga o acesso na própria rede.
- Corrigido: a tela de Contas vazava pra direita.

## Clipes e geral
- O TikTok abre o feed e tem mais fontes.
- Os selos das plataformas agora usam os ícones oficiais de cada marca.
- Corrigido: o fundo branco embaixo de posts do X e do Instagram.
- Os avisos de "lentidão no servidor" não aparecem mais quando o app acabou de voltar do segundo plano: aquela demora era o 4G reconectando. A conexão com o servidor também já fica aquecida quando o app abre.
