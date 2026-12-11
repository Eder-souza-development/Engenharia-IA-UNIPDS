// Tipo Document do LangChain: { pageContent: string, metadata: objeto }
import type { Document } from "@langchain/core/documents";

// Imprime no console os trechos retornados pela busca por similaridade.
// Para cada resultado mostra a posição, o texto resumido e, se existir, a página.
function displayResults(results: Array<Document<Record<string, any>>>): void {
    console.log(`\n📄 Encontrados ${results.length} trechos relevantes:\n`);

    results.forEach((doc, index) => {
        console.log(`   ${index + 1}.`);
        // Mostra o texto limpo e truncado para não poluir o terminal
        console.log(`      ${formatContent(doc.pageContent)}`);
        // Só exibe a página se esse metadado existir
        // (note que documentProcessor.ts guarda apenas "source", então normalmente não aparece)
        if (doc.metadata?.pageNumber) {
            console.log(`      📄 (Página: ${doc.metadata.pageNumber})`);
        }
        console.log();
    });
}

// Normaliza e encurta um texto:
// - troca qualquer sequência de espaços/quebras de linha por um único espaço
// - remove espaços nas pontas
// - corta em maxLength caracteres (padrão 200) e adiciona "..." se foi cortado
function formatContent(content: string, maxLength: number = 200): string {
    const cleaned = content.replace(/\s+/g, ' ').trim();
    return cleaned.length > maxLength
        ? `${cleaned.substring(0, maxLength)}...`
        : cleaned;
}

// Só displayResults é exportada; formatContent é um helper interno deste módulo
export {
    displayResults
}
