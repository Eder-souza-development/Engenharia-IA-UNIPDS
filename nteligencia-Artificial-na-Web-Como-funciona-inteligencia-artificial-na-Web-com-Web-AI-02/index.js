
/*
 * CONTEXTO GLOBAL DA INTELIGÊNCIA ARTIFICIAL
 *
 * Este objeto centraliza o estado atual da aplicação de IA.
 *
 * É utilizado para controlar a sessão do modelo, cancelar operações
 * e verificar se existe alguma geração de resposta em andamento.
 *
 * Centralizar essas informações facilita o gerenciamento
 * do comportamento da aplicação.
 */
const aiContext = {

    // Armazena a sessão atual do modelo de linguagem.
    session: null,

    // Controla o cancelamento de operações assíncronas.
    abortController: null,

    // Indica se o modelo está gerando uma resposta.
    isGenerating: false,

};


/*
 * REFERÊNCIAS AOS ELEMENTOS HTML
 *
 * Este objeto armazena os elementos da interface que serão
 * manipulados pelo JavaScript.
 *
 * document.getElementById() localiza elementos pelo atributo id.
 *
 * Dessa forma, evitamos procurar os mesmos elementos várias vezes
 * durante a execução do código.
 */
const elements = {

    // Controle deslizante para configurar a temperatura do modelo.
    temperature: document.getElementById('temperature'),

    // Elemento que apresenta o valor atual da temperatura.
    temperatureValue: document.getElementById('temp-value'),

    // Elemento que apresenta o valor atual do Top-K.
    topKValue: document.getElementById('topk-value'),

    // Controle de entrada para configurar o Top-K.
    topK: document.getElementById('topK'),

    // Formulário utilizado para enviar perguntas.
    form: document.getElementById('question-form'),

    // Campo onde o usuário digita sua pergunta.
    questionInput: document.getElementById('question'),

    // Elemento onde as respostas da IA serão apresentadas.
    output: document.getElementById('output'),

    // Botão utilizado para enviar perguntas ou interromper a geração.
    button: document.getElementById('ask-button'),

    // Elemento que apresenta o ano atual no rodapé.
    year: document.getElementById('year'),

}


/*
 * CONFIGURAÇÃO DOS EVENTOS DA INTERFACE
 *
 * Esta função registra os eventos que permitem ao usuário
 * interagir com os componentes da página.
 *
 * async permite utilizar operações assíncronas dentro da função.
 */
async function setupEventListeners() {


    // Update display values for range inputs

    /*
     * EVENTO INPUT DA TEMPERATURA
     *
     * addEventListener('input') monitora alterações no controle
     * deslizante de temperatura.
     *
     * O evento é disparado enquanto o usuário movimenta o controle.
     *
     * e.target.value representa o valor selecionado.
     *
     * textContent atualiza o valor apresentado na interface.
     */
    elements.temperature.addEventListener('input', (e) => {

        elements.temperatureValue.textContent = e.target.value;

    });


    /*
     * EVENTO INPUT DO TOP-K
     *
     * Monitora alterações no controle deslizante do Top-K.
     *
     * Sempre que o usuário modificar o valor,
     * a interface será atualizada automaticamente.
     */
    elements.topK.addEventListener('input', (e) => {

        elements.topKValue.textContent = e.target.value;

    });


    /*
     * EVENTO DE ENVIO DO FORMULÁRIO
     *
     * submit é disparado quando o formulário é enviado,
     * por exemplo, quando o usuário clica no botão de envio.
     *
     * A função callback é assíncrona porque poderá executar
     * operações que dependem do modelo de IA.
     */
    elements.form.addEventListener('submit', async function (event) {


        /*
         * PREVENÇÃO DO COMPORTAMENTO PADRÃO
         *
         * preventDefault() impede que o navegador recarregue
         * a página ao enviar o formulário.
         *
         * Assim, conseguimos processar a pergunta utilizando
         * JavaScript sem interromper a aplicação.
         */
        event.preventDefault();


        /*
         * VERIFICAÇÃO DO ESTADO DA GERAÇÃO
         *
         * Se a IA já estiver gerando uma resposta,
         * um novo envio será interpretado como uma solicitação
         * para interromper a geração atual.
         */
        if (aiContext.isGenerating) {

            // Alterna o botão para o modo de envio.
            toggleSendOrStopButton(false)

            return;

        }


        /*
         * INÍCIO DO PROCESSAMENTO DA PERGUNTA
         *
         * Se não existir uma geração em andamento,
         * executa a função responsável por processar a pergunta.
         */
        onSubmitQuestion();

    });

}


