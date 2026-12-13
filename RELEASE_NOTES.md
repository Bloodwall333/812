# Misanthropy 1.0.28

## Console
Corrigido o "BusyBox não respondeu": se o BusyBox não iniciar no aparelho, o console usa os comandos nativos do Android (toybox), então `ls`, `cat`, `ps` e companhia funcionam.

## Música removida
A aba Música, o mini player e o resto saíram do app. O Void ficou com Ferramentas, Console, OSINT, Arquivos e Estúdio.

## OSINT
Seis fontes novas: Anubis, RapidDNS, hosts arquivados no Wayback e ThreatMiner (subdomínios), mais ipapi.is e FreeIPAPI (reputação e geolocalização de IP).

## Grafo
Muito mais rápido: a física agora usa uma grade espacial, então cresce linear em vez de quadrática. Os nomes aparecem só nos nós principais e em todos quando você dá zoom, sem a sopa de texto. Os nós se organizam melhor, o grafo se enquadra sozinho quando termina de calcular, e tocar num tipo da legenda esconde ou mostra esse tipo.
