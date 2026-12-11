// Loader do LangChain que lê um PDF e devolve um Document por página
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"
// Splitter que quebra textos grandes tentando respeitar parágrafos, linhas e palavras
// (tenta separar por "\n\n", depois "\n", depois " ", e por fim caractere a caractere)
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter'
// Apenas o tipo da configuração (chunkSize / chunkOverlap)
import { type TextSplitterConfig } from './config.ts'

// Responsável por transformar um arquivo PDF em uma lista de chunks prontos para
// receber embeddings e serem salvos no Neo4j.
export class DocumentProcessor {
    // Caminho do arquivo PDF
    private pdfPath: string
    // Parâmetros de fatiamento (tamanho e sobreposição)
    private textSplitterConfig: TextSplitterConfig

    constructor(pdfPath: string, textSplitterConfig: TextSplitterConfig) {
        this.pdfPath = pdfPath
        this.textSplitterConfig = textSplitterConfig
    }

    // Carrega o PDF e o divide em chunks. Retorna um array de documentos
    // no formato { pageContent, metadata }.
    async loadAndSplit() {
        // 1) Leitura: cada página do PDF vira um Document
        const loader = new PDFLoader(this.pdfPath)
        const rawDocuments = await loader.load()
        console.log(`📄 Loaded ${rawDocuments.length} pages from PDF`);

        // 2) Fatiamento: páginas grandes viram vários chunks menores,
        // conforme chunkSize e chunkOverlap definidos em config.ts
        const splitter = new RecursiveCharacterTextSplitter(
            this.textSplitterConfig
        )
        const documents = await splitter.splitDocuments(rawDocuments)
        console.log(`✂️  Split into ${documents.length} chunks`);

        // 3) Limpeza de metadados: mantém só "source" (caminho do PDF).
        // O PDFLoader traz muitos metadados (info do PDF, localização etc.) que
        // não precisam ser gravados em cada nó do Neo4j.
        return documents.map(doc => ({
            ...doc,
            metadata: {
                source: doc.metadata.source,
            }
        }))
    }
}
