// Importa o TensorFlow.js a partir de uma CDN.
// Ele fornece as ferramentas para criar, treinar e executar a rede neural.
import 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';

// Importa os nomes dos eventos utilizados na comunicação entre a aplicação
// principal e este Web Worker.
import { workerEvents } from '../events/constants.js';

// Estes imports estão comentados porque não são utilizados neste código.
//import { activation } from '@tensorflow/tfjs-layers/dist/exports_layers.js';
//import { callbacks, Optimizer } from '@tensorflow/tfjs';

// NOVO: Um Web Worker executa tarefas em segundo plano, separadamente
// da interface, evitando que o treinamento da rede neural trave a página.
console.log('Model training worker initialized');

// NOVO: Verifica se o TensorFlow.js está disponível neste ambiente.
console.log('TensorFlow disponível:', typeof tf);

// NOVO: Guarda os dados preparados para o treinamento e para as recomendações.
// O underline no início é uma convenção para indicar uma variável interna.
let _globalCtx = {};

// NOVO: Armazena o modelo treinado. Começa como null porque ainda não existe
// uma rede neural pronta para fazer previsões.
let _model = null;

// NOVO: Define a importância de cada característica na representação dos produtos.
// Quanto maior o peso, maior a influência daquele atributo no vetor de entrada.
const WEIGHTS = {
    category: 0.4,
    color: 0.3,
    price: 0.2,
    age: 0.1
};

//normalizar valores contínuos (preço, idade) para o intervalo [0, 1]
//por quê? mantém todos os atributos equilibrados, evitando que um deles domine o treinamento
//fórmula: (valor - mín) / (máx - mín)
//exemplo: preço=129,99, preçoMín=39,99, preçoMáx=199,99 -> 0,56

// NOVO: Recebe um valor e seus limites mínimo e máximo.
// A normalização transforma o valor para uma escala entre 0 e 1.
// O || 1 evita uma divisão por zero quando min e max são iguais.
const normalize = (value, min, max) => (value - min) / ((max - min) || 1);

//normalizar os dados de entrada para o modelo