/*
 * PROCESSAMENTO DA PERGUNTA DO USUÁRIO
 *
 * Esta função coordena o envio da pergunta, a chamada ao modelo
 * e a apresentação da resposta na interface.
 *
 * Representa o fluxo principal de interação entre o usuário
 * e a Inteligência Artificial.
 */
async function onSubmitQuestion() {


    /*
     * CAPTURA DOS ELEMENTOS E DA PERGUNTA
     *
     * Armazena referências aos elementos utilizados nesta função.
     *
     * questionInput.value recupera o texto digitado pelo usuário.
     */
    const questionInput = elements.questionInput;

    const output = elements.output;

    const question = questionInput.value;


    /*
     * VALIDAÇÃO DA PERGUNTA
     *
     * trim() remove espaços em branco do início e do final do texto.
     *
     * Se o usuário enviar apenas espaços ou não preencher o campo,
     * a função será interrompida.
     */
    if (!question.trim()) {

        return;

    }


    // Get parameters from form

    /*
     * RECUPERAÇÃO DOS PARÂMETROS DO MODELO
     *
     * temperature:
     * parseFloat() converte o valor do formulário para número decimal.
     *
     * topK:
     * parseInt() converte o valor para número inteiro.
     *
     * Esses valores serão utilizados na configuração da sessão de IA.
     */
    const temperature = parseFloat(elements.temperature.value);

    const topK = parseInt(elements.topK.value);


    /*
     * REGISTRO DOS PARÂMETROS
     *
     * console.log() apresenta os valores no console do navegador.
     *
     * É útil para depuração e acompanhamento das configurações
     * utilizadas em cada geração.
     */
    console.log('Using parameters:', { temperature, topK });


    // Change button to stop mode

    /*
     * ALTERAÇÃO DO BOTÃO
     *
     * Informa que uma geração está começando.
     *
     * O botão passa a apresentar a opção de interromper a resposta.
     */
    toggleSendOrStopButton(true)


    /*
     * MENSAGEM DE PROCESSAMENTO
     *
     * Informa ao usuário que a pergunta está sendo processada.
     */
    output.textContent = 'Processing your question...';


    /*
     * SOLICITAÇÃO À INTELIGÊNCIA ARTIFICIAL
     *
     * askAI() recebe a pergunta e os parâmetros de geração.
     *
     * A função retorna um Async Generator, que disponibiliza
     * os fragmentos da resposta progressivamente.
     *
     * await aguarda a inicialização do gerador.
     */
    const aiResponseChunks = await askAI(question, temperature, topK);


    /*
     * LIMPEZA DA RESPOSTA ANTERIOR
     *
     * Remove a mensagem de processamento para preparar
     * o elemento de saída para receber a resposta da IA.
     */
    output.textContent = '';


    /*
     * RECEBIMENTO DOS FRAGMENTOS DA RESPOSTA
     *
     * for await percorre os fragmentos produzidos pelo Async Generator.
     *
     * Cada fragmento representa uma parte do texto gerado pelo modelo.
     */
    for await (const chunk of aiResponseChunks) {


        /*
         * VERIFICAÇÃO DE CANCELAMENTO
         *
         * signal.aborted indica se a operação foi cancelada.
         *
         * Se o usuário interromper a geração,
         * o loop será encerrado.
         */
        if (aiContext.abortController.signal.aborted) {

            break;

        }


        /*
         * REGISTRO DO FRAGMENTO RECEBIDO
         *
         * Exibe cada fragmento no console para facilitar
         * a depuração e acompanhar o streaming.
         */
        console.log('Received chunk:', chunk);


        /*
         * ATUALIZAÇÃO DA RESPOSTA
         *
         * += concatena o fragmento recebido ao texto já existente.
         *
         * Isso permite apresentar a resposta progressivamente,
         * sem esperar que o modelo termine toda a geração.
         */
        output.textContent += chunk;

    }


    /*
     * RESTAURAÇÃO DO BOTÃO
     *
     * Após terminar ou interromper a geração,
     * o botão retorna ao modo de envio.
     */
   toggleSendOrStopButton(false);

}


