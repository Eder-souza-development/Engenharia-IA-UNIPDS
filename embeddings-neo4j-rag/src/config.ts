import type { DataType, PretrainedModelOptions } from "@huggingface/transformers";
import { readFileSync } from 'node:fs'

// Configuração centralizada do projeto. Valores sensíveis/variáveis de ambiente
// vêm do arquivo .env (carregado pelo Node com a flag `--env-file .env`).

// Caminhos dos arquivos de prompt usados para montar a pergunta enviada ao LLM
const promptsFolder = './prompts';
const promptsFiles = {
    answerPrompt: `${promptsFolder}/answerPrompt.json`, // papel, tarefa, tom, instruções
    template: `${promptsFolder}/template.txt`,          // texto base com {placeholders}
};

// Parâmetros do divisor de texto (usado em documentProcessor.ts)
export interface TextSplitterConfig {
    chunkSize: number;    // tamanho máximo de cada chunk (em caracteres)
    chunkOverlap: number; // quantos caracteres se repetem entre chunks vizinhos (preserva contexto)
}

// Object.freeze impede que a configuração seja alterada acidentalmente em runtime
export const CONFIG = Object.freeze({
    // Conteúdo dos arquivos de prompt, lido uma única vez na inicialização
    promptConfig: JSON.parse(readFileSync(promptsFiles.answerPrompt, 'utf-8')),
    templateText: readFileSync(promptsFiles.template, 'utf-8'),
    // Onde as respostas geradas são salvas (.md)
    output: {
        answersFolder: './respostas',
        fileName: 'resposta',
    },
    // Conexão e índice do Neo4j
    neo4j: {
        url: process.env.NEO4J_URI!,           // ex.: neo4j://localhost:7687 ou neo4j+s://xxx.databases.neo4j.io (Aura)
        username: process.env.NEO4J_USER!,
        password: process.env.NEO4J_PASSWORD!,
        // Nome do banco. Sem isso o driver usa "neo4j", que não existe no Aura
        // (lá o banco tem o mesmo nome da instância).
        database: process.env.NEO4J_DATABASE || "neo4j",
        indexName: "tensors_index",            // nome do índice vetorial criado no Neo4j
        searchType: "vector" as const,         // busca puramente vetorial (sem full-text/híbrida)
        textNodeProperties: ["text"],          // propriedade do nó onde fica o texto do chunk
        nodeLabel: "Chunk",                    // label dos nós que armazenam os chunks
    },
    // LLM acessado via OpenRouter (API compatível com a da OpenAI)
    openRouter: {
        nlpModel: process.env.NLP_MODEL,       // ex.: google/gemma-3-27b-it
        url: "https://openrouter.ai/api/v1",
        apiKey: process.env.OPENROUTER_API_KEY,
        temperature: 0.3,                      // baixa = respostas mais determinísticas
        maxRetries: 2,                         // tentativas extras em caso de erro (ex.: 429)
        // Cabeçalhos opcionais que identificam seu app no ranking do OpenRouter
        defaultHeaders: {
            "HTTP-Referer": process.env.OPENROUTER_SITE_URL,
            "X-Title": process.env.OPENROUTER_SITE_NAME,
        }
    },
    // PDF que será indexado
    pdf: {
        path: "./tensores.pdf",
    },
    // Chunks de 1000 caracteres com 200 de sobreposição
    textSplitter: {
        chunkSize: 1000,
        chunkOverlap: 200,
    },
    // Modelo de embeddings local (nome vem do .env em EMBEDDING_MODEL)
    embedding: {
        modelName: process.env.EMBEDDING_MODEL!,
        pretrainedOptions: {
            dtype: "fp32" as DataType, // Options: 'fp32' (best quality), 'fp16' (faster), 'q8', 'q4', 'q4f16' (quantized)
        } satisfies PretrainedModelOptions,
    },
    // Quantos chunks mais parecidos são trazidos da busca vetorial
    similarity: {
        topK: 3,
    },
});
