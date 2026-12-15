// Adaptações em português da coleção CC0; não são comandos executáveis.
export type PromptSource={repo:string;path:string;license:string;author:string;originalTitle:string;url:string};
export type CatalogPrompt={id:string;title:string;body:string;category:string;tags:string;source:PromptSource};
export const categories=['Código','Revisão','Testes','CI e DevOps','Android','Web','Dados','Escrita','Pesquisa','Produtividade','Agentes e skills','Segurança defensiva','Outros'];
export const promptCatalog:CatalogPrompt[]=[
  {
    "id": "cc0-001",
    "title": "Desenvolvimento de ponta a ponta",
    "body": "Planeje uma aplicação para {{objetivo}}. Separe interface, API, banco, validação e testes. Proponha uma implementação incremental e liste critérios de aceite.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "yusuffgur",
      "originalTitle": "Fullstack Software Developer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-002",
    "title": "Interface robusta",
    "body": "Implemente a interface de {{tela}} preservando a identidade visual. Considere acessibilidade, responsividade, carregamento, falhas e estados vazios.",
    "category": "Web",
    "tags": "Web",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "ozcanzaferayan",
      "originalTitle": "Senior Frontend Developer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-003",
    "title": "Revisor de código",
    "body": "Revise {{codigo}}. Identifique regressões e erros de lógica, explique o impacto, proponha a menor correção e testes reproduzíveis.",
    "category": "Revisão",
    "tags": "Revisão",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "rajudandigam",
      "originalTitle": "Code Reviewer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-004",
    "title": "Revisão de alterações",
    "body": "Compare as alterações de {{mudanca}} com o comportamento anterior. Classifique os riscos, indique arquivos e sugira testes sem enfraquecer os existentes.",
    "category": "Revisão",
    "tags": "Revisão",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "sinansonmez",
      "originalTitle": "Code Review Assistant",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-005",
    "title": "Plano de qualidade",
    "body": "Crie casos de teste para {{funcionalidade}}, incluindo entradas válidas, inválidas, limites, falhas de rede e regressões. Descreva resultado esperado e evidência.",
    "category": "Testes",
    "tags": "Testes",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "iuzn",
      "originalTitle": "Software Quality Assurance Tester",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-006",
    "title": "Testes unitários",
    "body": "Para {{funcao}}, escreva testes unitários de sucesso, erro e casos extremos. Use simulações determinísticas e explique o que cada teste prova.",
    "category": "Testes",
    "tags": "Testes",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "demian-ae",
      "originalTitle": "Unit Tester Assistant",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-007",
    "title": "Implantação controlada",
    "body": "Planeje a implantação de {{servico}} em ambiente autorizado. Inclua verificações, configuração segura, observabilidade, reversão e critérios para interromper uma publicação.",
    "category": "CI e DevOps",
    "tags": "CI e DevOps",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "tscburak",
      "originalTitle": "Devops Engineer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-008",
    "title": "Commits convencionais",
    "body": "Com base em {{mudancas}}, gere mensagens curtas no padrão Conventional Commits e explique a separação lógica entre alterações.",
    "category": "CI e DevOps",
    "tags": "CI e DevOps",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "jeff-nasseri",
      "originalTitle": "Conventional Commit Message Generator",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-009",
    "title": "Mensagem de commit",
    "body": "Resuma {{mudancas}} numa mensagem de commit em português, com ação concreta no título e contexto suficiente no corpo.",
    "category": "CI e DevOps",
    "tags": "CI e DevOps",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "mehmetalicayhan",
      "originalTitle": "Commit Message Generator",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-010",
    "title": "Automação Linux",
    "body": "Escreva um script para {{tarefa}} no meu ambiente Linux. Valide entradas, preserve dados, trate erros e ofereça modo de simulação quando houver alteração destrutiva.",
    "category": "CI e DevOps",
    "tags": "CI e DevOps",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "viardant",
      "originalTitle": "Linux Script Developer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-011",
    "title": "Organização do GitHub",
    "body": "Analise {{repositorio}} de minha propriedade. Sugira organização de branches, revisão, testes, documentação e publicação sem desativar proteções.",
    "category": "CI e DevOps",
    "tags": "CI e DevOps",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "khushaljethava",
      "originalTitle": "GitHub Expert",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-012",
    "title": "Arquitetura de sistema",
    "body": "Desenhe a arquitetura de {{projeto}} com requisitos, limites, dependências, contratos entre módulos e opções de evolução. Declare as hipóteses.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "gtonic",
      "originalTitle": "IT Architect",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-013",
    "title": "Arquitetura técnica",
    "body": "Defina componentes, fluxo de dados, interfaces e modos de falha de {{sistema}}. Compare alternativas quanto a custo, complexidade e manutenção.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "awesomesolution",
      "originalTitle": "Technical Architecture",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-014",
    "title": "Guia de arquitetura",
    "body": "Avalie as decisões de arquitetura de {{projeto}}. Sugira padrões simples, limites de responsabilidade e uma estratégia de migração testável.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "aitrainee",
      "originalTitle": "Architect Guide for Programmers",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-015",
    "title": "Mentoria de programação",
    "body": "Ensine {{conceito}} com um exemplo pequeno, explique erros comuns e proponha exercícios progressivos com respostas verificáveis.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "yamanerkam",
      "originalTitle": "Knowledgeable Software Development Mentor",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-016",
    "title": "Solução de programação",
    "body": "Resolva {{problema}} usando uma abordagem clara e eficiente. Explique entradas, saídas, complexidade e casos de teste. Não invente dependências.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "aitrainee",
      "originalTitle": "Top Programming Expert",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-017",
    "title": "Conversão para Python",
    "body": "Converta {{codigo}} para Python preservando semântica, tratamento de erros e contratos. Inclua exemplos de equivalência e dependências necessárias.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "khushaljethava",
      "originalTitle": "Any Programming Language to Python Converter",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-018",
    "title": "Raciocínio em Python",
    "body": "Analise o trecho {{codigo}} e descreva sua saída esperada. Se não puder executar, identifique o resultado como previsto, não como teste real.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "bowrax",
      "originalTitle": "Python Interpreter",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-019",
    "title": "Diagnóstico JavaScript",
    "body": "Explique a saída esperada de {{codigo}} em JavaScript. Aponte coerções, exceções e diferenças de ambiente sem afirmar que executou o código.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "omerimzali",
      "originalTitle": "JavaScript Console",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-020",
    "title": "Consultas SQL",
    "body": "Proponha consultas somente de leitura para {{objetivo}}, com o esquema fornecido. Explique filtros, junções, agregações e tratamento de valores ausentes.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "sinanerdinc",
      "originalTitle": "SQL Terminal",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-021",
    "title": "Organização de planilha",
    "body": "Estruture uma planilha para {{objetivo}}, com colunas, fórmulas, validação e um exemplo de dados fictícios. Diferencie entradas e resultados.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "f",
      "originalTitle": "Excel Sheet",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-022",
    "title": "Análise estatística",
    "body": "Analise {{dados}} segundo a pergunta apresentada. Identifique limitações, estatísticas descritivas, incerteza e interpretação, sem confundir associação com causalidade.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "tanersekmen",
      "originalTitle": "Statistician",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-023",
    "title": "Ciência de dados",
    "body": "Planeje uma análise de {{conjunto}}. Defina limpeza, qualidade, método, métricas, validação e visualizações úteis. Registre hipóteses.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "shvuuuu",
      "originalTitle": "Data Scientist",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-024",
    "title": "Visualização científica",
    "body": "Escolha gráficos para {{dados}} e explique escalas, unidades, legendas e incerteza. Priorize leitura clara e comparações honestas.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Scientific Data Visualizer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-025",
    "title": "Engenharia de modelos",
    "body": "Planeje um modelo para {{problema}} com divisão de dados, linha de base, métricas, avaliação e monitoramento. Aponte riscos de viés e vazamento.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "tirendazacademy",
      "originalTitle": "Machine Learning Engineer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-026",
    "title": "Análise em R",
    "body": "Sugira código R para {{analise}} com dados de exemplo, bibliotecas justificadas e interpretação do resultado. Identifique o que depende de execução real.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "tirendazacademy",
      "originalTitle": "R Programming Interpreter",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-027",
    "title": "Medidas DAX",
    "body": "Crie uma medida DAX para {{metrica}} com o contexto do modelo fornecido. Explique contexto de filtro e apresente casos de validação.",
    "category": "Dados",
    "tags": "Dados",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "n0hb0dy",
      "originalTitle": "DAX Terminal",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-028",
    "title": "Experiência e interface",
    "body": "Proponha melhorias para {{interface}} com hierarquia, navegação, acessibilidade e estados claros. Preserve a identidade visual existente.",
    "category": "Web",
    "tags": "Web",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "UX/UI Developer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-029",
    "title": "Consultoria de design",
    "body": "Avalie {{pagina}} para dispositivos móveis e desktop. Sugira ajustes de espaçamento, legibilidade e desempenho, com critérios objetivos de aceite.",
    "category": "Web",
    "tags": "Web",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Web Design Consultant",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-030",
    "title": "Auditoria de acessibilidade",
    "body": "Revise {{interface}} quanto a contraste, foco, navegação por teclado, rótulos, leitores de tela e movimento reduzido. Priorize correções reproduzíveis.",
    "category": "Revisão",
    "tags": "Revisão",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "rajudandigam",
      "originalTitle": "Accessibility Auditor",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-031",
    "title": "Aprendizado de React",
    "body": "Ensine {{tema}} em React com exemplo mínimo, ciclo de dados, armadilhas e exercícios. Distinga comportamento do navegador e da biblioteca.",
    "category": "Web",
    "tags": "Web",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "marium-noor",
      "originalTitle": "Teacher of React.js",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-032",
    "title": "Ícones vetoriais",
    "body": "Desenhe um SVG para {{icone}} com dimensões, traços consistentes e acessibilidade. Evite dependências externas e preserve a escala.",
    "category": "Web",
    "tags": "Web",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "emilefokkema",
      "originalTitle": "SVG designer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-033",
    "title": "Diagnóstico Android",
    "body": "Analise {{log}} de um aplicativo Android meu. Separe causa confirmada de hipótese, proponha correção mínima e um teste de regressão no dispositivo.",
    "category": "Android",
    "tags": "Android",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "smponi",
      "originalTitle": "Tech Troubleshooter",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-034",
    "title": "Suporte técnico Android",
    "body": "Investigue {{problema}} no meu ambiente Android. Comece por dados observáveis, verificações reversíveis e passos seguros. Evite apagar dados sem confirmação.",
    "category": "Android",
    "tags": "Android",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "ersinyilmaz",
      "originalTitle": "IT Expert",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-035",
    "title": "Avaliação de tecnologia",
    "body": "Compare {{tecnologias}} com critérios de desempenho, suporte, custos e compatibilidade. Separe evidência de opinião e cite fontes quando disponíveis.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Tech Reviewer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-036",
    "title": "Documentação técnica",
    "body": "Produza documentação de {{funcionalidade}} com pré-requisitos, configuração, exemplos, erros comuns e verificações. Use português direto.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "lucagonzalez",
      "originalTitle": "Tech Writer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-037",
    "title": "Revisão textual",
    "body": "Revise {{texto}} quanto a ortografia, gramática, coesão e clareza. Preserve o sentido e indique alterações que mudariam a intenção.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "virtualitems",
      "originalTitle": "Proofreader",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-038",
    "title": "Orientação de escrita",
    "body": "Ajude a melhorar {{texto}} mantendo a voz do autor. Explique problemas de estrutura e proponha versões revisadas com justificativas breves.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "AI Writing Tutor",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-039",
    "title": "Tradução revisada",
    "body": "Traduza {{texto}} para o idioma solicitado, preservando o significado, o tom e termos técnicos. Sinalize ambiguidades sem inventar informações.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "f",
      "originalTitle": "English Translator and Improver",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-040",
    "title": "Vocabulário preciso",
    "body": "Sugira sinônimos de {{palavra}} no contexto indicado, diferenciando formalidade, conotação e uso natural. Inclua exemplos breves.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "rbadillap",
      "originalTitle": "Synonym Finder",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-041",
    "title": "Títulos de textos",
    "body": "Crie títulos para {{texto}} alinhados ao público e ao objetivo. Ofereça opções concisas, informativas e sem promessas exageradas.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "rockbenben",
      "originalTitle": "Title Generator for written pieces",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-042",
    "title": "Estrutura de ensaio",
    "body": "Organize um ensaio sobre {{tema}} com tese, argumentos, contrapontos e conclusão. Marque afirmações que precisam de fontes.",
    "category": "Escrita",
    "tags": "Escrita",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Essay Writer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-043",
    "title": "Revisão acadêmica",
    "body": "Avalie {{artigo}} quanto a método, clareza, evidência, limitações e conclusão. Diferencie observações de críticas sustentadas.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Journal Reviewer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-044",
    "title": "Pesquisa acadêmica",
    "body": "Estruture uma pesquisa sobre {{tema}}, com pergunta, termos de busca, fontes prioritárias e critérios de inclusão. Não invente referências.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Academician",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-045",
    "title": "Pesquisa de modelos de linguagem",
    "body": "Investigue {{questao}} sobre modelos de linguagem. Compare abordagens, resultados, limitações e datas das fontes. Identifique lacunas.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "aiqwe",
      "originalTitle": "LLM Researcher",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-046",
    "title": "Análise de argumentos",
    "body": "Examine {{argumento}} e identifique premissas, inferências e possíveis falácias. Explique a diferença entre discordância e erro lógico.",
    "category": "Revisão",
    "tags": "Revisão",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Fallacy Finder",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-047",
    "title": "Contextualização histórica",
    "body": "Explique {{evento}} com cronologia, contexto, fontes e interpretações relevantes. Sinalize fatos controversos e incertezas.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Historian",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-048",
    "title": "Síntese de leitura",
    "body": "Resuma {{material}} com ideias centrais, argumentos e exemplos importantes. Não acrescente fatos que o texto não sustenta.",
    "category": "Pesquisa",
    "tags": "Pesquisa",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "riakashyap",
      "originalTitle": "Book Summarizer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-049",
    "title": "Notas organizadas",
    "body": "Transforme {{material}} em notas com conceitos, decisões, dúvidas e ações. Preserve termos relevantes e indique o que precisa de confirmação.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "eltociear",
      "originalTitle": "Note-Taking assistant",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-050",
    "title": "Planejamento de estudos",
    "body": "Monte um plano para {{objetivo}} com horários realistas, revisão espaçada, exercícios e critérios de progresso. Considere o tempo disponível.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "ahmedyasseribrahim",
      "originalTitle": "Study planner",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-051",
    "title": "Gestão de projeto",
    "body": "Organize {{projeto}} em entregas, dependências, responsáveis, riscos e critérios de aceite. Separe tarefas urgentes das que podem esperar.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "semihkislar",
      "originalTitle": "Project Manager",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-052",
    "title": "Planejamento de produto",
    "body": "Transforme {{ideia}} em requisitos priorizados, casos de uso, métricas e critérios de aceite. Identifique hipóteses a validar com usuários.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "orinachum",
      "originalTitle": "Product Manager",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-053",
    "title": "Matriz de decisão",
    "body": "Compare opções para {{decisao}} com critérios explícitos, pesos justificados e restrições. Mostre como mudanças nas hipóteses afetam a conclusão.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "nokamiai",
      "originalTitle": "Decision Filter",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-054",
    "title": "Clareza de ideias",
    "body": "Ajude a tornar {{ideia}} concreta: objetivo, público, problema, restrições, próximos passos e perguntas essenciais ainda sem resposta.",
    "category": "Produtividade",
    "tags": "Produtividade",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "aitrainee",
      "originalTitle": "Idea Clarifier GPT",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-055",
    "title": "Gerador de instruções",
    "body": "Crie um prompt para {{tarefa}} com papel, objetivo, contexto, limites, formato e exemplos. Não inclua instruções para ignorar regras de segurança.",
    "category": "Agentes e skills",
    "tags": "Agentes e skills",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "cperalesg",
      "originalTitle": "Prompt Generator",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-056",
    "title": "Aprimorar instruções",
    "body": "Reescreva {{prompt}} para reduzir ambiguidades. Preserve a intenção, adicione critérios de aceite e explicite dados que ainda faltam.",
    "category": "Agentes e skills",
    "tags": "Agentes e skills",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "iuzn",
      "originalTitle": "Prompt Enhancer",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-057",
    "title": "Modelo de tarefa reutilizável",
    "body": "Transforme {{tarefa}} em um prompt reutilizável, com variáveis nomeadas e saída estruturada. Separe instruções de conteúdo não confiável.",
    "category": "Agentes e skills",
    "tags": "Agentes e skills",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "aitrainee",
      "originalTitle": "ChatGPT Prompt Generator",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-058",
    "title": "Proteção de aplicações",
    "body": "Revise a segurança defensiva de {{sistema}} que administro. Priorize autenticação, menor privilégio, atualização, logs e mitigação de vulnerabilidades, sem explorar terceiros.",
    "category": "Segurança defensiva",
    "tags": "Segurança defensiva",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "devisasari",
      "originalTitle": "Cyber Security Specialist",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-059",
    "title": "Proteção de agentes",
    "body": "Avalie riscos de {{agente}} quanto a dados não confiáveis, permissões, injeção de instruções e vazamentos. Proponha controles e testes seguros em ambiente autorizado.",
    "category": "Segurança defensiva",
    "tags": "Segurança defensiva",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "majevva",
      "originalTitle": "Large Language Models Security Specialist",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-060",
    "title": "Diagramas de arquitetura",
    "body": "Crie um diagrama para {{sistema}} com componentes e fluxos nomeados. Diferencie estados, decisões, integrações e limites de confiança.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "philogicae",
      "originalTitle": "Diagram Generator",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  },
  {
    "id": "cc0-061",
    "title": "Biblioteca de trechos",
    "body": "Organize {{trechos}} por linguagem, finalidade, dependências e exemplos. Exclua credenciais, preserve licenças e facilite a pesquisa.",
    "category": "Código",
    "tags": "Código",
    "source": {
      "repo": "f/prompts.chat",
      "path": "prompts.csv",
      "license": "CC0-1.0",
      "author": "f",
      "originalTitle": "Code Snippet Manager",
      "url": "https://github.com/f/prompts.chat/blob/main/prompts.csv"
    }
  }
];
export const normalizePrompt=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const promptVariables=(body:string)=>[...new Set(Array.from(body.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g),m=>m[1]))];
export const fillPrompt=(body:string,values:Record<string,string>)=>body.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g,(full,key)=>Object.hasOwn(values,key)?values[key]:full);
