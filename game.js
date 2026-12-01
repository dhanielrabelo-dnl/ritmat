// ==========================================
// RITMAT! - Lógica Principal do Jogo
// Criado por Dhaniel (Turma 8C) - Matemática
// ==========================================

// Configurações de cada nível escolhido na tela inicial
const CONFIG_NIVEIS = {
  facil: {
    simultaneas: 1,        // Quantas contas caem ao mesmo tempo
    totalContas: 10,       // Total de contas para vencer
    vidasIniciais: 10,     // Quantas vidas o jogador começa
    totalRodadas: 5,       // Dividido em 5 rodadas (2 contas por rodada)
    multiplicadorQueda: 0.5, // Cai duas vezes mais devagar no fácil
    minNumero: 0,
    maxNumero: 50
  },
  medio: {
    simultaneas: 2,
    totalContas: 20,
    vidasIniciais: 5,
    totalRodadas: 10,      // Dividido em 10 rodadas (2 contas por rodada)
    multiplicadorQueda: 1,
    minNumero: 10,
    maxNumero: 300
  },
  dificil: {
    simultaneas: 3,
    totalContas: 30,
    vidasIniciais: 3,
    totalRodadas: 10,      // Dividido em 10 rodadas (3 contas por rodada)
    multiplicadorQueda: 1,
    minNumero: 10,
    maxNumero: 1000
  }
};

// Configurações da velocidade do ritmo (batidas por minuto e velocidade de queda)
const CONFIG_VELOCIDADES = {
  lenta: {
    bpm: 75,
    velocidadeBase: 26   // Pixels por segundo que a conta cai
  },
  media: {
    bpm: 100,
    velocidadeBase: 38
  },
  rapida: {
    bpm: 125,
    velocidadeBase: 52
  }
};

// Estado atual do jogo (guarda tudo o que está acontecendo na partida)
const estado = {
  nivel: "facil",
  velocidade: "lenta",
  jogando: false,
  somAtivo: true,
  vidas: 10,
  pontos: 0,
  acertos: 0,
  contasCriadas: 0,
  totalContas: 10,
  rodadaAtual: 1,
  totalRodadas: 5,
  blocosAtivos: [],      // Lista das caixas de contas que estão na tela agora
  proximoId: 1,
  tempoInicioPartida: 0,
  ultimoTempoFrame: 0,
  acumuladorBatida: 0,
  numeroBatida: 0,
  contextoAudio: null
};

// Pegando os elementos da tela (HTML) para poder mexer neles
const telaInicio = document.getElementById("tela-inicio");
const telaJogo = document.getElementById("tela-jogo");
const telaFim = document.getElementById("tela-fim");

const valorVidas = document.getElementById("valor-vidas");
const valorRodada = document.getElementById("valor-rodada");
const valorPontos = document.getElementById("valor-pontos");

const arenaContas = document.getElementById("arena-contas");
const camadaBlocos = document.getElementById("camada-blocos");
const pulsoRitmo = document.getElementById("pulso-ritmo");
const painelFeedback = document.getElementById("painel-feedback");

const formResposta = document.getElementById("form-resposta");
const campoResposta = document.getElementById("campo-resposta");

// ==========================================
// 1. COMUNICAÇÃO COM O PORTAL ESCOLAR
// ==========================================

function avisarAlturaPortal() {
  const altura = document.documentElement.scrollHeight;
  window.parent.postMessage({ type: "vrgame:resize", height: altura }, "*");
}

// Escuta mensagens enviadas pelo portal (tema claro/escuro e tela cheia)
window.addEventListener("message", (evento) => {
  const dados = evento.data;
  if (!dados || typeof dados !== "object") return;

  if (dados.type === "vrgame:theme") {
    const tema = dados.theme === "light" ? "light" : "dark";
    document.body.setAttribute("data-theme", tema);
    atualizarIconeTema();
  }

  if (dados.type === "vrgame:fullscreen") {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
});

window.addEventListener("resize", avisarAlturaPortal);

// ==========================================
// 2. SOM DA BATIDA DE FLIPERAMA (SEM ARQUIVOS EXTERNOS)
// ==========================================

function tocarSomBatida(ehBatidaForte) {
  if (!estado.somAtivo) return;

  try {
    // Cria o sintetizador de som do próprio navegador na primeira vez
    if (!estado.contextoAudio) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      estado.contextoAudio = new AudioCtx();
    }
    if (estado.contextoAudio.state === "suspended") {
      estado.contextoAudio.resume();
    }

    const agora = estado.contextoAudio.currentTime;
    const oscilador = estado.contextoAudio.createOscillator();
    const volume = estado.contextoAudio.createGain();

    // Batida forte (tempo 1) tem som mais grave; outras batidas são mais agudas
    oscilador.type = ehBatidaForte ? "triangle" : "sine";
    oscilador.frequency.setValueAtTime(ehBatidaForte ? 130 : 260, agora);
    oscilador.frequency.exponentialRampToValueAtTime(55, agora + 0.09);

    volume.gain.setValueAtTime(0.18, agora);
    volume.gain.exponentialRampToValueAtTime(0.001, agora + 0.09);

    oscilador.connect(volume);
    volume.connect(estado.contextoAudio.destination);

    oscilador.start(agora);
    oscilador.stop(agora + 0.1);
  } catch (erro) {
    // Ignora caso o navegador bloqueie o som
  }
}

