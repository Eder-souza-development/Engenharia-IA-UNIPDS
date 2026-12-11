import { type Neo4jVectorStore } from "@langchain/community/vectorstores/neo4j_vector";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { RunnableSequence } from "@langchain/core/runnables";
import { ChatOpenAI } from "@langchain/openai";

// Função de log injetada (aqui é o console.log), facilita trocar/silenciar logs
type DebugLog = (...args: unknown[]) => void;
// Dependências recebidas pelo construtor da classe AI
type params = {
    debugLog: DebugLog,
    vectorStore: Neo4jVectorStore, // onde a busca por similaridade é feita
    nlpModel: ChatOpenAI,          // LLM que escreve a resposta
    promptConfig: any,             // conteúdo de prompts/answerPrompt.json
    templateText: string,          // conteúdo de prompts/template.txt
    topK: number,                  // quantos chunks buscar
}

// Estado que "viaja" pela cadeia: cada etapa recebe o estado, adiciona
// informação e devolve o estado atualizado para a próxima etapa.
interface ChainState {
    question: string;   // pergunta do usuário (entrada)
    context?: string;   // chunks recuperados, já concatenados
    topScore?: number;  // score de similaridade do melhor resultado
    error?: string;     // preenchido se algo impedir a resposta
    answer?: string;    // resposta final gerada pelo LLM
}

/**
 * Implementa o fluxo RAG em duas etapas encadeadas:
 *   retrieveVectorSearchResults -> generateNLPResponse
 */
export class AI {
    private params: params
    constructor(params: params) {
        this.params = params
    }

    /**
     * ETAPA 1 (Retrieval): converte a pergunta em embedding e busca no Neo4j
     * os `topK` chunks mais similares, junto com o score de cada um.
     */
    async retrieveVectorSearchResults(input: ChainState): Promise<ChainState> {
        this.params.debugLog("🔍 Buscando no vector store do Neo4j...");
        const vectorResults = await this.params.vectorStore.similaritySearchWithScore(input.question, this.params.topK);

        // Nada encontrado: marca erro e as etapas seguintes serão puladas
        if (!vectorResults.length) {
            this.params.debugLog("⚠️  Nenhum resultado encontrado no vector store.");
            return {
                ...input,
                error: "Desculpe, não encontrei informações relevantes sobre essa pergunta na base de conhecimento."
            };
        }

        // Os resultados vêm ordenados do mais para o menos similar
        const topScore = vectorResults[0]![1]
        this.params.debugLog(`✅ Encontrados ${vectorResults.length} resultados relevantes (melhor score: ${topScore.toFixed(3)})`);

        // Descarta chunks com score <= 0.5 (pouco relevantes) e junta o restante
        // em um único texto, separado por "---", que será o contexto do prompt
        const contexts = vectorResults
            .filter(([, score]) => score > 0.5)
            .map(([doc]) => doc.pageContent)
            .join("\n\n---\n\n");

        return {
            ...input,
            context: contexts,
            topScore,
        }
    }

    /**
     * ETAPA 2 (Generation): monta o prompt com a pergunta + contexto e chama o LLM.
     */
    async generateNLPResponse(input: ChainState): Promise<ChainState> {
        // Se a etapa anterior falhou, repassa o estado sem chamar o LLM (economiza custo)
        if (input.error) return input
        this.params.debugLog("🤖 Gerando resposta com IA...");

        // Cria o prompt a partir do template.txt (que tem {placeholders})
        const responsePrompt = ChatPromptTemplate.fromTemplate(
            this.params.templateText
        )
        // Cadeia LCEL: prompt -> LLM -> converte a saída em string simples
        const responseChain = responsePrompt
            .pipe(this.params.nlpModel)
            .pipe(new StringOutputParser())

        // Preenche cada placeholder do template com os dados do answerPrompt.json
        const rawResponse = await responseChain.invoke({
            role: this.params.promptConfig.role,
            task: this.params.promptConfig.task,
            tone: this.params.promptConfig.constraints.tone,
            language: this.params.promptConfig.constraints.language,
            format: this.params.promptConfig.constraints.format,
            // Transforma a lista de instruções em texto numerado ("1. ...", "2. ...")
            instructions: this.params.promptConfig.instructions.map((instruction: string, idx: number) =>
                `${idx + 1}. ${instruction}`
            ).join('\n'),
            question: input.question,
            context: input.context
        })

        return {
            ...input,
            answer: rawResponse,
        }
    }

    /**
     * Ponto de entrada público: executa as duas etapas em sequência para uma
     * pergunta e devolve o estado final ({ answer } ou { error }).
     */
    async answerQuestion(question: string) {
        // RunnableSequence encadeia as etapas; `.bind(this)` mantém o acesso a this.params
        const chain = RunnableSequence.from([
            this.retrieveVectorSearchResults.bind(this),
            this.generateNLPResponse.bind(this)
        ])
        const result = await chain.invoke({ question })
         this.params.debugLog("\n🎙️  Pergunta:");
        this.params.debugLog(question, "\n");
        this.params.debugLog("💬 Resposta:");
        this.params.debugLog(result.answer || result.error, "\n");

        return result

    }
}
