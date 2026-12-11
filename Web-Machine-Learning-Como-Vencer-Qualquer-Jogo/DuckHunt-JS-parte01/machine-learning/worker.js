
/*
 * IMPORTAÇÃO DO TENSORFLOW.JS
 *
 * importScripts() carrega uma biblioteca externa dentro de um Web Worker.
 *
 * Um Web Worker permite executar tarefas pesadas em segundo plano,
 * sem bloquear a interface principal do navegador.
 *
 * Neste projeto, o TensorFlow.js será responsável por executar
 * o modelo de Inteligência Artificial YOLOv5.
 */
importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@latest');


/*
 * CONFIGURAÇÕES DO MODELO
 *
 * MODEL_PATH: caminho do arquivo JSON que descreve a arquitetura
 * e os pesos do modelo treinado.
 *
 * LABELS_PATH: caminho do arquivo que contém os nomes das classes
 * que o modelo consegue reconhecer.
 *
 * INPUT_MODEL_DIMENTIONS: tamanho esperado da imagem de entrada.
 * O modelo YOLO utilizado neste projeto trabalha com imagens 640x640.
 *
 * CLASS_THRESHOLD: confiança mínima para aceitar uma detecção.
 * Exemplo: 0.4 representa 40% de confiança.
 */
const MODEL_PATH = `yolov5n_web_model/model.json`;
const LABELS_PATH = `yolov5n_web_model/labels.json`;
const INPUT_MODEL_DIMENTIONS = 640
const CLASS_THRESHOLD = 0.4


/*
 * VARIÁVEIS GLOBAIS
 *
 * _labels: armazena os nomes das classes que o modelo reconhece.
 *
 * _model: armazena o modelo de Inteligência Artificial carregado.
 *
 * Inicialmente, as duas variáveis estão vazias porque o carregamento
 * do modelo ainda não foi realizado.
 */
let _labels = []
let _model = null


/*
 * CARREGAMENTO DO MODELO E DAS CLASSES
 *
 * Esta função prepara o ambiente para utilizar a Inteligência Artificial.
 *
 * É executada de forma assíncrona porque o carregamento dos arquivos
 * pode levar algum tempo.
 */
async function loadModelAndLabels() {

    // Aguarda o TensorFlow.js estar pronto para executar operações.
    await tf.ready()

    /*
     * CARREGAMENTO DAS CLASSES
     *
     * fetch() solicita o arquivo labels.json.
     * .json() converte o conteúdo recebido em um objeto JavaScript.
     *
     * O resultado é armazenado em _labels.
     *
     * Exemplo hipotético:
     * _labels = ['person', 'car', 'kite', 'dog']
     */
    _labels = await (await fetch(LABELS_PATH)).json()

    /*
     * CARREGAMENTO DO MODELO
     *
     * tf.loadGraphModel() carrega um modelo TensorFlow
     * no formato GraphModel.
     *
     * O arquivo model.json contém a estrutura do modelo
     * e referências aos arquivos que armazenam seus pesos.
     */
    _model = await tf.loadGraphModel(MODEL_PATH)


    // warmup
    /*
     * AQUECIMENTO DO MODELO (WARMUP)
     *
     * Antes de processar imagens reais, executamos uma previsão
     * com uma entrada fictícia.
     *
     * Isso permite inicializar operações internas do TensorFlow.js
     * e preparar o modelo para as próximas inferências.
     *
     * O warmup pode reduzir o tempo da primeira previsão real.
     */

    // Cria um tensor preenchido com valores 1.
    // A estrutura segue o formato de entrada esperado pelo modelo.
    const dummyInput = tf.ones(_model.inputs[0].shape)

    // Executa uma inferência utilizando a entrada fictícia.
    await _model.executeAsync(dummyInput)

    // Libera a memória utilizada pelo tensor fictício.
    tf.dispose(dummyInput)

    /*
     * AVISO PARA A APLICAÇÃO PRINCIPAL
     *
     * postMessage() envia uma mensagem do Web Worker
     * para a thread principal.
     *
     * O tipo model-loaded informa que o modelo terminou de carregar
     * e está pronto para receber imagens.
     */
    postMessage({ type: 'model-loaded' })

}