/*
 * CONTROLE DO BOTÃO ENVIAR / PARAR
 *
 * Esta função modifica o comportamento visual e lógico do botão.
 *
 * Recebe um valor booleano:
 *
 * true  = geração em andamento.
 * false = geração interrompida ou concluída.
 */
function toggleSendOrStopButton(isGenerating) {


    /*
     * MODO DE GERAÇÃO
     *
     * Quando isGenerating for true,
     * o botão passa a funcionar visualmente como um botão de parada.
     */
    if (isGenerating) {


        // Switch to stop mode

        /*
         * Atualiza o estado global da aplicação.
         *
         * Isso permite que outras funções saibam que existe
         * uma geração em andamento.
         */
        aiContext.isGenerating = isGenerating;


        /*
         * ALTERAÇÃO DO TEXTO
         *
         * Modifica o texto apresentado no botão.
         */
        elements.button.textContent = 'Parar';


        /*
         * ADIÇÃO DA CLASSE CSS
         *
         * classList.add() adiciona uma classe CSS ao botão.
         *
         * A classe stop-button pode ser utilizada para alterar
         * a aparência do botão quando estiver no modo de parada.
         */
        elements.button.classList.add('stop-button');


    } else {


        // Switch to send mode

        /*
         * CANCELAMENTO DA OPERAÇÃO
         *
         * abort() envia um sinal de cancelamento para as operações
         * que utilizam o AbortController associado.
         *
         * O operador ?. (optional chaining) evita erros
         * caso abortController ainda não tenha sido criado.
         */
        aiContext.abortController?.abort();


        /*
         * ATUALIZAÇÃO DO ESTADO
         *
         * Indica que não existe mais uma geração ativa.
         */
        aiContext.isGenerating = isGenerating;


        /*
         * RESTAURAÇÃO DO TEXTO DO BOTÃO
         */
        elements.button.textContent = 'Enviar';


        /*
         * REMOÇÃO DA CLASSE CSS
         *
         * Remove a classe visual utilizada no modo de parada.
         */
        elements.button.classList.remove('stop-button');

    }

}


/*
 * FUNÇÃO GERADORA ASSÍNCRONA (ASYNC GENERATOR)
 *
 * Esta função é responsável por conversar diretamente com
 * o modelo de linguagem.
 *
 * async function* permite utilizar:
 *
 * await: aguardar operações assíncronas.
 *
 * yield: entregar resultados progressivamente.
 *
 * É especialmente útil para implementar Streaming com LLMs.
 */
