/**
 * ============================================================================
 * VISÃO GERAL DO PROJETO (RAG com Embeddings + Neo4j)
 * ============================================================================
 * Este projeto implementa um pipeline de RAG (Retrieval-Augmented Generation):
 *
 *  1. INGESTÃO:   lê o PDF "tensores.pdf" e quebra em pedaços (chunks)
 *                 -> src/documentProcessor.ts
 *  2. EMBEDDINGS: transforma cada chunk em um vetor numérico (embedding) usando
 *                 um modelo local (HuggingFace Transformers, roda na sua máquina)
 *  3. ARMAZENAR:  grava chunk + vetor no Neo4j (banco de grafos com índice vetorial)
 *  4. BUSCAR:     para cada pergunta, gera o embedding dela e busca no Neo4j os
 *                 chunks mais parecidos (similaridade vetorial)
 *                 -> src/ai.ts
 *  5. RESPONDER:  envia pergunta + chunks encontrados (contexto) para um LLM via
 *                 OpenRouter, que gera a resposta final -> src/ai.ts
 *  6. SALVAR:     grava cada resposta em um arquivo .md na pasta ./respostas
 *
 * Arquivos:
 *  - src/index.ts             : orquestra todo o fluxo (este arquivo)
 *  - src/config.ts            : configurações centralizadas (lê o .env)
 *  - src/documentProcessor.ts : carrega o PDF e divide em chunks
 *  - src/ai.ts                : cadeia (chain) de busca vetorial + geração de resposta
 *  - src/util.ts              : funções auxiliares de exibição (não usadas no fluxo atual)
 *  - prompts/                 : template e parâmetros do prompt enviado ao LLM
 *  - docker-compose.yml       : sobe um Neo4j local (alternativa ao Aura na nuvem)
 *  - .env                     : variáveis secretas/ambiente (URI do Neo4j, chave do OpenRouter...)
 *
 * Como rodar: `npm run infra:up` (Neo4j local) e depois `npm run dev`.
 * ============================================================================
 */

// Modelo de embeddings que roda localmente via Transformers.js (sem API externa)
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/huggingface_transformers";
import { CONFIG } from "./config.ts";
import { DocumentProcessor } from "./documentProcessor.ts";
import { type PretrainedOptions } from "@huggingface/transformers";
// Vector store do LangChain que usa o Neo4j como banco vetorial
import { Neo4jVectorStore } from "@langchain/community/vectorstores/neo4j_vector";
// Cliente de chat compatível com a API da OpenAI (aqui apontado para o OpenRouter)
import { ChatOpenAI } from "@langchain/openai";
import { AI } from "./ai.ts";
import { writeFile, mkdir } from 'node:fs/promises'

// Guarda a referência do vector store em escopo de módulo para que o bloco
// `finally` (no fim do arquivo) consiga fechar a conexão com o Neo4j mesmo se der erro.
let _neo4jVectorStore = null

/**
 * Apaga todos os nós com o label informado (ex.: "Chunk").
 * Serve para começar do zero a cada execução e evitar chunks duplicados
 * (sem isso, rodar o script duas vezes inseriria o PDF duas vezes).
 * `DETACH DELETE` remove o nó e também os relacionamentos ligados a ele.
 */
async function clearAll(vectorStore: Neo4jVectorStore, nodeLabel: string): Promise<void> {
    console.log("🗑️  Removendo todos os documentos existentes...");
    await vectorStore.query(
        `MATCH (n:\`${nodeLabel}\`) DETACH DELETE n`
    )
    console.log("✅ Documentos removidos com sucesso\n");
}