/**
 * Pré-processa a imagem para o formato aceito pelo YOLO:
 * - tf.browser.fromPixels(): converte ImageBitmap/ImageData para tensor [H, W, 3]
 * - tf.image.resizeBilinear(): redimensiona para [INPUT_DIM, INPUT_DIM]
 * - .div(255): normaliza os valores para [0, 1]
 * - .expandDims(0): adiciona dimensão batch [1, H, W, 3]
 *
 * Uso de tf.tidy():
 * - Garante que tensores temporários serão descartados automaticamente,
 *   evitando vazamento de memória.
 *
 * COMPLEMENTO:
 *
 * O pré-processamento é uma etapa fundamental em Machine Learning.
 * A imagem original precisa ser transformada para seguir exatamente
 * o formato que foi utilizado durante o treinamento do modelo.
 *
 * H = altura da imagem.
 * W = largura da imagem.
 * 3 = canais de cores RGB.
 *
 * Batch = quantidade de imagens processadas simultaneamente.
 * Neste caso, batch = 1.
 */
function preprocessImage(input) {

    /*
     * tf.tidy() gerencia a memória dos tensores criados dentro
     * de sua função.
     *
     * Ele libera automaticamente os tensores intermediários
     * que não são retornados.
     */
    return tf.tidy(() => {

        /*
         * CONVERSÃO DA IMAGEM EM TENSOR
         *
         * fromPixels() transforma a imagem recebida em uma estrutura
         * numérica que o TensorFlow consegue processar.
         *
         * Uma imagem deixa de ser apenas uma representação visual
         * e passa a ser uma matriz de números.
         */
        const image = tf.browser.fromPixels(input)

        /*
         * REDIMENSIONAMENTO E NORMALIZAÇÃO
         *
         * resizeBilinear(): ajusta a imagem para 640x640.
         *
         * div(255): converte os valores dos pixels, originalmente
         * entre 0 e 255, para valores entre 0 e 1.
         *
         * expandDims(0): adiciona a dimensão do lote (batch).
         *
         * Resultado esperado:
         * [1, 640, 640, 3]
         */
        return tf.image
            .resizeBilinear(image, [INPUT_MODEL_DIMENTIONS, INPUT_MODEL_DIMENTIONS])
            .div(255)
            .expandDims(0)
    })
}


/*
 * EXECUÇÃO DA INFERÊNCIA
 *
 * Inferência é o processo de utilizar um modelo já treinado
 * para realizar previsões sobre novos dados.
 *
 * Neste caso, a entrada é uma imagem e a saída contém
 * informações sobre os objetos identificados pelo YOLO.
 */
async function runInference(tensor) {

    /*
     * EXECUÇÃO DO MODELO
     *
     * executeAsync() executa o modelo e retorna seus resultados.
     *
     * É assíncrono porque o processamento pode envolver operações
     * computacionais demoradas.
     */
    const output = await _model.executeAsync(tensor)

    /*
     * LIBERAÇÃO DE MEMÓRIA
     *
     * O tensor de entrada não será mais necessário depois da inferência.
     * Por isso, sua memória é liberada.
     */
    tf.dispose(tensor)

    // Assume que as 3 primeiras saídas são:
    // caixas (boxes), pontuações (scores) e classes

    /*
     * SEPARAÇÃO DAS SAÍDAS
     *
     * O modelo retorna diferentes tensores com os resultados.
     *
     * boxes: coordenadas dos objetos detectados.
     *
     * scores: nível de confiança de cada detecção.
     *
     * classes: identificadores numéricos das classes detectadas.
     *
     * ATENÇÃO:
     * Essa organização depende do formato de saída específico
     * do modelo YOLO exportado.
     */
    const [boxes, scores, classes] = output.slice(0, 3)

    /*
     * CONVERSÃO DOS TENSORES EM DADOS JAVASCRIPT
     *
     * .data() permite acessar os valores numéricos armazenados
     * dentro de cada tensor.
     *
     * Promise.all() executa as três conversões em paralelo,
     * aguardando que todas sejam concluídas.
     *
     * Os resultados serão armazenados em estruturas semelhantes
     * a TypedArrays.
     */
    const [boxesData, scoresData, classesData] = await Promise.all(
        [
            boxes.data(),
            scores.data(),
            classes.data(),
        ]
    )

    /*
     * DESCARTE DOS TENSORES
     *
     * Depois de converter os resultados para dados JavaScript,
     * os tensores originais não são mais necessários.
     *
     * dispose() libera a memória ocupada por eles.
     *
     * Isso é importante porque modelos de IA podem consumir
     * bastante memória durante a execução.
     */
    output.forEach(t => t.dispose())

    /*
     * RETORNO DOS RESULTADOS
     *
     * Retornamos os dados em um objeto para facilitar
     * sua utilização nas próximas etapas.
     */
    return {
        boxes: boxesData,
        scores: scoresData,
        classes: classesData
    }
}