// NOVO: Prepara um contexto com informações gerais dos produtos e usuários.
// Esse contexto será utilizado para transformar os dados em números.
function makeContext(products, users) {

    //2. Extraindo as idades e os preços

    // NOVO: Cria uma lista apenas com as idades dos usuários.
    const ages = users.map(u => u.age);

    // NOVO: Cria uma lista apenas com os preços dos produtos.
    const prices = products.map(p => p.price);

    //3. Encontrando a menor e a maior idade

    // NOVO: Math.min e Math.max encontram os limites das idades.
    // O operador ... espalha os valores do array como argumentos da função.
    const minAge = Math.min(...ages);
    const maxAge = Math.max(...ages);

    //4. Encontrando o menor e o maior preço

    // NOVO: Encontra os limites dos preços dos produtos.
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);

    //5. Identificando as cores e categorias

    // NOVO: Set elimina valores repetidos.
    // Assim, cada cor e categoria aparece apenas uma vez na lista.
    const colors = [...new Set(products.map(p => p.color))];
    const categories = [...new Set(products.map(p => p.category))];

    //6. Criando índices numéricos para as cores

    // NOVO: A rede neural trabalha com números, não com textos como "azul".
    // Aqui, cada cor recebe um índice numérico.
    const colorsIndex = Object.fromEntries(
        colors.map((color, index) => {
            return [color, index]
        })
    );

    //7. Criando índices numéricos para as categorias

    // NOVO: Faz o mesmo processo para as categorias.
    // Exemplo: roupas = 0, eletrônicos = 1, livros = 2.
    const categoriesIndex = Object.fromEntries(
        categories.map((category, index) => {
            return [category, index]
        })
    );

    // computar a media de idades dos comprados por produtos
    // (ajuda a personalizar)

    //8. Calculando a média das idades

    // NOVO: Calcula um valor central entre a menor e a maior idade.
    // Ele será usado como alternativa caso um produto não tenha compradores.
    const midAge = (minAge + maxAge) / 2;

    //9. Criando os acumuladores

    // NOVO: ageSums guardará a soma das idades dos compradores de cada produto.
    const ageSums = {};

    // NOVO: ageCounts guardará quantas pessoas compraram cada produto.
    const ageCounts = {};

    //10. Percorrendo os usuários e suas compras

    //Ela faz o seguinte:
    //1. Consulta se já existe uma soma de idades para aquele produto.
    //2. Se existir, utiliza o valor existente.
    //3. Se não existir, começa com zero.
    //4. Adiciona a idade do usuário.

    // NOVO: Percorre cada usuário e, dentro dele, cada produto comprado.
    users.forEach(user => {
        user.purchases.forEach(p => {

            // NOVO: Soma a idade do comprador ao total daquele produto.
            // p.name é utilizado como identificador do produto.
            ageSums[p.name] = (ageSums[p.name] || 0) + user.age;

            //Cada vez que alguém compra determinado produto, incrementamos seu contador.

            // NOVO: Conta quantas compras daquele produto foram registradas.
            ageCounts[p.name] = (ageCounts[p.name] || 0) + 1;
        });
    });

    //11. Calculando a idade média dos compradores

    // NOVO: Cria um objeto com a idade média normalizada de cada produto.
    const productAvgAgeNorm = Object.fromEntries(
        products.map(product => {

            // NOVO: Se houver compradores, calcula a média real das idades.
            // Caso contrário, utiliza midAge como valor alternativo.
            const avg = ageCounts[product.name]
                ? ageSums[product.name] / ageCounts[product.name]
                : midAge;

            // NOVO: Normaliza a média para manter a mesma escala dos outros dados.
            // O resultado será armazenado usando o nome do produto como chave.
            return [product.name, normalize(avg, minAge, maxAge)];
        })
    );

    //12. Retornando o contexto

    // NOVO: Retorna todas as informações calculadas.
    // As outras funções recebem esse objeto para não precisarem recalcular tudo.
    return {
        products,
        users,
        colorsIndex,
        categoriesIndex,
        productAvgAgeNorm,
        minAge,
        maxAge,
        minPrice,
        maxPrice,
        numCategories: categories.length,
        numColors: colors.length,

        // NOVO: Calcula quantas características existirão no vetor de cada produto:
        // 1 idade + 1 preço + quantidade de categorias + quantidade de cores.
        // O nome "dimentions" foi mantido para não alterar o código original.
        dimentions: 2 + categories.length + colors.length, // idade + preço + categoria + cor
    }
}

// NOVO: Cria uma representação numérica do tipo one-hot.
// Exemplo: índice 1 em uma lista de 3 categorias gera [0, 1, 0].
// O peso é multiplicado pelo vetor para controlar a importância do atributo.
const oneHotWeighted = (index, length, weight) =>
    tf.oneHot(index, length).cast('float32').mul(weight);

// NOVO: Transforma as características de um produto em um vetor numérico.
// Esse vetor será utilizado como entrada da rede neural.
function encodeProduct(product, context) {

    //normalizando dados para ficar de 0 a 1
    //aplicar o peso na recomendacao

    // NOVO: Normaliza o preço e aplica seu peso.
    // tensor1d cria um tensor de uma dimensão com esse valor.
    const price = tf.tensor1d([
        normalize(product.price, context.minPrice, context.maxPrice) * WEIGHTS.price
    ]);

    // NOVO: Obtém a idade média normalizada dos compradores do produto.
    // O ?? 0.5 usa 0.5 caso o valor não exista.
    const age = tf.tensor1d([
        (context.productAvgAgeNorm[product.name] ?? 0.5) * WEIGHTS.age
    ]);

    // NOVO: Converte a categoria em um vetor one-hot ponderado.
    // O índice vem do mapa categoriesIndex criado no makeContext.
    const category = oneHotWeighted(
        context.categoriesIndex[product.category],
        context.numCategories,
        WEIGHTS.category
    );

    // NOVO: Converte a cor em um vetor one-hot ponderado.
    const color = oneHotWeighted(
        context.colorsIndex[product.color],
        context.numColors,
        WEIGHTS.color
    );

    // NOVO: Junta preço, idade, categoria e cor em um único vetor.
    // concat1d concatena os tensores em uma única sequência de valores.
    return tf.concat1d([price, age, category, color]);
}

