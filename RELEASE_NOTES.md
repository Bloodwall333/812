# Misanthropy 1.0.32

## Requisições estilo HttpCanary
- **Colar cURL:** cole um comando curl copiado do navegador ou do HttpCanary e a requisição já vem preenchida (método, URL, cabeçalhos e corpo). Também dá para copiar a requisição atual como cURL.
- **Corpo pronto:** toque em JSON, Formulário, Texto ou XML para inserir um exemplo e o cabeçalho Content-Type certo. Se você esquecer o Content-Type, o app põe sozinho.
- **Resposta completa:** abas Corpo (JSON formatado), Bruto (status, cabeçalhos e corpo como veio), Resposta (cabeçalhos e cookies) e Enviado (exatamente o que foi mandado, com o cURL).
- **Erro 405:** o app explica e mostra os métodos que o servidor aceita, com um botão para trocar.
- **Histórico:** as últimas 30 requisições ficam salvas; toque numa para reabrir e reenviar. Também ganhou o método OPTIONS.

Observação: as requisições saem pela conexão do próprio celular. Capturar o tráfego de outros aplicativos (VPN com certificado) não está incluído.