/*
 * PROCESSAMENTO DAS PREVISÕES
 *
 * Esta função interpreta os resultados produzidos pelo modelo.
 *
 * Seu objetivo é:
 * 1. Verificar a confiança das detecções.
 * 2. Filtrar somente a classe desejada (kite).
 * 3. Converter as coordenadas para o tamanho da imagem original.
 * 4. Calcular o centro de cada objeto detectado.
 *
 * function* cria uma função geradora (Generator).
 *
 * Diferentemente de uma função tradicional, ela pode entregar
 * resultados individualmente utilizando yield.
 */
function* processPrediction({boxes, scores, classes}, width, height){

    /*
     * PERCORRENDO AS DETECÇÕES
     *
     * scores.length informa quantas pontuações de detecção existem.
     *
     * Cada posição representa uma possível detecção realizada
     * pelo modelo.
     */
    for(let index = 0; index < scores.length; index ++){

        /*
         * FILTRO DE CONFIANÇA (THRESHOLD)
         *
         * Se a confiança for menor que 0.4 (40%), a detecção
         * será descartada.
         *
         * continue interrompe a iteração atual e passa
         * para a próxima detecção.
         */
        if(scores[index] < CLASS_THRESHOLD) continue


        /*
         * IDENTIFICAÇÃO DA CLASSE
         *
         * classes[index] contém o identificador numérico da classe.
         *
         * _labels transforma esse identificador no nome correspondente.
         *
         * Exemplo:
         * Se classes[index] = 2,
         * _labels[2] poderá retornar "kite".
         */
        const label = _labels[classes[index]]

        /*
         * FILTRO POR TIPO DE OBJETO
         *
         * Aqui queremos identificar somente pipas (kite).
         *
         * Se o modelo detectar outro objeto, como uma pessoa ou carro,
         * a detecção será ignorada.
         */
        if(label != 'kite') continue


        /*
         * EXTRAÇÃO DAS COORDENADAS
         *
         * Cada caixa delimitadora (bounding box) possui quatro valores:
         *
         * x1 = coordenada horizontal inicial.
         * y1 = coordenada vertical inicial.
         * x2 = coordenada horizontal final.
         * y2 = coordenada vertical final.
         *
         * O slice() extrai os quatro valores correspondentes
         * à detecção atual.
         */
        let [x1, y1, x2, y2] = boxes.slice(index * 4, (index + 1) * 4)


        /*
         * CONVERSÃO DAS COORDENADAS
         *
         * As coordenadas retornadas pelo modelo estão normalizadas,
         * considerando valores relativos à imagem.
         *
         * Multiplicamos pela largura e pela altura originais
         * para obter posições em pixels.
         *
         * Exemplo:
         * Se x1 = 0.5 e width = 640,
         * a posição horizontal será 320 pixels.
         */
        x1 *= width
        x2 *= width
        y1 *= height
        y2 *= height


        /*
         * CÁLCULO DAS DIMENSÕES DA CAIXA
         *
         * boxWidth: largura da caixa delimitadora.
         *
         * boxHeight: altura da caixa delimitadora.
         *
         * A diferença entre as coordenadas finais e iniciais
         * permite descobrir o tamanho do objeto detectado.
         */
        const boxWidth = x2 - x1
        const boxHeight = y2 - y1


        /*
         * CÁLCULO DO CENTRO DO OBJETO
         *
         * Para encontrar o centro da bounding box,
         * somamos metade da largura e metade da altura
         * às coordenadas iniciais.
         *
         * centerX = posição horizontal central.
         * centerY = posição vertical central.
         *
         * Essas coordenadas podem ser utilizadas posteriormente
         * para posicionar elementos visuais sobre a imagem.
         */
        const centerX = x1 + boxWidth / 2
        const centerY = y1 + boxHeight / 2


        /*
         * ENTREGA DA PREVISÃO
         *
         * yield entrega um resultado por vez, sem encerrar
         * definitivamente a função geradora.
         *
         * x e y representam o centro do objeto detectado.
         *
         * score representa a confiança da detecção em porcentagem.
         *
         * toFixed(2) limita a representação a duas casas decimais.
         *
         * Exemplo:
         * 0.9567 * 100 = "95.67"
         */
        yield {
            x: centerX,
            y: centerY,
            score: (scores[index] * 100).toFixed(2)
        }

    }

}