// NOVO: Transforma o histórico de compras de um usuário em um vetor numérico.
function encodeUser(user, context) {

    // NOVO: Se o usuário já comprou produtos, utiliza essas compras
    // para construir uma representação baseada em suas preferências.
    if (user.purchases.length) {

        // NOVO: encodeProduct transforma cada compra em um vetor.
        // tf.stack reúne esses vetores em uma matriz.
        return tf.stack(
            user.purchases.map(
                product => encodeProduct(product, context)
            )
        )

            // NOVO: Calcula a média de cada característica entre os produtos comprados.
            // O resultado representa, de forma resumida, as preferências do usuário.
            .mean(0)

            // NOVO: Ajusta o formato do vetor para ter uma linha
            // e a quantidade de características definida no contexto.
            .reshape([
                1,
                context.dimentions
            ]);
    }

    // NOVO: Se o usuário ainda não comprou nada, não há histórico
    // para identificar suas preferências por preço, categoria ou cor.
    // Nesse caso, o código utiliza a idade e preenche o restante com zeros.
    return tf.concat1d(
        [
            tf.zeros([1]), //preco ignorado

            // NOVO: A idade do usuário é normalizada e recebe seu peso.
            tf.tensor1d([
                normalize(user.age, context.minAge, context.maxAge)
                * WEIGHTS.age
            ]),

            tf.zeros([context.numCategories]), // categoria ignorada
            tf.zeros([context.numColors]), // cores ignorada
        ]
    ).reshape([1, context.dimentions]);
}

// NOVO: Prepara os exemplos que serão utilizados para treinar a rede neural.
// xs contém as entradas e ys contém as respostas esperadas.
function createTrainingData(context) {

    // NOVO: Arrays JavaScript que armazenarão os dados de treinamento.
    const inputs = [];
    const labels = [];

    // NOVO: Considera apenas usuários que possuem pelo menos uma compra.
    // Usuários sem compras não entram nesta etapa do treinamento.
    context.users
        .filter(u => u.purchases.length)
        .forEach(user => {

            // NOVO: Transforma o usuário em um vetor e converte o tensor
            // para um array de valores JavaScript com dataSync().
            const userVector = encodeUser(user, context).dataSync();

            // NOVO: Compara cada usuário com todos os produtos disponíveis.
            context.products.forEach(product => {

                // NOVO: Transforma o produto em um vetor numérico.
                const productVector = encodeProduct(product, context).dataSync();

                // NOVO: Cria o rótulo (label) que ensina o modelo.
                // 1 significa que o usuário comprou o produto.
                // 0 significa que não existe compra registrada desse produto.
                const label = user.purchases.some(
                    purchase => purchase.name === product.name
                ) ? 1 : 0;

                //combinar user + product

                // NOVO: Junta as características do usuário e do produto.
                // Essa combinação será a entrada que a rede neural analisará.
                inputs.push([...userVector, ...productVector]);

                // NOVO: Guarda a resposta esperada para essa combinação.
                labels.push(label);
            });
        });

    // NOVO: Converte os arrays JavaScript em tensores do TensorFlow.js.
    return {
        xs: tf.tensor2d(inputs),

        // NOVO: Cada label será uma linha com uma coluna.
        // O formato [quantidade de exemplos, 1] é compatível com a saída do modelo.
        ys: tf.tensor2d(labels, [labels.length, 1]),

        // NOVO: O vetor de entrada contém as características do usuário
        // mais as características do produto. Por isso, multiplicamos por 2.
        inputDimention: context.dimentions * 2

        //o tamanho = userVector + productVector
    };
}

