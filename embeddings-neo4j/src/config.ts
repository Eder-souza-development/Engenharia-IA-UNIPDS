// Importa apenas os TIPOS (import type) da biblioteca de transformers do HuggingFace.
// Como é "import type", nada disso vai para o runtime (o Node apenas remove essa linha).
// - DataType: precisão numérica do modelo (fp32, fp16, q8...)
// - PretrainedModelOptions: opções aceitas ao carregar um modelo pré-treinado
import type { DataType, PretrainedModelOptions } from "@huggingface/transformers";

// Contrato (formato) da configuração do "text splitter", o componente que quebra
// o texto do PDF em pedaços menores (chunks). É reutilizado em documentProcessor.ts.
export interface TextSplitterConfig {
    // Tamanho máximo, em caracteres, de cada chunk
    chunkSize: number;
    // Quantos caracteres do final de um chunk se repetem no início do próximo.
    // Serve para não perder contexto quando uma ideia é cortada no meio.
    chunkOverlap: number;
}

// Objeto único de configuração de toda a aplicação.
// Object.freeze impede que qualquer parte do código altere esses valores em tempo de execução.
// Os valores sensíveis vêm de variáveis de ambiente (arquivo .env, carregado pelo
// `node --env-file .env` definido nos scripts do package.json).
export const CONFIG = Object.freeze({
    // ---------- Conexão com o banco de grafos Neo4j (usado como banco vetorial) ----------
    neo4j: {
        // Endereço Bolt do Neo4j (ex.: bolt://localhost:7687). O "!" diz ao TypeScript que existe.
        url: process.env.NEO4J_URI!,
        // Usuário e senha de acesso (devem bater com NEO4J_AUTH do docker-compose.yml)
        username: process.env.NEO4J_USER!,
        password: process.env.NEO4J_PASSWORD!,
        // Nome do banco dentro do Neo4j. Sem isto o driver assume "neo4j", que NÃO existe
        // no Neo4j Aura (lá o banco tem o id da instância). Se vazio, cai no padrão "neo4j".
        database: process.env.NEO4J_DATABASE || "neo4j",
        // Nome do índice vetorial que será criado/usado no Neo4j para a busca por similaridade
        indexName: "tensors_index",
        // Tipo de busca: "vector" = apenas similaridade vetorial (a outra opção seria "hybrid")
        // "as const" fixa o tipo literal "vector" em vez de string genérica
        searchType: "vector" as const,
        // Propriedade(s) do nó que contém o texto original do chunk
        textNodeProperties: ["text"],
        // Label (tipo) dos nós criados no grafo para cada chunk de texto
        nodeLabel: "Chunk",
    },
    // ---------- Configuração do OpenRouter (gateway para LLMs) ----------
    // Obs.: neste exemplo o LLM ainda não é chamado; só a busca por similaridade é feita.
    openRouter: {
        // Nome do modelo de linguagem a usar (vem do .env)
        nlpModel: process.env.NLP_MODEL,
        // URL base da API compatível com a da OpenAI
        url: "https://openrouter.ai/api/v1",
        // Chave de API do OpenRouter
        apiKey: process.env.OPENROUTER_API_KEY,
        // Temperatura baixa = respostas mais determinísticas e menos "criativas"
        temperature: 0.3,
        // Número de tentativas extras em caso de falha de rede/API
        maxRetries: 2,
        // Cabeçalhos opcionais que o OpenRouter usa para identificar/rankear seu app
        defaultHeaders: {
            "HTTP-Referer": process.env.OPENROUTER_SITE_URL,
            "X-Title": process.env.OPENROUTER_SITE_NAME,
        }
    },
    // ---------- Origem dos dados ----------
    pdf: {
        // Caminho do PDF que será lido, fatiado e indexado
        path: "./tensores.pdf",
    },
    // ---------- Fatiamento do texto ----------
    textSplitter: {
        // Chunks de até 1000 caracteres...
        chunkSize: 1000,
        // ...com 200 caracteres de sobreposição entre chunks vizinhos
        chunkOverlap: 200,
    },
    // ---------- Modelo de embeddings (roda localmente via Transformers.js) ----------
    embedding: {
        // Nome do modelo no HuggingFace (vem do .env). Transforma texto em vetor numérico.
        modelName: process.env.EMBEDDING_MODEL!,
        pretrainedOptions: {
            dtype: "fp32" as DataType, // Options: 'fp32' (best quality), 'fp16' (faster), 'q8', 'q4', 'q4f16' (quantized)
            // "satisfies" valida o objeto contra o tipo PretrainedModelOptions sem alargar seu tipo
        } satisfies PretrainedModelOptions,
    },
    // ---------- Busca por similaridade ----------
    similarity: {
        // Quantos trechos mais parecidos com a pergunta serão retornados
        topK: 3,
    },
});