try {
    console.log("🚀 Inicializando sistema de Embeddings com Neo4j...\n");

    // ==================== ETAPA 1: INGESTÃO DO PDF ====================
    // Lê o PDF e divide em chunks (tamanho/sobreposição definidos em CONFIG.textSplitter)
    const documentProcessor = new DocumentProcessor(
        CONFIG.pdf.path,
        CONFIG.textSplitter,
    )
    const documents = await documentProcessor.loadAndSplit()

    // Modelo que converte texto -> vetor. O nome do modelo vem do .env (EMBEDDING_MODEL).
    // O mesmo modelo é usado ao gravar os chunks e ao buscar, o que é obrigatório
    // para que os vetores sejam comparáveis entre si.
    const embeddings = new HuggingFaceTransformersEmbeddings({
        model: CONFIG.embedding.modelName,
        pretrainedOptions: CONFIG.embedding.pretrainedOptions as PretrainedOptions
    })

    // LLM que gera a resposta final. Usa o OpenRouter como gateway: por isso a
    // `baseURL` é trocada e o modelo (NLP_MODEL) e a chave vêm do .env.
    // `temperature` baixa (0.3) deixa as respostas mais objetivas e consistentes.
    const nlpModel = new ChatOpenAI({
        temperature: CONFIG.openRouter.temperature,
        maxRetries: CONFIG.openRouter.maxRetries,
        modelName: CONFIG.openRouter.nlpModel,
        openAIApiKey: CONFIG.openRouter.apiKey,
        configuration: {
            baseURL: CONFIG.openRouter.url,
            defaultHeaders: CONFIG.openRouter.defaultHeaders
        }

    })
    // const response = await embeddings.embedQuery(
    //     "JavaScript"
    // )
    // const response = await embeddings.embedDocuments([
    //     "JavaScript"
    // ])
    // console.log('response', response)

    // Conecta ao Neo4j (usa url/usuário/senha/database/índice de CONFIG.neo4j) e
    // garante que o índice vetorial "tensors_index" exista.
    _neo4jVectorStore = await Neo4jVectorStore.fromExistingGraph(
        embeddings,
        CONFIG.neo4j
    )

    // ==================== ETAPA 1.5: POPULAR O BANCO ====================
    // Limpa os chunks antigos e insere os novos, um por um.
    // Para cada documento, o addDocuments gera o embedding e grava nó + vetor no Neo4j.
    // ATENÇÃO: `clearAll` está sem `await`, então roda em paralelo com a inserção.
    // O ideal seria `await clearAll(...)` para garantir que a limpeza termine antes.
    clearAll(_neo4jVectorStore, CONFIG.neo4j.nodeLabel)
    for (const [index, doc] of documents.entries()) {
        console.log(`✅ Adicionando documento ${index + 1}/${documents.length}`);
        await _neo4jVectorStore.addDocuments([doc])
    }
    console.log("\n✅ Base de dados populada com sucesso!\n");


    // ==================== STEP 2: RUN SIMILARITY SEARCH ====================
    console.log("🔍 ETAPA 2: Executando buscas por similaridade...\n");
    // Perguntas de teste que serão respondidas com base no conteúdo do PDF
    const questions = [
        // "O que são tensores e como são representados em JavaScript?",
        "Como converter objetos JavaScript em tensores?",
        "O que é normalização de dados e por que é necessária?",
        "Como funciona uma rede neural no TensorFlow.js?",
        "O que significa treinar uma rede neural?",
        "o que é hot enconding e quando usar?"
    ]

    // Classe que encapsula o RAG: busca vetorial + montagem do prompt + chamada ao LLM
    const ai = new AI({
        nlpModel,
        debugLog: console.log,
        vectorStore: _neo4jVectorStore,
        promptConfig: CONFIG.promptConfig,
        templateText: CONFIG.templateText,
        topK: CONFIG.similarity.topK,
    })

    // Processa cada pergunta em sequência (uma por vez, para não estourar limites de API)
    for (const index in questions) {
        const question = questions[index]
        console.log(`\n${'='.repeat(80)}`);
        console.log(`📌 PERGUNTA: ${question}`);
        console.log('='.repeat(80));
        const result = await ai.answerQuestion(question!)
        // Se a busca não achou nada relevante, mostra o erro e passa para a próxima pergunta
        if(result.error) {
            console.log(`\n❌ Erro: ${result.error}\n`);
            continue
        }

        console.log(`\n${result.answer}\n`);
        // Cria a pasta ./respostas se ainda não existir
        await mkdir(CONFIG.output.answersFolder, { recursive: true })

        // Nome único: resposta-<índice da pergunta>-<timestamp>.md
        const fileName = `${CONFIG.output.answersFolder}/${CONFIG.output.fileName}-${index}-${Date.now()}.md`

        await writeFile(fileName, result.answer!)
    }


    // Cleanup
    console.log(`\n${'='.repeat(80)}`);
    console.log("✅ Processamento concluído com sucesso!\n");

} catch (error) {
    // Qualquer falha (Neo4j, OpenRouter, PDF...) cai aqui e é apenas logada
    console.error('error', error)
} finally {
    // Sempre fecha a conexão com o Neo4j, senão o processo Node ficaria preso
    await _neo4jVectorStore?.close();
}