async function* askAI(question, temperature, topK) {


    /*
     * CANCELAMENTO DE OPERAÇÃO ANTERIOR
     *
     * Antes de iniciar uma nova geração,
     * solicita o cancelamento da operação anterior.
     *
     * Isso evita manter requisições antigas em execução.
     */
    aiContext.abortController?.abort();


    /*
     * CRIAÇÃO DO ABORTCONTROLLER
     *
     * AbortController permite cancelar operações assíncronas.
     *
     * Seu signal será enviado para o método promptStreaming().
     *
     * Quando abort() for chamado, o signal indicará
     * que a operação deve ser interrompida.
     */
    aiContext.abortController = new AbortController();


    // Destroy previous session and create new one with updated parameters

    /*
     * DESTRUIÇÃO DA SESSÃO ANTERIOR
     *
     * Antes de criar uma nova sessão,
     * verificamos se já existe uma sessão armazenada.
     *
     * destroy() encerra a sessão anterior e libera
     * os recursos associados a ela.
     *
     * Isso é importante porque cada sessão pode consumir
     * memória e recursos computacionais.
     */
    if (aiContext.session) {

        aiContext.session.destroy();

    }


    /*
     * CRIAÇÃO DE UMA NOVA SESSÃO
     *
     * LanguageModel.create() inicializa uma sessão
     * com o modelo de linguagem.
     *
     * A nova sessão recebe os parâmetros informados pelo usuário.
     *
     * expectedInputLanguages:
     * Idioma esperado para as entradas.
     *
     * temperature:
     * Controla a aleatoriedade das respostas.
     *
     * topK:
     * Limita os candidatos considerados na seleção dos próximos tokens.
     *
     * initialPrompts:
     * Define as instruções iniciais do assistente.
     */
    const session = await LanguageModel.create({

        expectedInputLanguages: ["pt"],

        temperature: temperature,

        topK: topK,

        initialPrompts: [

            /*
             * SYSTEM PROMPT
             *
             * Define o comportamento do assistente.
             *
             * Neste exemplo, orientamos o modelo a responder
             * de maneira clara, objetiva e sem utilizar Markdown.
             */
            {
                role: 'system', content: `
                Você é um assistente de IA que responde de forma clara e objetiva.
                Responda sempre em formato de texto ao invés de markdown`

            },

        ],

    });


    /*
     * ARMAZENAMENTO DA SESSÃO
     *
     * Guarda a sessão recém-criada no contexto global.
     *
     * ATENÇÃO:
     * No código original, essa atribuição não era realizada.
     * Sem ela, aiContext.session continuaria null e a sessão
     * não poderia ser gerenciada corretamente nas próximas chamadas.
     */
    aiContext.session = session;


    /*
     * ENVIO DA PERGUNTA AO MODELO
     *
     * promptStreaming() envia a pergunta para o modelo
     * e inicia a geração progressiva da resposta.
     *
     * O objeto signal permite interromper a geração
     * utilizando AbortController.
     */
    const responseStream = await session.promptStreaming(

        [

            /*
             * ROLE: USER
             *
             * Identifica a mensagem como uma pergunta enviada
             * pelo usuário.
             *
             * content contém o texto que será processado pelo LLM.
             */
            {
                role: 'user',
                content: question,
            },

        ],

        /*
         * CONFIGURAÇÕES DA EXECUÇÃO
         *
         * signal conecta o AbortController à geração.
         *
         * Quando abortController.abort() for executado,
         * a operação poderá ser cancelada.
         */
        {
            signal: aiContext.abortController.signal,
        }

    );


    /*
     * LEITURA DO STREAMING
     *
     * Percorre os fragmentos produzidos pelo modelo.
     *
     * Cada fragmento é disponibilizado individualmente
     * utilizando yield.
     *
     * O código que chamou askAI() recebe esses fragmentos
     * e pode apresentá-los na interface.
     */
    for await (const chunk of responseStream) {


        /*
         * VERIFICAÇÃO DE CANCELAMENTO
         *
         * Antes de entregar o próximo fragmento,
         * verificamos se a geração foi interrompida.
         *
         * Caso tenha sido cancelada, encerramos o loop.
         */
        if (aiContext.abortController.signal.aborted) {

            break;

        }


        /*
         * ENTREGA DO FRAGMENTO
         *
         * yield disponibiliza o fragmento para quem estiver
         * consumindo o Async Generator.
         *
         * Diferentemente de return, yield não encerra
         * definitivamente a função geradora.
         */
        yield chunk;

    }

}