function tocarSomEfeito(tipo) {
  if (!estado.somAtivo || !estado.contextoAudio) return;

  try {
    const agora = estado.contextoAudio.currentTime;
    const oscilador = estado.contextoAudio.createOscillator();
    const volume = estado.contextoAudio.createGain();

    if (tipo === "acerto") {
      oscilador.type = "square";
      oscilador.frequency.setValueAtTime(520, agora);
      oscilador.frequency.setValueAtTime(780, agora + 0.06);
    } else {
      oscilador.type = "sawtooth";
      oscilador.frequency.setValueAtTime(180, agora);
      oscilador.frequency.linearRampToValueAtTime(90, agora + 0.18);
    }

    volume.gain.setValueAtTime(0.12, agora);
    volume.gain.exponentialRampToValueAtTime(0.001, agora + 0.2);

    oscilador.connect(volume);
    volume.connect(estado.contextoAudio.destination);

    oscilador.start(agora);
    oscilador.stop(agora + 0.2);
  } catch (erro) {
    // Ignora caso o navegador bloqueie o som
  }
}

// ==========================================
// 3. GERADOR DE CONTAS MATEMÁTICAS
// ==========================================

function numeroAleatorio(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Cria uma conta respeitando a faixa de números de cada nível e subindo aos poucos
function gerarContaMatematica() {
  const configNivel = CONFIG_NIVEIS[estado.nivel];
  const min = configNivel.minNumero;
  const max = configNivel.maxNumero;

  // Faz o teto crescer gradualmente da metade até o máximo ao longo das rodadas
  const progresso = estado.rodadaAtual / estado.totalRodadas;
  const tetoAtual = Math.max(min + 5, Math.round(min + (max - min) * (0.4 + 0.6 * progresso)));

  const operacoes = ["+", "-", "*", "/"];
  const operacao = operacoes[numeroAleatorio(0, operacoes.length - 1)];

  let a = 1;
  let b = 1;
  let resultado = 2;
  let textoConta = "";
  let explicacao = "";

  if (operacao === "+") {
    a = numeroAleatorio(min, tetoAtual);
    b = numeroAleatorio(min, tetoAtual);
    resultado = a + b;
    textoConta = `${a} + ${b}`;
    explicacao = `Somando ${a} com ${b}, chegamos a ${resultado}.`;
  } else if (operacao === "-") {
    a = numeroAleatorio(min, tetoAtual);
    b = numeroAleatorio(min, a); // Garante que o resultado nunca seja negativo
    resultado = a - b;
    textoConta = `${a} - ${b}`;
    explicacao = `Tirando ${b} de ${a}, sobram ${resultado}.`;
  } else if (operacao === "*") {
    // Mantém os dois números e o produto dentro da faixa do nível
    const minFator = Math.max(2, min);
    const maxFator = Math.max(minFator + 2, Math.floor(Math.sqrt(tetoAtual)));
    a = numeroAleatorio(minFator, maxFator);
    b = numeroAleatorio(2, Math.max(2, Math.floor(tetoAtual / a)));
    resultado = a * b;
    textoConta = `${a} × ${b}`;
    explicacao = `${a} vezes ${b} é igual a ${resultado}.`;
  } else {
    // Cria a divisão a partir da multiplicação para dar sempre conta exata dentro da faixa
    const minDivisor = Math.max(2, min);
    const maxDivisor = Math.max(minDivisor + 2, Math.floor(Math.sqrt(tetoAtual)));
    b = numeroAleatorio(minDivisor, maxDivisor);
    const maxQuociente = Math.max(2, Math.floor(tetoAtual / b));
    const minQuociente = Math.min(maxQuociente, Math.max(1, Math.ceil(min / b)));
    resultado = numeroAleatorio(minQuociente, maxQuociente);
    a = b * resultado;
    textoConta = `${a} ÷ ${b}`;
    explicacao = `${a} dividido por ${b} dá ${resultado} (pois ${b} × ${resultado} = ${a}).`;
  }

  return {
    texto: textoConta,
    resposta: resultado,
    explicacao: explicacao
  };
}

// ==========================================
// 4. CONTROLE DAS CAIXAS QUE CAEM NA ARENA
// ==========================================

function escolherFaixaLivre() {
  const faixasOcupadas = estado.blocosAtivos
    .filter((b) => b.y < 90)
    .map((b) => b.faixa);

  const todasFaixas = [0, 1, 2];
  const livres = todasFaixas.filter((f) => !faixasOcupadas.includes(f));

  if (livres.length > 0) {
    return livres[numeroAleatorio(0, livres.length - 1)];
  }
  return numeroAleatorio(0, 2);
}

function criarNovaCaixaConta() {
  const configNivel = CONFIG_NIVEIS[estado.nivel];

  // Só cria se ainda não atingiu o total de contas da partida
  // e se há espaço para mais contas simultâneas
  if (
    estado.contasCriadas >= configNivel.totalContas ||
    estado.blocosAtivos.length >= configNivel.simultaneas
  ) {
    return;
  }

  const conta = gerarContaMatematica();
  const faixa = escolherFaixaLivre();
  const posicoesFaixa = ["18%", "50%", "82%"];

  const elemento = document.createElement("div");
  elemento.className = "bloco-conta";
  elemento.textContent = conta.texto;
  elemento.style.left = posicoesFaixa[faixa];
  elemento.style.top = "0px";

  camadaBlocos.appendChild(elemento);

  estado.contasCriadas += 1;

  // Atualiza a rodada conforme as contas vão aparecendo
  const contasPorRodada = configNivel.totalContas / configNivel.totalRodadas;
  estado.rodadaAtual = Math.min(
    configNivel.totalRodadas,
    Math.ceil(estado.contasCriadas / contasPorRodada)
  );
  atualizarPlacar();

  estado.blocosAtivos.push({
    id: estado.proximoId++,
    faixa: faixa,
    y: 0,
    texto: conta.texto,
    resposta: conta.resposta,
    explicacao: conta.explicacao,
    elemento: elemento
  });
}

function removerBloco(idBloco) {
  const indice = estado.blocosAtivos.findIndex((b) => b.id === idBloco);
  if (indice !== -1) {
    const bloco = estado.blocosAtivos[indice];
    bloco.elemento.remove();
    estado.blocosAtivos.splice(indice, 1);
  }
}

function mostrarFeedback(texto, tipo) {
  painelFeedback.textContent = texto;
  painelFeedback.className = `painel-feedback ${tipo}`;
}

function atualizarPlacar() {
  valorVidas.textContent = estado.vidas;
  valorRodada.textContent = `${estado.rodadaAtual}/${estado.totalRodadas}`;
  valorPontos.textContent = estado.pontos;
}

// ==========================================
// 5. VERIFICAÇÃO DE RESPOSTA DO JOGADOR
// ==========================================

function verificarRespostaDigitada() {
  if (!estado.jogando) return;

  const textoDigitado = campoResposta.value.trim();
  if (textoDigitado === "") return;

  const numeroDigitado = Number(textoDigitado);
  campoResposta.value = "";
  campoResposta.focus();

  // Procura se alguma conta na tela tem essa resposta (prioriza a que está mais perto do chão)
  const blocosOrdenados = [...estado.blocosAtivos].sort((a, b) => b.y - a.y);
  const blocoAcertado = blocosOrdenados.find((b) => b.resposta === numeroDigitado);

  if (blocoAcertado) {
    // Acertou!
    tocarSomEfeito("acerto");
    estado.acertos += 1;
    estado.pontos += 100;
    mostrarFeedback(`Boa! ${blocoAcertado.texto} = ${blocoAcertado.resposta}. ${blocoAcertado.explicacao}`, "acerto");
    removerBloco(blocoAcertado.id);
    atualizarPlacar();

    // Verifica se já resolveu todas as contas
    if (estado.acertos >= estado.totalContas) {
      finalizarJogo(true);
      return;
    }

    // Já coloca a próxima conta para manter o ritmo
    criarNovaCaixaConta();
  } else {
    // Errou!
    tocarSomEfeito("erro");
    estado.vidas -= 1;
    atualizarPlacar();

    const contaMaisProxima = blocosOrdenados[0];
    const dica = contaMaisProxima
      ? `Dica: olhe para ${contaMaisProxima.texto}.`
      : "Tente calcular com calma!";

    mostrarFeedback(`Ops! ${numeroDigitado} não bate com nenhuma conta na tela. (-1 vida) ${dica}`, "erro");

    if (estado.vidas <= 0) {
      finalizarJogo(false);
    }
  }
}

// ==========================================
// 6. LOOP PRINCIPAL DA ANIMAÇÃO E DO RITMO
// ==========================================

function cicloDoJogo(tempoAtual) {
  if (!estado.jogando) return;

  const deltaSegundos = (tempoAtual - estado.ultimoTempoFrame) / 1000;
  estado.ultimoTempoFrame = tempoAtual;

  const configNivel = CONFIG_NIVEIS[estado.nivel];
  const configVel = CONFIG_VELOCIDADES[estado.velocidade];
  const intervaloBatida = 60 / configVel.bpm;

  // Controla a batida musical e visual
  estado.acumuladorBatida += deltaSegundos;
  const progressoBatida = Math.min(1, estado.acumuladorBatida / intervaloBatida);
  pulsoRitmo.style.transform = `scaleX(${1 - progressoBatida})`;

  if (estado.acumuladorBatida >= intervaloBatida) {
    estado.acumuladorBatida -= intervaloBatida;
    estado.numeroBatida = (estado.numeroBatida + 1) % 4;

    const ehBatidaForte = estado.numeroBatida === 0;
    tocarSomBatida(ehBatidaForte);

    // Faz as caixas pulsarem no ritmo da batida
    estado.blocosAtivos.forEach((b) => {
      b.elemento.classList.add("batida-ativa");
      setTimeout(() => b.elemento.classList.remove("batida-ativa"), 120);
    });

    // Garante que haja contas suficientes caindo conforme o nível
    criarNovaCaixaConta();
  }

  // Aumenta levemente a velocidade conforme as rodadas avançam e aplica o ajuste do nível Fácil
  const bonusVelocidadeRodada = (estado.rodadaAtual - 1) * 2.2;
  const velocidadeAtual = (configVel.velocidadeBase + bonusVelocidadeRodada) * configNivel.multiplicadorQueda;

  // Limite onde fica a linha vermelha no fundo da arena
  const alturaLimite = arenaContas.clientHeight - 66;

  // Move cada caixa para baixo
  for (let i = estado.blocosAtivos.length - 1; i >= 0; i--) {
    const bloco = estado.blocosAtivos[i];
    bloco.y += velocidadeAtual * deltaSegundos;
    bloco.elemento.style.top = `${bloco.y}px`;

    // Se a conta encostou na linha vermelha
    if (bloco.y >= alturaLimite) {
      tocarSomEfeito("erro");
      estado.vidas -= 1;
      estado.totalContas -= 1; // Essa conta já passou, então reduz o total restante

      mostrarFeedback(
        `Tempo esgotado! ${bloco.texto} = ${bloco.resposta}. ${bloco.explicacao} (-1 vida)`,
        "erro"
      );

      removerBloco(bloco.id);
      atualizarPlacar();

      if (estado.vidas <= 0) {
        finalizarJogo(false);
        return;
      }

      if (estado.acertos >= estado.totalContas) {
        finalizarJogo(true);
        return;
      }

      criarNovaCaixaConta();
    }
  }

  requestAnimationFrame(cicloDoJogo);
}

// ==========================================
// 7. INICIAR E FINALIZAR PARTIDA
// ==========================================

function iniciarJogo() {
  const configNivel = CONFIG_NIVEIS[estado.nivel];

  estado.jogando = true;
  estado.vidas = configNivel.vidasIniciais;
  estado.pontos = 0;
  estado.acertos = 0;
  estado.contasCriadas = 0;
  estado.totalContas = configNivel.totalContas;
  estado.rodadaAtual = 1;
  estado.totalRodadas = configNivel.totalRodadas;
  estado.blocosAtivos = [];
  estado.acumuladorBatida = 0;
  estado.numeroBatida = 0;
  estado.tempoInicioPartida = performance.now();
  estado.ultimoTempoFrame = estado.tempoInicioPartida;

  camadaBlocos.innerHTML = "";
  campoResposta.value = "";
  atualizarPlacar();
  mostrarFeedback("Siga o ritmo! Digite a resposta de qualquer conta na tela.", "neutro");

  telaInicio.hidden = true;
  telaFim.hidden = true;
  telaJogo.hidden = false;

  // Cria as primeiras contas do nível selecionado
  for (let i = 0; i < configNivel.simultaneas; i++) {
    criarNovaCaixaConta();
  }

  campoResposta.focus();
  avisarAlturaPortal();
  requestAnimationFrame(cicloDoJogo);
}

function finalizarJogo(venceu) {
  estado.jogando = false;
  camadaBlocos.innerHTML = "";
  estado.blocosAtivos = [];

  const tempoTotalMs = Math.round(performance.now() - estado.tempoInicioPartida);
  const totalOriginal = CONFIG_NIVEIS[estado.nivel].totalContas;

  document.getElementById("titulo-fim").textContent = venceu
    ? "VITÓRIA NO RITMO! 🏆"
    : "FIM DE JOGO! 🕹️";

  document.getElementById("mensagem-fim").textContent = venceu
    ? "Incrível! Você dominou a batida da matemática e completou todas as rodadas!"
    : "Suas vidas acabaram, mas cada partida deixa seu raciocínio mais rápido. Tente de novo!";

  document.getElementById("final-pontos").textContent = estado.pontos;
  document.getElementById("final-acertos").textContent = `${estado.acertos} / ${totalOriginal}`;
  document.getElementById("final-vidas").textContent = Math.max(0, estado.vidas);

  telaJogo.hidden = true;
  telaFim.hidden = false;
  avisarAlturaPortal();

  // Envia o resultado final para o portal escolar
  const pontuacaoMaxima = totalOriginal * 100;
  window.parent.postMessage(
    {
      type: "vrgame:finish",
      score: estado.pontos,
      maxScore: pontuacaoMaxima,
      timeMs: tempoTotalMs,
      detail: { jogo: "ritmat" }
    },
    "*"
  );
}

// ==========================================
// 8. EVENTOS DOS BOTÕES E TECLADO
// ==========================================

// Seleção de nível (Fácil, Médio, Difícil)
document.querySelectorAll("[data-nivel]").forEach((botao) => {
  botao.addEventListener("click", () => {
    document.querySelectorAll("[data-nivel]").forEach((b) => b.classList.remove("selecionado"));
    botao.classList.add("selecionado");
    estado.nivel = botao.dataset.nivel;
  });
});

// Seleção de velocidade (Lenta, Média, Rápida)
document.querySelectorAll("[data-velocidade]").forEach((botao) => {
  botao.addEventListener("click", () => {
    document.querySelectorAll("[data-velocidade]").forEach((b) => b.classList.remove("selecionado"));
    botao.classList.add("selecionado");
    estado.velocidade = botao.dataset.velocidade;
  });
});

document.getElementById("btn-comecar").addEventListener("click", iniciarJogo);
document.getElementById("btn-jogar-novamente").addEventListener("click", () => {
  telaFim.hidden = true;
  telaInicio.hidden = false;
  avisarAlturaPortal();
});

// Envio do formulário de resposta (tecla Enter ou botão OK)
formResposta.addEventListener("submit", (evento) => {
  evento.preventDefault();
  verificarRespostaDigitada();
});

// Botões do teclado numérico na tela (ótimo para jogar no celular)
document.querySelectorAll(".btn-tecla").forEach((botao) => {
  botao.addEventListener("click", () => {
    const tecla = botao.dataset.tecla;
    if (tecla === "apagar") {
      campoResposta.value = campoResposta.value.slice(0, -1);
    } else if (tecla === "enviar") {
      verificarRespostaDigitada();
    } else {
      campoResposta.value += tecla;
    }
    campoResposta.focus();
  });
});

// Botão de ligar/desligar som
document.getElementById("btn-som").addEventListener("click", (evento) => {
  estado.somAtivo = !estado.somAtivo;
  evento.currentTarget.textContent = estado.somAtivo ? "🔊" : "🔇";
});

// Botão de tema claro/escuro
function atualizarIconeTema() {
  const temaAtual = document.body.getAttribute("data-theme");
  document.getElementById("btn-tema").textContent = temaAtual === "light" ? "🌙" : "☀️";
}

document.getElementById("btn-tema").addEventListener("click", () => {
  const temaAtual = document.body.getAttribute("data-theme");
  const novoTema = temaAtual === "light" ? "dark" : "light";
  document.body.setAttribute("data-theme", novoTema);
  atualizarIconeTema();
});

// Avisa o portal que o jogo carregou e está pronto
window.addEventListener("DOMContentLoaded", () => {
  window.parent.postMessage({ type: "vrgame:ready" }, "*");
  avisarAlturaPortal();
});