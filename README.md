# Engenharia de IA — UNIPDS

Meus códigos de estudo da pós/curso de **Engenharia de IA (UNIPDS)**. Cada pasta é uma aplicação independente, com suas próprias dependências, e tem um commit próprio no histórico.

## Sumário

- [Visão geral](#visão-geral)
- [Pré-requisitos](#pré-requisitos)
- [Aplicações](#aplicações)
  - [IA no navegador (Web AI)](#ia-no-navegador-web-ai)
  - [Machine Learning no navegador](#machine-learning-no-navegador)
  - [Embeddings e RAG com Neo4j](#embeddings-e-rag-com-neo4j)
  - [Provedores de LLM (OpenRouter e Ollama)](#provedores-de-llm-openrouter-e-ollama)
  - [Agentes e MCP](#agentes-e-mcp)
- [Variáveis de ambiente e segredos](#variáveis-de-ambiente-e-segredos)
- [Estrutura do repositório](#estrutura-do-repositório)

## Visão geral

| Pasta | Tema | Stack principal |
|---|---|---|
| `nteligencia-Artificial-na-Web-...-Web-AI-01` | Primeira demo com a Prompt API do Chrome (Gemini Nano) | HTML, JavaScript |
| `nteligencia-Artificial-na-Web-...-Web-AI-02` | Mesma demo com sessão, cancelamento e código separado | HTML, CSS, JavaScript |
| `Inteligencia-Artificial-na-Web-Demo-02-Web-AI-Multi-Modal` | Prompt API + Translator, arquitetura MVC | JavaScript |
| `Web-Machine-Learning-Como-Vencer-Qualquer-Jogo` | Bot com YOLOv5n que joga DuckHunt no navegador | TensorFlow.js, Web Worker |
| `Deep-Learning-recomendacao-de-produtos` | Recomendação de produtos em um e-commerce | TensorFlow.js, tfjs-vis |
| `embeddings-neo4j` | PDF → chunks → embeddings → Neo4j | TypeScript, LangChain, Docker |
| `embeddings-neo4j-rag` | RAG: busca no Neo4j + resposta do LLM | TypeScript, LangChain, Docker |
| `openrouter` | Chamada à API do OpenRouter | curl |
| `ollama` | Modelos locais via Ollama | curl |
| `context7` | Demo Next.js + Better Auth gerada com o MCP Context7 | Next.js, SQLite |
| `playwright-navegacao` | Agente navega e preenche formulário | Playwright MCP |
| `playwright-testes` | Testes E2E gerados com apoio de IA | Playwright, TypeScript |
| `grafana-mcp` | Observabilidade (OpenTelemetry, Grafana) consultada por agente | Docker, OTel, Grafana MCP |

## Pré-requisitos

Nem tudo é necessário para todos os projetos. Cada seção abaixo indica o que a aplicação exige.

- **Node.js 22.6 ou superior**. Os projetos em TypeScript rodam com `--experimental-strip-types`, sem etapa de build.
- **Google Chrome** recente (ou Canary) para as demos de Web AI, com as flags de IA nativa ativadas.
- **Docker** e Docker Compose para o Neo4j e a stack de observabilidade.
- **Ollama** instalado, para o exemplo de modelos locais.
- Uma chave de API do **OpenRouter**, para os projetos de embeddings e RAG.

Para rodar qualquer projeto, entre na pasta dele e instale as dependências:

```bash
cd <nome-da-pasta>
npm install
```

## Aplicações

### IA no navegador (Web AI)

Demos que usam a IA nativa do Chrome (modelo Gemini Nano rodando localmente), sem backend e sem chave de API.

**Configuração do Chrome** (uma vez):

1. Abra `chrome://flags/#prompt-api-for-gemini-nano` e ative **Prompt API for Gemini Nano**.
2. Reinicie o Chrome.
3. Na demo multimodal, o Translator (en → pt) também precisa estar disponível. A página mostra um aviso se algo faltar.

#### Web AI 01 — `nteligencia-Artificial-na-Web-...-Web-AI-01`

Um único `index.html`. Usa `LanguageModel.params()` para ler os limites do modelo, configura `temperature` e `topK`, e mostra a resposta formatada em Markdown.

Abra o `index.html` por um servidor local, por exemplo `npx http-server .` dentro da pasta.

#### Web AI 02 — `nteligencia-Artificial-na-Web-...-Web-AI-02`

Evolução da demo 01: HTML, CSS e JS separados, estado centralizado em um objeto (sessão do modelo e `AbortController`) e **cancelamento** de uma geração em andamento. O código tem comentários didáticos.

```bash
npm install
npm start     # http-server na pasta
```

#### Web AI Multi-Modal — `Inteligencia-Artificial-na-Web-Demo-02-Web-AI-Multi-Modal`

Aplicação organizada em MVC:

- `services/aiService.js`: verifica os requisitos (Chrome, flag, Translator) e conversa com o modelo.
- `services/translationService.js`: traduz as respostas no próprio navegador.
- `controllers/formController.js` e `views/view.js`: ligam a interface aos serviços.

```bash
npm install
npm start
```

### Machine Learning no navegador

#### Bot de DuckHunt — `Web-Machine-Learning-Como-Vencer-Qualquer-Jogo`

Contém o jogo **DuckHunt-JS** (parte 01) com um módulo `machine-learning/` que o joga sozinho:

- `worker.js` carrega o modelo **YOLOv5n** convertido para TensorFlow.js dentro de um Web Worker, para não travar a interface, e detecta os patos.
- `main.js` recebe a predição, move a mira e dispara o clique.
- `layout.js` desenha um HUD de depuração.

```bash
cd Web-Machine-Learning-Como-Vencer-Qualquer-Jogo/DuckHunt-JS-parte01
npm install
npm start     # http://localhost:8080
```

> O jogo base é o [DuckHunt-JS](https://github.com/MattSurabian/DuckHunt-JS), de Matt Surabian, licença MIT (arquivo `LICENSE` na pasta).

#### Recomendação de produtos — `Deep-Learning-recomendacao-de-produtos`

E-commerce simples com perfis de usuários e produtos (JSONs em `data/`). As compras de cada usuário alimentam um modelo de recomendação treinado com **TensorFlow.js**, e o treino pode ser acompanhado com **tfjs-vis**. Estrutura MVC: `view/`, `controller/`, `service/`.

```bash
npm install
npm start     # http://localhost:3000 (browser-sync)
```

### Embeddings e RAG com Neo4j

Dois projetos em sequência. O segundo estende o primeiro.

1. **`embeddings-neo4j`**: lê o PDF `tensores.pdf`, divide em chunks (`documentProcessor.ts`), gera embeddings com LangChain e grava no Neo4j como índice vetorial.
2. **`embeddings-neo4j-rag`**: faz a etapa de RAG. Busca os trechos mais similares no Neo4j, monta o contexto com o template em `prompts/` e pede a resposta ao LLM. Exemplos de saída ficam em `respostas/`.

**Como rodar** (em qualquer um dos dois):

```bash
cd embeddings-neo4j-rag        # ou embeddings-neo4j
npm ci
# crie o arquivo .env com as variáveis listadas abaixo
npm run infra:up               # sobe o Neo4j com Docker
npm start                      # executa o pipeline
npm run infra:down             # derruba o Neo4j e apaga os volumes
```

O `.env` precisa de: `OPENROUTER_API_KEY`, `OPENROUTER_SITE_URL`, `OPENROUTER_SITE_NAME`, `EMBEDDING_MODEL`, `NLP_MODEL` `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` e `NEO4J_DATABASE`. A senha padrão do `docker-compose.yml` é `neo4j/password`, **só para estudo**: troque fora desse contexto.

### Provedores de LLM (OpenRouter e Ollama)

Scripts `request.sh` com exemplos de `curl` para a API de chat compatível com OpenAI.

- **`openrouter/request.sh`**: lê a chave de `OPENROUTER_API_KEY`.

  ```bash
  export OPENROUTER_API_KEY=sua_chave
  bash openrouter/request.sh
  ```

- **`ollama/request.sh`**: baixa modelos com `ollama pull` e chama `http://localhost:11434/v1/chat/completions`. Exige o Ollama rodando e o `jq` instalado.

  ```bash
  bash ollama/request.sh
  ```

### Agentes e MCP

Projetos sobre agentes que usam servidores **MCP** (Model Context Protocol).

#### `context7`

O `prompt.md` mostra um prompt estruturado para o agente gerar um demo, consultando documentação atualizada pelo MCP **Context7**. O resultado está em `nextjs-better-auth-demo/`: Next.js (App Router), login com GitHub via **Better Auth**, SQLite e Tailwind.

```bash
cd context7/nextjs-better-auth-demo
npm install
cp .env.example .env.local     # preencha GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET e NEXT_PUBLIC_BASE_URL
npm run dev
```

#### `playwright-navegacao`

O `prompt.md` instrui o agente a ler um Google Forms, coletar dados de um perfil no Sessionize e preencher o formulário sem enviar, usando o **Playwright MCP** na extensão do navegador. A pasta `.playwright-mcp/` guarda logs e snapshots de uma execução real.

Para reproduzir: copie `.mcp.example.json` para `.mcp.json` e coloque o seu token da extensão.

#### `playwright-testes`

Testes end-to-end com `@playwright/test` (specs em `tests/`), workflow de CI no GitHub Actions e prompts em `prompts/` usados para gerar os testes com apoio de IA.

```bash
cd playwright-testes
npm install
npx playwright install         # baixa os navegadores
npm test                       # roda os testes
npm run test:headed            # com o navegador visível
npm run test:report            # abre o relatório HTML
```

#### `grafana-mcp`

Infraestrutura de observabilidade (OpenTelemetry Collector, Tempo, Loki, Prometheus e Grafana) e o app de demonstração `alumnus`, para que um agente diagnostique telemetria via **Grafana MCP**. A documentação completa da arquitetura está em `grafana-mcp/alumnus/README.md`.

```bash
cd grafana-mcp/alumnus
npm install
npm run docker:infra:up        # sobe a stack de observabilidade
npm start                      # inicia o app alumnus
npm run docker:infra:down      # derruba a stack
```

Para o MCP: copie `.mcp.example.json` para `.mcp.json` na pasta `grafana-mcp` e preencha o token do Playwright, a chave da Context7 e a URL do seu Grafana.

## Variáveis de ambiente e segredos

Este repositório **não** contém credenciais. O `.gitignore` bloqueia:

- arquivos `.env` e `.env.*` (exceto `.env.example`);
- `grafana-mcp/.mcp.json` e `playwright-navegacao/.mcp.json`, que guardam tokens. Use os `.mcp.example.json` como modelo;
- `node_modules/`, `.next/`, builds e os dados/logs do Neo4j gerados pelo Docker.

Se for criar um `.env` novo, nunca faça commit dele. Se uma chave vazar, revogue-a no painel do provedor e gere outra.

## Estrutura do repositório

```text
.
├── nteligencia-Artificial-na-Web-...-Web-AI-01/    # demo 01 (Prompt API)
├── nteligencia-Artificial-na-Web-...-Web-AI-02/    # demo 02 (sessão e cancelamento)
├── Inteligencia-Artificial-na-Web-Demo-02-Web-AI-Multi-Modal/
├── Web-Machine-Learning-Como-Vencer-Qualquer-Jogo/ # DuckHunt + YOLOv5n
├── Deep-Learning-recomendacao-de-produtos/         # recomendação com TF.js
├── embeddings-neo4j/                               # ingestão de PDF no Neo4j
├── embeddings-neo4j-rag/                           # RAG sobre o Neo4j
├── openrouter/                                     # curl para OpenRouter
├── ollama/                                         # curl para Ollama
├── context7/                                       # Next.js + Better Auth
├── playwright-navegacao/                           # agente + Playwright MCP
├── playwright-testes/                              # testes E2E
├── grafana-mcp/                                    # observabilidade + Grafana MCP
└── README.md
```