// NOVO: Cria a rede neural, configura seu processo de aprendizagem
// e treina o modelo utilizando os dados preparados anteriormente.
async function configureNeuralNetAndTrain(trainData) {

    // NOVO: Cria um modelo sequencial.
    // Nesse tipo de modelo, as camadas são organizadas uma após a outra.
    const model = tf.sequential();

    // NOVO: Primeira camada oculta da rede neural.
    // inputShape informa o tamanho dos dados recebidos.
    // units define 128 neurônios.
    // ReLU é a função de ativação utilizada nessa camada.
    model.add(
        tf.layers.dense({
            inputShape: [trainData.inputDimention],
            units: 128,
            activation: 'relu',
        })
    );

    // NOVO: Segunda camada oculta, com 64 neurônios.
    // Ela recebe os resultados da camada anterior.
    model.add(
        tf.layers.dense({
            units: 64,
            activation: 'relu',
        })
    );

    // NOVO: Terceira camada oculta, com 32 neurônios.
    model.add(
        tf.layers.dense({
            units: 32,
            activation: 'relu',
        })
    );

    // NOVO: Camada de saída com um único neurônio.
    // Sigmoid gera um resultado entre 0 e 1, interpretado aqui como uma pontuação.
    model.add(
        tf.layers.dense({
            units: 1,
            activation: 'sigmoid'
        })
    );

    // NOVO: Configura como a rede neural aprenderá.
    model.compile({

        // NOVO: Adam ajusta os pesos da rede durante o treinamento.
        // 0.01 é a taxa de aprendizagem (learning rate).
        optimizer: tf.train.adam(0.01),

        // NOVO: binaryCrossentropy é uma função de perda adequada
        // para problemas de classificação binária (rótulos 0 e 1).
        loss: 'binaryCrossentropy',

        // NOVO: accuracy mede a proporção de previsões classificadas corretamente.
        metrics: ['accuracy']
    });

    // NOVO: Inicia o treinamento e aguarda sua conclusão.
    // epochs define quantas vezes o modelo percorrerá os dados.
    // batchSize define quantos exemplos serão processados por lote.
    // shuffle mistura os exemplos antes das épocas de treinamento.
    await model.fit(trainData.xs, trainData.ys, {
        epochs: 100,
        batchSize: 32,
        shuffle: true,

        // NOVO: Callback executado ao final de cada época.
        // Ele envia informações do treinamento para a aplicação principal.
        callbacks: {
            onEpochEnd: (epoch, logs) => {

                // NOVO: postMessage permite que o Worker envie dados
                // para a página que o criou.
                postMessage({
                    type: workerEvents.trainingLog,
                    epoch: epoch,
                    loss: logs.loss,
                    accuracy: logs.acc
                });
            }
        }
    });

    // NOVO: Devolve o modelo treinado para que ele possa ser armazenado
    // e utilizado posteriormente na função recommend.
    return model;
}

// NOVO: Coordena todo o processo de treinamento.
// Recebe os usuários, carrega os produtos, prepara os dados e treina o modelo.
async function trainModel({ users }) {

    // NOVO: Exibe no console os usuários recebidos pelo Worker.
    console.log('Training model with users:', users);
    console.log('Usuários recebidos:', users);

    // NOVO: Informa à aplicação principal que o processo chegou a 50%.
    // Esse valor é uma atualização manual, não uma medição exata do treinamento.
    postMessage({
        type: workerEvents.progressUpdate,
        progress: { progress: 50 }
    });

    // NOVO: Busca o arquivo JSON com os produtos.
    // O primeiro await espera a resposta do fetch.
    // O segundo espera a conversão da resposta para JSON.
    const products = await (await fetch('/data/products.json')).json();

    // NOVO: Monta o contexto com os dados de produtos e usuários.
    const context = makeContext(products, users);

    // NOVO: Cria um vetor para cada produto e guarda também seus dados originais.
    context.productVectors = products.map(product => {
        return {
            name: product.name,

            // NOVO: O spread (...) copia as propriedades do produto para meta.
            meta: { ...product },

            // NOVO: Guarda a representação numérica do produto.
            // dataSync converte o tensor em valores que podem ser armazenados.
            vector: encodeProduct(product, context).dataSync()
        };
    });

    // NOVO: Salva o contexto globalmente para que recommend possa utilizá-lo.
    _globalCtx = context;

    // NOVO: Prepara os exemplos de treinamento.
    const traindata = createTrainingData(context);

    // NOVO: Treina o modelo e guarda o resultado em _model.
    // O await garante que a recomendação só será feita após o treinamento.
    _model = await configureNeuralNetAndTrain(traindata);

    // NOVO: Informa que o progresso chegou a 100%.
    postMessage({
        type: workerEvents.progressUpdate,
        progress: { progress: 100 }
    });

    // NOVO: Envia um evento avisando que o treinamento terminou.
    postMessage({
        type: workerEvents.trainingComplete
    });
}

