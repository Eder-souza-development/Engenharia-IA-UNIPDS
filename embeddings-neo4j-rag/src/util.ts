import type { Document } from "@langchain/core/documents";

// Funções auxiliares de exibição. Não são usadas no fluxo atual (index.ts não as
// importa); servem para inspecionar no terminal os trechos retornados pela busca.

// Imprime cada documento encontrado (texto resumido + página, se existir)
function displayResults(results: Array<Document<Record<string, any>>>): void {
    console.log(`\n📄 Encontrados ${results.length} trechos relevantes:\n`);

    results.forEach((doc, index) => {
        console.log(`   ${index + 1}.`);
        console.log(`      ${formatContent(doc.pageContent)}`);
        if (doc.metadata?.pageNumber) {
            console.log(`      📄 (Página: ${doc.metadata.pageNumber})`);
        }
        console.log();
    });
}

// Normaliza espaços/quebras de linha e corta o texto em `maxLength` caracteres com "..."
function formatContent(content: string, maxLength: number = 200): string {
    const cleaned = content.replace(/\s+/g, ' ').trim();
    return cleaned.length > maxLength
        ? `${cleaned.substring(0, maxLength)}...`
        : cleaned;
}

export {
    displayResults
}