/*
 * VERIFICAÇÃO DOS REQUISITOS
 *
 * Esta função verifica se o navegador e o dispositivo
 * possuem condições para executar o modelo de IA.
 *
 * Ela também verifica a disponibilidade do modelo
 * e tenta realizar seu download quando necessário.
 *
 * Retorna:
 *
 * null = requisitos atendidos.
 *
 * Array = lista de mensagens de erro ou avisos.
 */
async function checkRequirements() {


    /*
     * ARMAZENAMENTO DOS ERROS
     *
     * Array utilizado para armazenar mensagens de problemas
     * encontrados durante as verificações.
     */
    const errors = [];


    /*
     * FUNÇÃO AUXILIAR DE RETORNO
     *
     * Se existirem erros, retorna o array.
     *
     * Caso contrário, retorna null.
     *
     * Isso facilita a verificação dos resultados
     * pela função principal.
     */
    const returnResults = () => errors.length ? errors : null;


    // @ts-ignore

    /*
     * VERIFICAÇÃO DO NAVEGADOR
     *
     * window.chrome verifica a existência de um objeto
     * associado ao Chrome.
     *
     * !! converte o resultado para um booleano:
     *
     * true = objeto encontrado.
     * false = objeto não encontrado.
     *
     * @ts-ignore é uma instrução utilizada por ferramentas
     * de análise TypeScript para ignorar uma possível advertência.
     */
    const isChrome = !!window.chrome;


    /*
     * VALIDAÇÃO DO NAVEGADOR
     *
     * Caso o ambiente não seja identificado como Chrome,
     * adiciona uma mensagem de aviso ao array de erros.
     */
    if (!isChrome)

        errors.push("⚠️ Este recurso só funciona no Google Chrome ou Chrome Canary (versão recente).");


    /*
     * VERIFICAÇÃO DA PROMPT API
     *
     * Verifica se LanguageModel está disponível no ambiente.
     *
     * self representa o contexto global do Worker ou da página.
     *
     * Se a API não existir, a aplicação não poderá utilizar
     * o modelo de linguagem nativo.
     */
    if (!('LanguageModel' in self)) {

        errors.push("⚠️ As APIs nativas de IA não estão ativas.");

        errors.push("Ative a seguinte flag em chrome://flags/:");

        errors.push("- Prompt API for Gemini Nano (chrome://flags/#prompt-api-for-gemini-nano)");

        errors.push("Depois reinicie o Chrome e tente novamente.");

        return returnResults();

    }


    /*
     * VERIFICAÇÃO DA DISPONIBILIDADE DO MODELO
     *
     * LanguageModel.availability() consulta se o modelo
     * está disponível para utilização.
     *
     * O resultado pode indicar diferentes situações:
     *
     * available:
     * Modelo pronto para utilização.
     *
     * downloadable:
     * Modelo ainda precisa ser baixado.
     *
     * downloading:
     * Download em andamento.
     *
     * unavailable:
     * Modelo indisponível neste dispositivo.
     */
    const availability = await LanguageModel.availability({ languages: ["pt"] });


    /*
     * REGISTRO DO RESULTADO
     *
     * Exibe no console a situação atual do modelo.
     */
    console.log('Language Model Availability:', availability);


    /*
     * MODELO DISPONÍVEL
     *
     * Se o modelo estiver pronto,
     * não existem requisitos adicionais pendentes.
     *
     * Retorna null para indicar que não existem erros.
     */
    if (availability === 'available') {

        return returnResults();

    }


    /*
     * MODELO INDISPONÍVEL
     *
     * Informa que o dispositivo não conseguiu disponibilizar
     * o modelo de linguagem.
     *
     * Pode estar relacionado a requisitos de hardware,
     * compatibilidade ou disponibilidade da implementação.
     */
    if (availability === 'unavailable') {

        errors.push(`⚠️ O seu dispositivo não suporta modelos de linguagem nativos de IA.`);

    }


    /*
     * MODELO EM DOWNLOAD
     *
     * Informa que o modelo já está sendo baixado.
     *
     * O usuário deverá aguardar a conclusão antes de tentar utilizá-lo.
     */
    if (availability === 'downloading') {

        errors.push(`⚠️ O modelo de linguagem de IA está sendo baixado. Por favor, aguarde alguns minutos e tente novamente.`);

    }


    /*
     * MODELO DISPONÍVEL PARA DOWNLOAD
     *
     * Se o resultado for downloadable,
     * significa que o modelo pode ser baixado.
     *
     * O código tenta iniciar o download criando uma sessão
     * e executando uma pequena solicitação de teste.
     */
    if (availability === 'downloadable') {

        errors.push(`⚠️ O modelo de linguagem de IA precisa ser baixado, baixando agora... (acompanhe o progresso no terminal do chrome)`);


        try {


            /*
             * CRIAÇÃO DA SESSÃO PARA DOWNLOAD
             *
             * LanguageModel.create() inicia a preparação do modelo.
             *
             * monitor() permite acompanhar eventos relacionados
             * ao progresso do download.
             */
            const session = await LanguageModel.create({

                expectedInputLanguages: ["pt"],


                /*
                 * MONITORAMENTO DO DOWNLOAD
                 *
                 * addEventListener() registra um evento
                 * que será executado conforme o download progride.
                 *
                 * downloadprogress fornece informações
                 * sobre a quantidade de dados recebidos.
                 */
                monitor(m) {

                    m.addEventListener('downloadprogress', (e) => {


                        /*
                         * CÁLCULO DO PROGRESSO
                         *
                         * loaded = quantidade de dados baixados.
                         *
                         * total = quantidade total de dados.
                         *
                         * Dividimos loaded por total e multiplicamos
                         * por 100 para obter o percentual.
                         *
                         * toFixed(0) apresenta o valor sem casas decimais.
                         */
                        const percent = ((e.loaded / e.total) * 100).toFixed(0);


                        /*
                         * EXIBIÇÃO DO PROGRESSO
                         *
                         * Registra no console o percentual baixado.
                         */
                        console.log(`Downloaded ${percent}%`);

                    });

                }

            });


            /*
             * TESTE DO MODELO
             *
             * Envia uma pequena mensagem para confirmar
             * que a sessão consegue executar uma inferência.
             */
            await session.prompt('Olá');


            /*
             * LIBERAÇÃO DA SESSÃO
             *
             * Encerra a sessão utilizada para o teste.
             */
            session.destroy();


            // Re-check availability after download

            /*
             * NOVA VERIFICAÇÃO
             *
             * Após o download, consulta novamente a disponibilidade.
             *
             * Isso permite verificar se o modelo foi preparado
             * corretamente para utilização.
             */
            const newAvailability = await LanguageModel.availability({ languages: ["pt"] });


            /*
             * DOWNLOAD CONCLUÍDO
             *
             * Se o resultado agora for available,
             * o download foi concluído com sucesso.
             *
             * Retorna null porque não existem mais problemas.
             */
            if (newAvailability === 'available') {

                return null; // Download successful

            }


        } catch (error) {


            /*
             * TRATAMENTO DE ERROS NO DOWNLOAD
             *
             * catch captura problemas ocorridos durante
             * a criação da sessão ou execução do teste.
             *
             * console.error() apresenta os detalhes no console.
             */
            console.error('Error downloading model:', error);


            /*
             * ARMAZENAMENTO DO ERRO
             *
             * Adiciona uma mensagem ao array de erros
             * para que a interface possa informar o usuário.
             */
            errors.push(`⚠️ Erro ao baixar o modelo: ${error.message}`);

        }

    }


    /*
     * RETORNO FINAL
     *
     * Se nenhuma condição anterior resolveu o problema,
     * retorna as mensagens armazenadas.
     */
    return returnResults();

}