// NOVO: Utiliza o modelo treinado para calcular uma pontuação
// para cada produto, considerando as características do usuário.
function recommend(user, ctx) {

    // NOVO: Impede a recomendação se o modelo ainda não foi treinado.
    if (!_model) return;

    // NOVO: Recupera o contexto armazenado durante o treinamento.
    // O parâmetro ctx é recebido, mas não é utilizado nesta implementação.
    const context = _globalCtx;

    // NOVO: Transforma o usuário em um vetor numérico.
    const userVector = encodeUser(user, context).dataSync();

    //em aplicacoes reais:
    //armazenetodos os vetores em um banco de dados vetorial(como o postgres, Neo4j ou pincone), com extensao para vetor
    //execute _model.predict() apenas nesses produtos

    // NOVO: Percorre os vetores dos produtos e combina cada um
    // com o vetor do usuário. Assim, cria as entradas para as previsões.
    const inputs = context.productVectors.map(({ vector }) => {
        return [...userVector, ...vector];
    });

    // NOVO: Converte todas as combinações em um tensor bidimensional.
    const inputTensor = tf.tensor2d(inputs);

    // NOVO: predict executa o modelo treinado e calcula uma previsão
    // para cada combinação de usuário e produto.
    const predictions = _model.predict(inputTensor);

    // NOVO: dataSync obtém os valores previstos pelo modelo.
    const scores = predictions.dataSync();

    // NOVO: Associa cada pontuação ao produto correspondente.
    const recommendations = context.productVectors.map((item, index) => {
        return {
            // NOVO: Recupera as propriedades originais do produto.
            ...item.meta,

            name: item.name,

            // NOVO: Guarda a pontuação calculada pela rede neural.
            score: scores[index] // previsao do modelo para este produto
        };
    });

    // NOVO: Ordena os produtos da maior pontuação para a menor.
    // Dessa forma, os produtos com maior score aparecem primeiro.
    const sortedItems = recommendations.sort((a, b) => b.score - a.score);

    //console.log('will recommend for user:', user)

    // NOVO: Envia as recomendações para a aplicação principal.
    postMessage({
        type: workerEvents.recommend,
        user,
        recommendations: sortedItems
    });
}

// NOVO: Mapeia cada tipo de evento à função responsável por tratá-lo.
// Isso evita precisar de vários if/else para identificar a ação.
const handlers = {
    [workerEvents.trainModel]: trainModel,

    // NOVO: Quando recebe o evento de recomendação,
    // utiliza o usuário enviado na propriedade data.
    [workerEvents.recommend]: d => recommend(d.user, _globalCtx),
};

// NOVO: onmessage é executado quando a aplicação principal envia
// uma mensagem para este Web Worker.
self.onmessage = e => {

    // NOVO: action identifica o tipo de operação.
    // O restante dos dados da mensagem fica dentro de data.
    const { action, ...data } = e.data;

    // NOVO: Verifica se existe uma função para a ação recebida.
    // Se existir, executa essa função passando os dados da mensagem.
    if (handlers[action]) handlers[action](data);
};