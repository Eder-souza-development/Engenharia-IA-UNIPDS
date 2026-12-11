import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter'
import { type TextSplitterConfig } from './config.ts'

/**
 * Responsável pela etapa de ingestão: ler o PDF e dividi-lo em chunks pequenos.
 * Dividir é necessário porque (1) modelos de embedding têm limite de tamanho de
 * entrada e (2) chunks menores dão buscas mais precisas.
 */
export class DocumentProcessor {
    private pdfPath: string
    private textSplitterConfig: TextSplitterConfig

    constructor(pdfPath: string, textSplitterConfig: TextSplitterConfig) {
        this.pdfPath = pdfPath
        this.textSplitterConfig = textSplitterConfig
    }

    async loadAndSplit() {
        // Carrega o PDF: gera um Document por página (pageContent + metadata)
        const loader = new PDFLoader(this.pdfPath)
        const rawDocuments = await loader.load()
        console.log(`📄 Loaded ${rawDocuments.length} pages from PDF`);

        // Divide recursivamente tentando quebrar em parágrafos, depois linhas,
        // depois palavras, respeitando chunkSize e chunkOverlap
        const splitter = new RecursiveCharacterTextSplitter(
            this.textSplitterConfig
        )
        const documents = await splitter.splitDocuments(rawDocuments)
        console.log(`✂️  Split into ${documents.length} chunks`);

        // Mantém apenas `source` nos metadados. Isso evita gravar no Neo4j
        // metadados volumosos/aninhados do PDF (como `pdf` e `loc`), que
        // poluiriam as propriedades dos nós.
        return documents.map(doc => ({
            ...doc,
            metadata: {
                source: doc.metadata.source,
            }
        }))
    }
}
