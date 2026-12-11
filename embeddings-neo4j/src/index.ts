// Classe do LangChain que gera embeddings (vetores) localmente usando Transformers.js,
// sem precisar de API externa
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/huggingface_transformers";
// Configuração centralizada (Neo4j, PDF, splitter, embedding, topK)
import { CONFIG } from "./config.ts";
// Classe que lê o PDF e o divide em chunks
import { DocumentProcessor } from "./documentProcessor.ts";
import { type PretrainedOptions } from "@huggingface/transformers";
// Vector store do LangChain que usa o Neo4j para guardar vetores e fazer busca por similaridade
import { Neo4jVectorStore } from "@langchain/community/vectorstores/neo4j_vector";
// Helper que imprime os resultados no terminal
import { displayResults } from "./util.ts";

// Guarda a instância do vector store em escopo de módulo para que o bloco "finally"
// consiga fechá-la mesmo se algo falhar no meio do "try".
let _neo4jVectorStore = null

// Apaga do Neo4j todos os nós com o label informado (os chunks antigos),
// para que cada execução comece com a base limpa e não duplique dados.
// DETACH DELETE remove o nó e também as relações ligadas a ele.
async function clearAll(vectorStore: Neo4jVectorStore, nodeLabel: string): Promise<void> {
    console.log("🗑️  Removendo todos os documentos existentes...");
    // Os backticks no Cypher permitem labels com caracteres especiais
    await vectorStore.query(
        `MATCH (n:\`${nodeLabel}\`) DETACH DELETE n`
    )
    console.log("✅ Documentos removidos com sucesso\n");
}


// Fluxo principal. O top-level await funciona porque o projeto é ESM ("type": "module").
try {
    console.log("🚀 Inicializando sistema de Embeddings com Neo4j...\n");

    // ==================== ETAPA 1: INDEXAR O PDF ====================
    // 1) Lê o PDF e fatia em chunks
    const documentProcessor = new DocumentProcessor(
        CONFIG.pdf.path,
        CONFIG.textSplitter,
    )
    const documents = await documentProcessor.loadAndSplit()
    // 2) Prepara o modelo de embeddings local (baixa o modelo na primeira execução)
    const embeddings = new HuggingFaceTransformersEmbeddings({
        model: CONFIG.embedding.modelName,
        pretrainedOptions: CONFIG.embedding.pretrainedOptions as PretrainedOptions
    })
    // const response = await embeddings.embedQuery(
    //     "JavaScript"
    // )
    // const response = await embeddings.embedDocuments([
    //     "JavaScript"
    // ])
    // console.log('response', response)

    // 3) Conecta ao Neo4j. "fromExistingGraph" usa o grafo existente e cria o índice
    // vetorial (se ainda não existir) com base nas configurações em CONFIG.neo4j.
    _neo4jVectorStore = await Neo4jVectorStore.fromExistingGraph(
        embeddings,
        CONFIG.neo4j
    )

    // Limpa os chunks de execuções anteriores.
    // ATENÇÃO: falta "await" aqui, então a limpeza roda em paralelo com a inserção abaixo
    // e pode, em teoria, apagar documentos recém-inseridos. O ideal é "await clearAll(...)".
    clearAll(_neo4jVectorStore, CONFIG.neo4j.nodeLabel)
    // 4) Para cada chunk: gera o embedding e grava o nó no Neo4j (um por vez, em sequência)
    for (const [index, doc] of documents.entries()) {
        console.log(`✅ Adicionando documento ${index + 1}/${documents.length}`);
        await _neo4jVectorStore.addDocuments([doc])
    }
    console.log("\n✅ Base de dados populada com sucesso!\n");


    // ==================== STEP 2: RUN SIMILARITY SEARCH ====================
    console.log("🔍 ETAPA 2: Executando buscas por similaridade...\n");
    // Perguntas de teste sobre o conteúdo do PDF (tensores / TensorFlow.js)
    const questions = [
        "O que são tensores e como são representados em JavaScript?",
        "Como converter objetos JavaScript em tensores?",
        "O que é normalização de dados e por que é necessária?",
        "Como funciona uma rede neural no TensorFlow.js?",
        "O que significa treinar uma rede neural?",
        "o que é hot enconding e quando usar?"
    ]

    for (const question of questions) {
        // Separador visual para cada pergunta
        console.log(`\n${'='.repeat(80)}`);
        console.log(`📌 PERGUNTA: ${question}`);
        console.log('='.repeat(80));

        // Transforma a pergunta em vetor e busca no Neo4j os topK chunks
        // cujos vetores são mais próximos (mais semanticamente parecidos)
        const results = await _neo4jVectorStore.similaritySearch(
            question,
            CONFIG.similarity.topK
        )
        displayResults(results)
        // console.log(results)
    }


    // Cleanup
    console.log(`\n${'='.repeat(80)}`);
    console.log("✅ Processamento concluído com sucesso!\n");

} catch (error) {
    // Qualquer erro (PDF, Neo4j fora do ar, modelo...) cai aqui e é exibido
    console.error('error', error)
} finally {
    // Sempre fecha a conexão com o Neo4j, dando certo ou não ("?." evita erro se for null)
    await _neo4jVectorStore?.close();
}