/*
 * FUNÇÃO PRINCIPAL DA APLICAÇÃO (MAIN)
 *
 * IIFE assíncrona executada imediatamente.
 *
 * É responsável por inicializar a interface,
 * verificar os requisitos do navegador e configurar
 * os controles da aplicação.
 */
(async function main() {


    /*
     * ATUALIZAÇÃO AUTOMÁTICA DO ANO
     *
     * new Date() obtém a data atual.
     *
     * getFullYear() retorna o ano com quatro dígitos.
     *
     * O resultado é apresentado no elemento HTML correspondente.
     */
    elements.year.textContent = new Date().getFullYear();


    /*
     * VERIFICAÇÃO DOS REQUISITOS
     *
     * checkRequirements() verifica se o ambiente
     * está preparado para executar a Inteligência Artificial.
     *
     * await aguarda o término das verificações.
     */
    const reqErrors = await checkRequirements();


    /*
     * TRATAMENTO DE REQUISITOS NÃO ATENDIDOS
     *
     * Se reqErrors possuir mensagens,
     * significa que existe algum problema.
     */
    if (reqErrors) {


        /*
         * APRESENTAÇÃO DOS ERROS
         *
         * join('<br/>') transforma o array de mensagens
         * em uma única string, separando cada mensagem
         * por uma quebra de linha HTML.
         *
         * innerHTML permite interpretar as tags HTML.
         */
        elements.output.innerHTML = reqErrors.join('<br/>');


        /*
         * DESABILITAÇÃO DO BOTÃO
         *
         * Impede o envio de perguntas enquanto
         * os requisitos não forem atendidos.
         */
        elements.button.disabled = true;


        /*
         * ENCERRAMENTO DA INICIALIZAÇÃO
         *
         * return interrompe a execução da função main.
         */
        return;

    }


    /*
     * CONSULTA AOS PARÂMETROS DO MODELO
     *
     * LanguageModel.params() recupera os valores padrão
     * e os limites aceitos pelo modelo.
     *
     * Esses valores serão utilizados para configurar
     * os controles deslizantes da interface.
     *
     * ATENÇÃO:
     * A disponibilidade de params() depende da implementação
     * e da versão da API. Não é um método universal da Prompt API.
     */
    const params = await LanguageModel.params();


    /*
     * EXIBIÇÃO DOS PARÂMETROS
     *
     * Apresenta as configurações do modelo no console.
     */
    console.log('Language Model Params:', params);


    /*
    defaultTemperature: 1
    defaultTopK:3
    maxTemperature:2
    maxTopK:128
    */


    /*
     * CONFIGURAÇÃO DO CONTROLE TOP-K
     *
     * max define o maior valor permitido.
     *
     * min define o menor valor permitido.
     *
     * value define o valor inicial do controle.
     *
     * textContent apresenta o valor selecionado na interface.
     */
    elements.topK.max = params.maxTopK;

    elements.topK.min = 1;

    elements.topK.value = params.defaultTopK;

    elements.topKValue.textContent = params.defaultTopK;


    /*
     * CONFIGURAÇÃO DO CONTROLE TEMPERATURE
     *
     * Atualiza o valor apresentado na interface.
     *
     * Define os limites mínimo e máximo da temperatura.
     *
     * Por fim, configura a temperatura padrão do modelo.
     */
    elements.temperatureValue.textContent = params.defaultTemperature;

    elements.temperature.max = params.maxTemperature;

    elements.temperature.min = 0;

    elements.temperature.value = params.defaultTemperature;


    /*
     * CONFIGURAÇÃO DOS EVENTOS
     *
     * Após verificar os requisitos e configurar os parâmetros,
     * registra os eventos necessários para interação do usuário.
     *
     * return entrega a Promise retornada pela função.
     */
    return setupEventListeners();


})();