/*
 * INICIALIZAÇÃO DO MODELO
 *
 * A função é chamada assim que o arquivo do Web Worker é carregado.
 *
 * Isso inicia o carregamento do TensorFlow.js, das classes
 * e do modelo YOLOv5.
 *
 * Como a função é assíncrona, a aplicação continua funcionando
 * enquanto os arquivos são carregados.
 */
loadModelAndLabels()


/*
 * RECEBIMENTO DE MENSAGENS
 *
 * self.onmessage define o que o Web Worker deverá fazer
 * quando receber uma mensagem da aplicação principal.
 *
 * O parâmetro data contém as informações enviadas pela aplicação.
 *
 * Neste projeto, esperamos receber uma mensagem do tipo "predict"
 * contendo a imagem que deverá ser analisada.
 */
self.onmessage = async ({ data }) => {

    /*
     * VALIDAÇÃO DO TIPO DE MENSAGEM
     *
     * O Worker só deve processar mensagens do tipo predict.
     *
     * Se receber outro tipo de mensagem, encerra o processamento.
     */
    if (data.type !== 'predict') return


    /*
     * VERIFICAÇÃO DO CARREGAMENTO DO MODELO
     *
     * Se o modelo ainda não estiver carregado,
     * não será possível realizar a inferência.
     *
     * Nesse caso, a execução é interrompida.
     */
    if (!_model) return


    /*
     * PRÉ-PROCESSAMENTO DA IMAGEM
     *
     * preprocessImage() transforma a imagem recebida
     * em um tensor compatível com o YOLOv5.
     *
     * Esse tensor será utilizado como entrada do modelo.
     */
    const input = preprocessImage(data.image)


    /*
     * DIMENSÕES DA IMAGEM ORIGINAL
     *
     * Extraímos a largura e a altura da imagem recebida.
     *
     * Essas dimensões serão utilizadas posteriormente
     * para converter as coordenadas das detecções
     * para o tamanho original da imagem.
     */
    const { width, height } = data.image


    /*
     * EXECUÇÃO DA INFERÊNCIA
     *
     * runInference() envia o tensor para o modelo YOLOv5
     * e retorna as caixas, pontuações e classes detectadas.
     */
    const inferenceResults = await runInference(input)


    /*
     * PROCESSAMENTO DOS RESULTADOS
     *
     * processPrediction() percorre as detecções,
     * aplica os filtros e retorna somente os objetos
     * que atendem aos critérios definidos.
     *
     * for...of consegue percorrer os resultados de um Generator.
     */
    for (const prediction of processPrediction(inferenceResults, width, height)){

        /*
         * ENVIO DAS PREVISÕES PARA A APLICAÇÃO PRINCIPAL
         *
         * postMessage() permite que o Worker envie informações
         * para a thread principal.
         *
         * type: identifica que a mensagem contém uma previsão.
         *
         * ...prediction: espalha as propriedades do objeto,
         * neste caso x, y e score.
         *
         * A aplicação principal poderá receber esses dados
         * e desenhar a localização do objeto na imagem.
         */
        postMessage({
            type: 'prediction',
            ...prediction
        });

    }

};


/*
 * MENSAGEM DE INICIALIZAÇÃO
 *
 * console.log() registra uma mensagem no console do navegador.
 *
 * É útil para confirmar que o arquivo do Web Worker foi carregado.
 *
 * ATENÇÃO:
 * Essa mensagem indica que o Worker foi inicializado,
 * mas não garante que o modelo já terminou de carregar.
 */
console.log('🧠 YOLOv5n Web Worker initialized');
