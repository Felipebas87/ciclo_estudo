const { createApp, ref, computed, onMounted, nextTick, watch } = Vue;

// Configuração global padrão do Chart.js para visual SaaS de Alto Contraste
if (typeof Chart !== 'undefined') {
    const isDarkInit = (localStorage.getItem('app_theme') || 'dark') === 'dark';
    Chart.defaults.font.family = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    Chart.defaults.color = isDarkInit ? '#94A3B8' : '#64748b';
    Chart.defaults.borderColor = isDarkInit ? '#24324A' : '#e2e8f0';
    if (Chart.defaults.plugins?.tooltip) {
        Chart.defaults.plugins.tooltip.backgroundColor = isDarkInit ? '#141D2E' : 'rgba(15, 23, 42, 0.92)';
        Chart.defaults.plugins.tooltip.borderColor = isDarkInit ? '#24324A' : 'transparent';
        Chart.defaults.plugins.tooltip.borderWidth = isDarkInit ? 1 : 0;
        Chart.defaults.plugins.tooltip.titleColor = isDarkInit ? '#F1F5F9' : '#ffffff';
        Chart.defaults.plugins.tooltip.bodyColor = isDarkInit ? '#94A3B8' : '#cbd5e1';
        Chart.defaults.plugins.tooltip.padding = 10;
        Chart.defaults.plugins.tooltip.cornerRadius = 8;
        Chart.defaults.plugins.tooltip.titleFont = { size: 12, weight: 'bold' };
        Chart.defaults.plugins.tooltip.bodyFont = { size: 12 };
    }
}

const app = createApp({
    setup() {
        // ==========================================
        // 0. TEMA ESCURO / CLARO & SIDEBAR MOBILE
        // ==========================================
        const tema = ref(localStorage.getItem('app_theme') || 'dark');
        const sidebarMobileAberta = ref(false);

        const aplicarTema = (novoTema) => {
            tema.value = novoTema;
            localStorage.setItem('app_theme', novoTema);
            const isDark = novoTema === 'dark';
            if (isDark) {
                document.documentElement.classList.add('dark');
            } else {
                document.documentElement.classList.remove('dark');
            }
            if (typeof Chart !== 'undefined') {
                Chart.defaults.color = isDark ? '#94A3B8' : '#475569';
                Chart.defaults.borderColor = isDark ? '#24324A' : '#e2e8f0';
                if (Chart.defaults.plugins?.tooltip) {
                    Chart.defaults.plugins.tooltip.backgroundColor = isDark ? '#141D2E' : 'rgba(15, 23, 42, 0.92)';
                    Chart.defaults.plugins.tooltip.borderColor = isDark ? '#24324A' : 'transparent';
                    Chart.defaults.plugins.tooltip.borderWidth = isDark ? 1 : 0;
                    Chart.defaults.plugins.tooltip.titleColor = isDark ? '#F1F5F9' : '#ffffff';
                    Chart.defaults.plugins.tooltip.bodyColor = isDark ? '#94A3B8' : '#cbd5e1';
                }
            }
        };

        const alternarTema = () => {
            aplicarTema(tema.value === 'dark' ? 'light' : 'dark');
            if (abaAtiva.value === 'dashboard') {
                setTimeout(renderCharts, 100);
            } else if (abaAtiva.value === 'heatmap') {
                setTimeout(renderCalendarioAnalytics, 100);
            } else if (abaAtiva.value === 'ciclo') {
                setTimeout(renderDonut, 100);
            } else if (abaAtiva.value === 'mapa_aprovacao') {
                setTimeout(renderGraficosMapaAprovacao, 100);
            } else if (abaAtiva.value === 'revisoes') {
                setTimeout(renderGraficosRevisoes, 100);
            } else if (abaAtiva.value === 'historico_preparacoes') {
                setTimeout(renderGraficosHistoricoPreparacoes, 100);
            }
        };

        const navegarPara = (aba) => {
            estadoAplicacao.value = 'app';
            sidebarMobileAberta.value = false;
            if (aba === 'dashboard') {
                abrirDashboard();
            } else if (aba === 'resultados') {
                abrirResultados();
            } else if (aba === 'mapa_aprovacao') {
                abrirMapaAprovacao();
            } else if (aba === 'gestao_temporal') {
                abrirGestaoTemporal();
            } else if (aba === 'roteiro_estudo') {
                abrirRoteiroEstudo();
            } else if (aba === 'revisoes') {
                abrirCentralRevisoes();
            } else if (aba === 'historico_preparacoes') {
                abrirHistoricoPreparacoes();
            } else {
                abaAtiva.value = aba;
            }
        };

        // Aplica o tema imediatamente
        aplicarTema(tema.value);

        // ==========================================
        // 1. ESTADO GLOBAL E NAVEGAÇÃO
        // ==========================================
        const estadoAplicacao = ref('app'); // 'wizard' ou 'app'
        const abaAtiva = ref('ciclo');
        const abaVerticalizado = ref('basicos'); // Corrigido: antes era ref({}) e deixava a tela vazia ao abrir
        const abaRaizResultados = ref('registrar'); // 'registrar' | 'historico'
        const abaRegistrar = ref('antiga'); // 'antiga' | 'encerramento'
        const abaHistorico = ref('avulsos'); // 'avulsos' | 'encerrados'

        // Estados de Carregamento e Prevenção de Duplo Clique
        const carregandoDados = ref(false);
        const carregandoResultados = ref(false);
        const processandoEdital = ref(false);
        const salvandoSessao = ref(false);
        const salvandoAvulso = ref(false);
        const salvandoEncerramento = ref(false);

        // Sistema de Notificações (Toast)
        const mensagemAlerta = ref('');
        const tipoAlerta = ref('sucesso'); // 'sucesso' | 'erro' | 'aviso'
        let alertaTimeout = null;

        function mostrarAlerta(msg, tipo = 'sucesso') {
            mensagemAlerta.value = msg;
            tipoAlerta.value = tipo;
            if (alertaTimeout) clearTimeout(alertaTimeout);
            alertaTimeout = setTimeout(() => {
                if (mensagemAlerta.value === msg) mensagemAlerta.value = '';
            }, 4500);
        }

        // ==========================================
        // 2. DADOS DO DOMÍNIO (BACK-END)
        // ==========================================
        const cicloAtivo = ref(null);
        const editais = ref([]);
        const sessoes = ref([]);
        const dashboardData = ref(null);
        const matrizSemanalData = ref({});
        const calendarioData = ref([]);
        const editalVerticalizadoData = ref({});

        // Wizard de Criação
        const wizardPasso = ref(0);
        const wizardDados = ref({
            nome: '',
            bancas: '',
            data: '',
            descricao: '',
            texto_basicos: '',
            texto_especificos: ''
        });
        const wizardEditalGerado = ref(null);
        const cicloForm = ref({ carga_horaria_semanal: 20, duracao_bloco_minutos: 60 });

        // Timer de Estudo
        const timerSegundos = ref(0);
        const timerRodando = ref(false);
        let timerInterval = null;

        // Utilitário de Data Local (YYYY-MM-DD)
        const getDataHojeLocal = () => {
            const d = new Date();
            const ano = d.getFullYear();
            const mes = String(d.getMonth() + 1).padStart(2, '0');
            const dia = String(d.getDate()).padStart(2, '0');
            return `${ano}-${mes}-${dia}`;
        };

        // Modais e Formulário de Sessão (Check-in)
        const modalCheckinAberto = ref(false);
        const modalResumoAberto = ref(false);
        const resumoSessaoAtual = ref(null);
        const modalPreviewBlocoAberto = ref(false);
        const previewBlocoFuturo = ref(null);
        const verticalizadoAberto = ref({});
        const filtroVerticalizado = ref({}); // { [discId]: 'todos' | 'mais_cobrados' | 'prioritarios' | 'p1' | 'pendentes' }
        const ordenacaoVerticalizado = ref({}); // { [discId]: 'trilha' | 'edital' }
        const analisandoTrilhaIA = ref(false);
        const modalProgressoTrilhaAberto = ref(false);
        const progressoTrilhaIA = ref(0);
        const etapaTrilhaIA = ref('');
        const tempoDecorridoTrilhaIA = ref(0);
        const mostrarResumoTrilhaIA = ref(true);

        const formSessao = ref({
            id: null,
            disciplina_id: '',
            bloco_ciclo_id: null,
            topico_id: '',
            data: getDataHojeLocal(),
            tempo_estudado_minutos: 60,
            duracao_minutos: 60,
            qtd_questoes_total: 0,
            qtd_acertos: 0,
            qtd_erros: 0,
            acertos: 0,
            erros: 0,
            questoes_totais: 0,
            nivel_concentracao: 3,
            desempenho_subjetivo: 3,
            material_utilizado: '',
            is_revisao_anki: false,
            avancar_ciclo: true,
            observacoes: '',
            retomar_topico_no_ciclo: true
        });

        // Estados para Observação Expansível e Orientação de Onde Parou / Dificuldades por Tópico
        const observacaoSessaoExpandida = ref(false);
        const mostrarHistoricoObsModal = ref(false);
        const seletorTopicoCicloAberto = ref(false);
        const obsDiarioExpandida = ref({});
        const toggleObsDiario = (sessaoId) => {
            if (!sessaoId) return;
            obsDiarioExpandida.value = {
                ...(obsDiarioExpandida.value || {}),
                [sessaoId]: !obsDiarioExpandida.value?.[sessaoId]
            };
        };
        const topicoSelecionadoManualPorDisciplina = ref({});
        try {
            localStorage.removeItem('orbis_topico_em_andamento_por_disc');
        } catch (e) {
            // ignore storage errors
        }

        const sincronizarTopicosEmAndamentoDoServidor = () => {
            const mapa = {};
            const aplicarDisc = (d) => {
                if (!d) return;
                const dId = Number(d.id);
                if (!dId) return;
                if (d.topico_em_andamento_id !== undefined && d.topico_em_andamento_id !== null) {
                    mapa[dId] = Number(d.topico_em_andamento_id);
                } else if (d.topico_em_andamento_id === null) {
                    delete mapa[dId];
                }
            };
            (editais.value || []).forEach(ed => (ed.disciplinas || []).forEach(aplicarDisc));
            if (editalVerticalizadoData.value) {
                [
                    ...(editalVerticalizadoData.value.BASICOS || []),
                    ...(editalVerticalizadoData.value.ESPECIFICOS || []),
                    ...(editalVerticalizadoData.value.TRILHA_COMPLETA || [])
                ].forEach(aplicarDisc);
            }
            if (cicloAtivo.value && cicloAtivo.value.blocos) {
                cicloAtivo.value.blocos.forEach(b => {
                    if (b && b.disciplina && b.disciplina_id) {
                        const dId = Number(b.disciplina_id);
                        if (b.disciplina.topico_em_andamento_id !== undefined && b.disciplina.topico_em_andamento_id !== null) {
                            mapa[dId] = Number(b.disciplina.topico_em_andamento_id);
                        } else if (b.disciplina.topico_em_andamento_id === null) {
                            delete mapa[dId];
                        }
                    }
                });
            }
            topicoSelecionadoManualPorDisciplina.value = mapa;
        };

        const persistirTopicoEmAndamentoNoServidor = async (discId, topicoId) => {
            try {
                const res = await fetch(`/api/editais/disciplinas/${discId}/topico-em-andamento`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ topico_id: topicoId ? Number(topicoId) : null })
                });
                if (!res.ok) {
                    const errJson = await res.json().catch(() => ({}));
                    mostrarAlerta(errJson.detail || 'Não foi possível salvar o tópico em foco no servidor.', 'erro');
                    return false;
                }
                const targetEditalId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
                const [rCiclo] = await Promise.all([
                    fetch('/api/ciclos/ativo'),
                    targetEditalId ? carregarDashboardData(targetEditalId) : Promise.resolve(),
                    carregarRoteiroEstudo(true).catch(() => {})
                ]);
                if (rCiclo && rCiclo.ok) {
                    cicloAtivo.value = await rCiclo.json();
                }
                sincronizarTopicosEmAndamentoDoServidor();
                return true;
            } catch (e) {
                console.error('Erro ao persistir tópico em andamento:', e);
                mostrarAlerta('Erro de conexão ao salvar o tópico em foco.', 'erro');
                return false;
            }
        };

        // Módulo de Resultados & Raio-X
        const resultadoAtual = ref(null);
        const editandoCiclo = ref(false);
        const disciplinasEncerramento = ref([]);
        const insightsRaioX = ref([]);
        const resultadosEncerrados = ref([]);
        const simuladorModoPenalidade = ref('padrao'); // 'padrao' (+1 pt/erro) | 'cebraspe' (+2 pts/erro)
        const simulacaoAjustes = ref({}); // { [disciplina_id]: qtd_erros_corrigidos }
        const resultadosAvulsos = ref([]);
        const avulsoSelecionado = ref(null);
        const idEmEdicaoAvulso = ref(null);

        const formResultado = ref({
            edital_id: null,
            nome_prova: '',
            data_prova: getDataHojeLocal(),
            nota_final: 0,
            nota_corte: 0,
            total_pontos_prova: '',
            nota_minima_aprovados: '',
            nota_maxima_aprovados: '',
            posicao: 0,
            total_vagas: 0,
            nota_discursiva: 0,
            resultado_final: 'Aprovado'
        });

        const formAvulso = ref({
            nome_prova: '',
            banca: '',
            data_prova: '',
            nota_final: '',
            nota_corte: '',
            total_pontos_prova: '',
            acertos_basicos: '',
            erros_basicos: '',
            nota_basicos: '',
            acertos_especificos: '',
            erros_especificos: '',
            nota_especificos: '',
            nota_discursiva: '',
            posicao: '',
            resultado_final: 'Aprovado'
        });

        // ==========================================
        // 2.1 INFORMAÇÕES DA PROVA / TESTE LOCAL
        // ==========================================
        const dadosProvaPadrao = {
            concurso: 'SEFAZ ALAGOAS',
            area_concurso: 'Fiscal',
            cargo: 'Auditor Fiscal da Receita Estadual',
            especialidade: 'Tecnologia da Informação',
            banca: 'Cebraspe',
            estilo_banca: 'Certo / Errado (1 anula 1)',
            data_prova: '2026-11-29',
            nota_corte: 78.5,
            total_vagas: '35 vagas (28 AC | 7 Cotas)',
            local_prova: 'Maceió - AL',
            formato_prova: '160 itens + Discursiva',
            status_edital: 'Pós-Edital (Edital Publicado)'
        };

        const carregarDadosProva = () => {
            try {
                const salvo = localStorage.getItem('orbis_painel_prova');
                if (salvo) {
                    return { ...dadosProvaPadrao, ...JSON.parse(salvo) };
                }
            } catch (e) {
                console.warn('Erro ao carregar dadosProva do localStorage:', e);
            }
            return { ...dadosProvaPadrao };
        };

        const dadosProva = ref(carregarDadosProva());
        const modalConfigProvaAberto = ref(false);
        const modalAlertaMarcoAberto = ref(false);
        const formConfigProva = ref({ ...dadosProva.value });

        const carregarDadosProvaServidor = async () => {
            try {
                const res = await fetch('/api/configuracao-prova');
                if (res.ok) {
                    const data = await res.json();
                    const dadosAtualizados = {
                        concurso: data.concurso || dadosProvaPadrao.concurso,
                        area_concurso: data.area_concurso || dadosProvaPadrao.area_concurso || 'Fiscal',
                        cargo: data.cargo || dadosProvaPadrao.cargo,
                        especialidade: data.especialidade || dadosProvaPadrao.especialidade,
                        banca: data.banca || dadosProvaPadrao.banca,
                        estilo_banca: data.estilo_banca || dadosProvaPadrao.estilo_banca,
                        data_prova: data.data_prova || dadosProvaPadrao.data_prova,
                        nota_corte: (data.nota_corte !== null && data.nota_corte !== undefined) ? data.nota_corte : dadosProvaPadrao.nota_corte,
                        total_vagas: data.total_vagas || dadosProvaPadrao.total_vagas,
                        local_prova: data.local_prova || dadosProvaPadrao.local_prova,
                        formato_prova: data.formato_prova || dadosProvaPadrao.formato_prova,
                        status_edital: data.status_edital || dadosProvaPadrao.status_edital
                    };
                    dadosProva.value = dadosAtualizados;
                    try {
                        localStorage.setItem('orbis_painel_prova', JSON.stringify(dadosAtualizados));
                    } catch (e) {}

                    if (data.marcos_alertados) {
                        try {
                            const marcosObj = typeof data.marcos_alertados === 'string' ? JSON.parse(data.marcos_alertados) : data.marcos_alertados;
                            localStorage.setItem('orbis_marcos_alertados', JSON.stringify(marcosObj));
                        } catch (e) {}
                    }
                }
            } catch (e) {
                console.warn('Erro ao carregar dadosProva do servidor:', e);
            }
        };

        const getMarcosAlertados = () => {
            try {
                const salvo = localStorage.getItem('orbis_marcos_alertados');
                return salvo ? JSON.parse(salvo) : {};
            } catch (e) {
                return {};
            }
        };

        const registrarMarcoAlertado = (marco, dataProva) => {
            try {
                const chave = dataProva || dadosProva.value?.data_prova || 'padrao';
                const dados = getMarcosAlertados();
                if (!dados[chave]) dados[chave] = {};
                dados[chave][marco] = true;
                // Ao alertar marco menor (ex: 60d), marcar também marcos maiores para não alertar retroativamente
                if (marco <= 60) dados[chave][90] = true;
                if (marco <= 30) dados[chave][60] = true;
                localStorage.setItem('orbis_marcos_alertados', JSON.stringify(dados));

                // Sincronizar marco alertado com o backend
                fetch('/api/configuracao-prova/marcar-alerta', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ marco, data_prova: chave })
                }).catch(e => console.warn('Erro ao sincronizar marco alertado:', e));
            } catch (e) {
                console.warn(e);
            }
        };

        const marcoJaAlertado = (marco, dataProva) => {
            try {
                const chave = dataProva || dadosProva.value?.data_prova || 'padrao';
                const dados = getMarcosAlertados();
                return !!(dados[chave] && dados[chave][marco]);
            } catch (e) {
                return false;
            }
        };

        const resetarMarcosAlertados = async () => {
            try {
                localStorage.removeItem('orbis_marcos_alertados');
                await fetch('/api/configuracao-prova/resetar-alertas', { method: 'POST' }).catch(() => {});
                mostrarAlerta('Histórico de avisos de marcos resetado com sucesso!', 'info');
            } catch (e) {}
        };

        const abrirModalConfigProva = () => {
            formConfigProva.value = { ...dadosProva.value };
            modalConfigProvaAberto.value = true;
        };

        const abrirAlertaMarco = () => {
            modalAlertaMarcoAberto.value = true;
        };

        const fecharAlertaMarco = () => {
            if (marcoAlerta.value) {
                registrarMarcoAlertado(marcoAlerta.value.diasMarco, dadosProva.value?.data_prova);
            }
            modalAlertaMarcoAberto.value = false;
        };

        const definirDataProvaAtalho = (dias) => {
            const d = new Date();
            d.setDate(d.getDate() + dias);
            const ano = d.getFullYear();
            const mes = String(d.getMonth() + 1).padStart(2, '0');
            const dia = String(d.getDate()).padStart(2, '0');
            formConfigProva.value.data_prova = `${ano}-${mes}-${dia}`;
        };

        const salvarDadosProva = async () => {
            const dataAntiga = dadosProva.value.data_prova;
            dadosProva.value = { ...formConfigProva.value };
            try {
                localStorage.setItem('orbis_painel_prova', JSON.stringify(dadosProva.value));
            } catch (e) {
                console.warn(e);
            }
            modalConfigProvaAberto.value = false;

            // Sincronizar com o servidor backend
            try {
                const res = await fetch('/api/configuracao-prova', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(dadosProva.value)
                });
                if (res.ok) {
                    mostrarAlerta('Dados da prova sincronizados no servidor!', 'sucesso');
                } else {
                    mostrarAlerta('Dados salvos localmente, erro na sincronização.', 'aviso');
                }
            } catch (e) {
                console.warn(e);
                mostrarAlerta('Dados salvos localmente (offline).', 'aviso');
            }

            // Se estiver em um dos marcos (<= 90 dias):
            if (marcoAlerta.value) {
                const marco = marcoAlerta.value.diasMarco;
                const dataNova = dadosProva.value.data_prova;
                // Se a data mudou ou se o marco ainda não foi alertado
                if (dataNova !== dataAntiga || !marcoJaAlertado(marco, dataNova)) {
                    registrarMarcoAlertado(marco, dataNova);
                    setTimeout(() => {
                        modalAlertaMarcoAberto.value = true;
                    }, 350);
                }
            }
        };

        const restaurarDadosProvaPadrao = async () => {
            dadosProva.value = { ...dadosProvaPadrao };
            formConfigProva.value = { ...dadosProvaPadrao };
            try {
                localStorage.removeItem('orbis_painel_prova');
                localStorage.removeItem('orbis_marcos_alertados');
            } catch (e) {}
            try {
                await fetch('/api/configuracao-prova', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(dadosProvaPadrao)
                });
                await fetch('/api/configuracao-prova/resetar-alertas', { method: 'POST' });
            } catch (e) {}
            modalConfigProvaAberto.value = false;
            mostrarAlerta('Dados da prova restaurados para o padrão!', 'info');
        };

        // ==========================================
        // 2.2 INSIGHTS DE IA (COACH DE ESTUDOS)
        // ==========================================
        const modalInsightsIAAberto = ref(false);
        const carregandoInsightsIA = ref(false);
        const insightsIA = ref(null);
        const statusChaveGemini = ref({ configurada: false, chave_mascarada: null, origem: 'nenhuma' });
        const mostrarConfigChaveIA = ref(false);
        const chaveGeminiInput = ref('');
        const salvandoChaveIA = ref(false);

        const verificarStatusChaveIA = async () => {
            try {
                const res = await fetch('/api/ia/status-chave');
                if (res.ok) {
                    statusChaveGemini.value = await res.json();
                }
            } catch (e) {
                console.warn(e);
            }
        };

        const carregarInsightsIA = async (forcar = false) => {
            carregandoInsightsIA.value = true;
            try {
                const endpoint = forcar ? '/api/ia/insights/recarregar' : '/api/ia/insights';
                const method = forcar ? 'POST' : 'GET';
                const res = await fetch(endpoint, { method });
                if (res.ok) {
                    insightsIA.value = await res.json();
                }
            } catch (e) {
                console.warn('Erro ao carregar Insights de IA:', e);
            } finally {
                carregandoInsightsIA.value = false;
            }
        };

        const salvarChaveGemini = async () => {
            salvandoChaveIA.value = true;
            try {
                const res = await fetch('/api/ia/config-chave', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: chaveGeminiInput.value })
                });
                if (res.ok) {
                    const data = await res.json();
                    insightsIA.value = data.insight;
                    mostrarConfigChaveIA.value = false;
                    chaveGeminiInput.value = '';
                    await verificarStatusChaveIA();
                    const msgOrigem = data.origem === 'env' ? 'reconhecida via Variável de Ambiente (Render)' : 'salva no banco com sucesso';
                    mostrarAlerta(data.configurada ? `Chave Gemini conectada (${msgOrigem})!` : 'Chave removida. Modo heurístico ativo.', 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao processar chave do Gemini no servidor.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro ao conectar com o servidor para salvar chave.', 'erro');
            } finally {
                salvandoChaveIA.value = false;
            }
        };

        const abrirModalInsightsIA = async () => {
            modalInsightsIAAberto.value = true;
            verificarStatusChaveIA();
            if (!insightsIA.value) {
                await carregarInsightsIA();
            }
        };

        const formatarTextoIA = (texto) => {
            if (!texto) return '';
            let safe = String(texto)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            // Formata **negrito** com classe destacada
            safe = safe.replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>');
            // Formata *itálico*
            safe = safe.replace(/\*(.*?)\*/g, '<em class="italic text-slate-700 dark:text-slate-300">$1</em>');
            // Formata `código`
            safe = safe.replace(/`(.*?)`/g, '<code class="px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[11px]">$1</code>');
            return safe;
        };

        // Instâncias de Gráficos (Chart.js)
        let chartCicloDonutInstance = null;
        let chartEvolucaoInstance = null;
        let chartEvolucaoSemanalInstance = null;
        let chartDiscInstance = null;
        let chartAderenciaInstance = null;
        let chartDiaSemanaInstance = null;
        let chartIntensidadeInstance = null;
        let chartEvolucaoRiscoInstance = null;
        let chartEvolucaoAvulsosInstance = null;
        let chartDesempenhoAvulsosInstance = null;

        // ==========================================
        // 3. PROPRIEDADES COMPUTADAS (COMPUTED)
        // ==========================================
        const diasAteProva = computed(() => {
            if (!dadosProva.value?.data_prova) return null;
            const hoje = new Date();
            hoje.setHours(0, 0, 0, 0);
            const dataP = new Date(dadosProva.value.data_prova + 'T00:00:00');
            if (isNaN(dataP.getTime())) return null;
            const diffMs = dataP.getTime() - hoje.getTime();
            return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        });

        const dataProvaFormatada = computed(() => {
            if (!dadosProva.value?.data_prova) return 'Data a definir';
            try {
                const partes = String(dadosProva.value.data_prova).split('-');
                if (partes.length === 3) {
                    return `${partes[2]}/${partes[1]}/${partes[0]}`;
                }
            } catch (e) {}
            return dadosProva.value.data_prova;
        });

        const comparativoCorte = computed(() => {
            const corte = Number(dadosProva.value?.nota_corte) || 0;
            const acerto = Number(dashboardData.value?.metricas_gerais?.percentual_acerto_geral) || 79.9;
            const diff = acerto - corte;
            return {
                corte,
                acerto,
                diff: Number(diff.toFixed(1)),
                acima: diff >= 0
            };
        });

        const zonaProva = computed(() => {
            const dias = diasAteProva.value;
            if (dias === null || dias === undefined) return null;

            if (dias >= 90) {
                return {
                    zona: 'cadencia',
                    tag: 'Cadência & Constância',
                    icone: 'fa-solid fa-shield-halved',
                    corBadge: 'bg-blue-500/15 text-blue-600 dark:text-[#60A5FA] border-blue-500/30',
                    corAlerta: 'from-blue-500/10 to-indigo-500/10 border-blue-400/30 text-blue-900 dark:text-blue-100',
                    iconeAlerta: 'fa-regular fa-compass text-blue-500 dark:text-[#60A5FA]',
                    mensagemMotivacional: 'Construa sua base com firmeza e ritmo sustentável. A constância diária nos ciclos é o que constrói os primeiros lugares!',
                    orientacoes: [
                        'Mantenha a regularidade semanal sem pular matérias da esteira.',
                        'Avance pela teoria e resumos estruturados dos tópicos mais densos.',
                        'Alimente diariamente seus cards no Anki para retenção a longo prazo.'
                    ]
                };
            } else if (dias >= 31 && dias <= 89) { // 89 até 31
                return {
                    zona: 'consolidacao',
                    tag: 'Consolidação & Aceleração',
                    icone: 'fa-solid fa-bolt',
                    corBadge: 'bg-indigo-500/15 text-indigo-600 dark:text-[#C4B5FD] border-indigo-500/30',
                    corAlerta: 'from-indigo-500/10 to-purple-500/10 border-indigo-400/30 text-indigo-900 dark:text-indigo-100',
                    iconeAlerta: 'fa-solid fa-gauge-high text-indigo-500 dark:text-[#C4B5FD]',
                    mensagemMotivacional: 'Acelere o ritmo e feche as lacunas! Intensifique as questões da banca e transforme horas líquidas em velocidade e retenção máxima.',
                    orientacoes: [
                        'Aumente o volume de questões comentadas e simulados da banca.',
                        'Ataque diretamente os tópicos com menor percentual de acerto no Raio-X.',
                        'Calibre o tempo de resposta por questão visando a dinâmica da prova.'
                    ]
                };
            } else if (dias > 0 && dias <= 30) { // ultimos 30 dias
                return {
                    zona: 'reta_final',
                    tag: 'Ajuste Fino & Reta Final',
                    icone: 'fa-solid fa-fire',
                    corBadge: 'bg-amber-500/15 text-amber-600 dark:text-[#FBBF24] border-amber-500/30 animate-pulse',
                    corAlerta: 'from-amber-500/15 to-rose-500/10 border-amber-400/40 text-amber-950 dark:text-amber-100',
                    iconeAlerta: 'fa-solid fa-triangle-exclamation text-amber-500 dark:text-[#FBBF24]',
                    mensagemMotivacional: 'Reta final decisiva! Foco cirúrgico em revisões ativas no Anki, simulados cronometrados e blindagem emocional. A sua vaga está próxima!',
                    orientacoes: [
                        'Revisão intensiva de lei seca, fórmulas e decorebas essenciais.',
                        'Simulados nos horários exatos da aplicação para controle de tempo e ritmo.',
                        'Priorize o sono e a saúde mental para chegar com energia máxima no domingo.'
                    ]
                };
            } else if (dias === 0) {
                return {
                    zona: 'dia_prova',
                    tag: '🌟 Dia da Prova!',
                    icone: 'fa-solid fa-star',
                    corBadge: 'bg-emerald-500/15 text-emerald-600 dark:text-[#34D399] border-emerald-500/30 animate-bounce',
                    corAlerta: 'from-emerald-500/15 to-teal-500/10 border-emerald-400/40 text-emerald-950 dark:text-emerald-100',
                    iconeAlerta: 'fa-solid fa-trophy text-emerald-500 dark:text-[#34D399]',
                    mensagemMotivacional: 'Chegou o grande momento! Confie no seu preparo e em cada bloco cumprido. Dê o seu melhor e conquiste a sua vaga!',
                    orientacoes: [
                        'Leia atentamente cada enunciado e controle o tempo por questão.',
                        'Em itens de dúvida extrema, confie na estratégia treinada da banca.',
                        'Você está preparado. Boa prova!'
                    ]
                };
            } else {
                return {
                    zona: 'realizada',
                    tag: '✓ Prova Realizada',
                    icone: 'fa-solid fa-check',
                    corBadge: 'bg-slate-500/15 text-slate-600 dark:text-[#94A3B8] border-slate-500/30',
                    corAlerta: 'from-slate-500/10 to-slate-600/10 border-slate-400/30 text-slate-800 dark:text-slate-200',
                    iconeAlerta: 'fa-solid fa-flag-checkered text-slate-500',
                    mensagemMotivacional: 'Etapa cumprida! Acesse a aba Resultados & Raio-X para registrar o desempenho oficial e conferir os dados.',
                    orientacoes: [
                        'Registre seus acertos oficiais por disciplina na aba Resultados.',
                        'Gere o diagnóstico do Raio-X para consolidar seus aprendizados.'
                    ]
                };
            }
        });

        const marcoAlerta = computed(() => {
            const dias = diasAteProva.value;
            if (dias === null || dias === undefined || dias < 0) return null;

            if (dias <= 30 && dias > 0) {
                const exato = dias === 30;
                return {
                    diasMarco: 30,
                    diasRestantes: dias,
                    exato,
                    titulo: exato
                        ? '🔥 Alerta Reta Final: Faltam 30 Dias para a Prova!'
                        : `🔥 Alerta Reta Final: Faltam menos de 30 dias para a prova (${dias} ${dias === 1 ? 'dia restante' : 'dias restantes'})!`,
                    subtitulo: exato
                        ? 'Entramos na reta final decisiva! Hora do ajuste fino, revisões ativas e controle de tempo.'
                        : `Entramos na reta finalíssima! Faltam menos de 30 dias para a prova (restam ${dias} ${dias === 1 ? 'dia' : 'dias'}): foco cirúrgico em revisões ativas no Anki e simulados cronometrados!`,
                    badgeTexto: exato ? 'Alerta dos 30 Dias (Reta Final)' : `Alerta: Menos de 30 Dias (${dias}d)`,
                    badgeClasse: 'bg-rose-500/20 text-rose-600 dark:text-[#F87171] border-rose-500/40'
                };
            } else if (dias <= 60 && dias > 30) {
                const exato = dias === 60;
                return {
                    diasMarco: 60,
                    diasRestantes: dias,
                    exato,
                    titulo: exato
                        ? '⚡ Alerta de Aceleração: Faltam 60 Dias para a Prova!'
                        : `⚡ Alerta de Aceleração: Faltam menos de 60 dias para a prova (${dias} dias restantes)!`,
                    subtitulo: exato
                        ? 'Dois meses para o grande dia: aumente o ritmo nas questões e consolide o edital!'
                        : `Faltam menos de 60 dias para a prova! Restam exatamente ${dias} dias: intensifique baterias de questões da banca e ataque as lacunas!`,
                    badgeTexto: exato ? 'Alerta dos 60 Dias' : `Alerta: Menos de 60 Dias (${dias}d)`,
                    badgeClasse: 'bg-indigo-500/20 text-indigo-600 dark:text-[#C4B5FD] border-indigo-500/40'
                };
            } else if (dias <= 90 && dias > 60) {
                const exato = dias === 90;
                return {
                    diasMarco: 90,
                    diasRestantes: dias,
                    exato,
                    titulo: exato
                        ? '🔔 Alerta de Transição: Faltam 90 Dias para a Prova!'
                        : `🔔 Alerta de Transição: Faltam menos de 90 dias para a prova (${dias} dias restantes)!`,
                    subtitulo: exato
                        ? 'Início do trimestre da prova: consolidação teórica e foco massivo em questões da banca!'
                        : `Faltam menos de 90 dias para a prova! Restam exatamente ${dias} dias: momento decisivo para consolidar a base teórica e manter ritmo constante nos ciclos!`,
                    badgeTexto: exato ? 'Alerta dos 90 Dias' : `Alerta: Menos de 90 Dias (${dias}d)`,
                    badgeClasse: 'bg-blue-500/20 text-blue-600 dark:text-[#60A5FA] border-blue-500/40'
                };
            }
            return null;
        });

        const blocoAtual = computed(() => {
            if (!cicloAtivo.value || !cicloAtivo.value.blocos || cicloAtivo.value.blocos.length === 0) return null;
            return cicloAtivo.value.blocos[cicloAtivo.value.bloco_atual_index || 0];
        });

        function getCorSaudeTaxa(taxa, isDark, alpha = 1) {
            let rgb;
            if (taxa >= 86) {
                rgb = isDark ? '96, 165, 250' : '37, 99, 235'; // Azul (86%+)
            } else if (taxa >= 75) {
                rgb = isDark ? '52, 211, 153' : '16, 185, 129'; // Verde (75% a 85%)
            } else if (taxa >= 65) {
                rgb = isDark ? '251, 191, 36' : '245, 158, 11'; // Amarelo (65% a 74%)
            } else {
                rgb = isDark ? '248, 113, 113' : '239, 68, 68'; // Vermelho (<65%)
            }
            return `rgba(${rgb}, ${alpha})`;
        }

        function obterSaudeBlocoDonut(b) {
            if (!b || !cicloAtivo.value) return null;
            const voltaAtual = cicloAtivo.value.voltas_completas || 0;

            if (b.concluido) {
                let sessoesVolta = (sessoes.value || []).filter(
                    s => s.ciclo_id === cicloAtivo.value.id &&
                         (s.volta_ciclo ?? 0) === voltaAtual &&
                         s.bloco_ciclo_id === b.id
                );
                if (sessoesVolta.length === 0) {
                    sessoesVolta = (sessoes.value || []).filter(
                        s => s.ciclo_id === cicloAtivo.value.id &&
                             (s.volta_ciclo ?? 0) === voltaAtual &&
                             s.disciplina_id === b.disciplina_id
                    );
                }
                const qVolta = sessoesVolta.reduce((acc, s) => acc + (s.qtd_questoes_total || 0), 0);
                const aVolta = sessoesVolta.reduce((acc, s) => acc + (s.qtd_acertos || 0), 0);
                if (qVolta > 0) {
                    return {
                        taxa: (aVolta / qVolta) * 100,
                        qtd: qVolta,
                        acertos: aVolta,
                        origem: 'ciclo_atual'
                    };
                }
            }

            const stats = getEstatisticasDisciplina(b.disciplina_id);
            if (stats && stats.qtd > 0) {
                return {
                    taxa: stats.taxa_acerto,
                    qtd: stats.qtd,
                    acertos: stats.acertos,
                    origem: 'total_disciplina'
                };
            }
            return null;
        }

        const saudeCicloGeral = computed(() => {
            if (!cicloAtivo.value || !cicloAtivo.value.blocos) {
                return { taxa: null, questoes: 0, label: 'Sem dados', corClasse: 'text-slate-400 dark:text-[#94A3B8]' };
            }
            let somaPesoMin = 0;
            let somaTaxaPonderada = 0;
            let totalQ = 0;
            cicloAtivo.value.blocos.forEach(b => {
                const saude = obterSaudeBlocoDonut(b);
                if (saude && saude.qtd > 0) {
                    const dur = Math.max(1, b.duracao_minutos || 60);
                    somaPesoMin += dur;
                    somaTaxaPonderada += saude.taxa * dur;
                    totalQ += saude.qtd;
                }
            });
            if (somaPesoMin === 0) {
                return { taxa: null, questoes: 0, label: 'Sem questões', corClasse: 'text-slate-400 dark:text-[#94A3B8]' };
            }
            const taxa = somaTaxaPonderada / somaPesoMin;
            let label = 'Crítica';
            let corClasse = 'text-rose-600 dark:text-rose-400';
            if (taxa >= 86) {
                label = 'Excelente';
                corClasse = 'text-blue-600 dark:text-blue-400';
            } else if (taxa >= 75) {
                label = 'Boa';
                corClasse = 'text-emerald-600 dark:text-emerald-400';
            } else if (taxa >= 65) {
                label = 'Atenção';
                corClasse = 'text-amber-600 dark:text-amber-400';
            }
            return {
                taxa: Number(taxa.toFixed(1)),
                questoes: totalQ,
                label,
                corClasse
            };
        });

        const sequenciaDiasEstudados = computed(() => {
            const lista = sessoes.value || [];
            if (lista.length === 0) return 0;

            const editaisAtivos = (editais.value || []).filter(e => !e.encerrado);
            if (editaisAtivos.length === 0) return 0;

            const editalId = cicloAtivo.value?.edital_id || editaisAtivos[0].id;
            const editalAtual = editaisAtivos.find(e => e.id === editalId) || editaisAtivos[0];
            const discIds = new Set((editalAtual?.disciplinas || []).map(d => d.id));
            if (discIds.size === 0) return 0;

            const datasSet = new Set();
            lista.forEach(s => {
                if (!s.data) return;
                if (!discIds.has(s.disciplina_id)) return;
                datasSet.add(String(s.data).slice(0, 10));
            });
            if (datasSet.size === 0) return 0;

            const hojeStr = getDataHojeLocal();
            const [hy, hm, hd] = hojeStr.split('-').map(Number);
            const dt = new Date(hy, hm - 1, hd);
            const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

            if (!datasSet.has(fmt(dt))) {
                dt.setDate(dt.getDate() - 1);
            }
            let streak = 0;
            while (datasSet.has(fmt(dt))) {
                streak++;
                dt.setDate(dt.getDate() - 1);
            }
            return streak;
        });

        const estimativaConclusaoVolta = computed(() => {
            if (!cicloAtivo.value || !cicloAtivo.value.blocos) return null;
            const blocosRestantes = cicloAtivo.value.blocos.filter(b => !b.concluido);
            const minutosRestantes = blocosRestantes.reduce((acc, b) => acc + (b.duracao_minutos || 0), 0);

            const editalAtual = (editais.value || []).find(e => e.id === cicloAtivo.value.edital_id);
            const discIdsEdital = new Set((editalAtual?.disciplinas || []).map(d => d.id));
            const sessoesPrep = (sessoes.value || []).filter(s =>
                discIdsEdital.size > 0 ? discIdsEdital.has(s.disciplina_id) : true
            );

            const hojeStr = getDataHojeLocal();
            const [hy, hm, hd] = hojeStr.split('-').map(Number);
            const dtHoje = new Date(hy, hm - 1, hd);

            let min7d = 0;
            let min14d = 0;
            sessoesPrep.forEach(s => {
                if (!s.data) return;
                const partes = String(s.data).slice(0, 10).split('-').map(Number);
                if (partes.length !== 3) return;
                const dtSess = new Date(partes[0], partes[1] - 1, partes[2]);
                const diffDias = Math.round((dtHoje - dtSess) / 86400000);
                if (diffDias >= 0 && diffDias < 7) {
                    min7d += (s.tempo_estudado_minutos || 0);
                }
                if (diffDias >= 0 && diffDias < 14) {
                    min14d += (s.tempo_estudado_minutos || 0);
                }
            });

            const ritmo7dMinDia = min7d / 7;
            const ritmo14dMinDia = min14d / 14;
            const ritmoUsadoMinDia = ritmo7dMinDia > 0 ? ritmo7dMinDia : ritmo14dMinDia;
            const janelaUsada = ritmo7dMinDia > 0 ? '7d' : (ritmo14dMinDia > 0 ? '14d' : null);

            let diasEstimados = null;
            let dataEstimada = null;
            if (minutosRestantes > 0 && ritmoUsadoMinDia > 0) {
                diasEstimados = Math.max(1, Math.ceil(minutosRestantes / ritmoUsadoMinDia));
                const dtPrev = new Date(dtHoje);
                dtPrev.setDate(dtPrev.getDate() + diasEstimados);
                const dd = String(dtPrev.getDate()).padStart(2, '0');
                const mm = String(dtPrev.getMonth() + 1).padStart(2, '0');
                dataEstimada = `${dd}/${mm}`;
            }

            return {
                concluida: minutosRestantes === 0,
                minutosRestantes,
                horasRestantes: formatarHorasDecimais(minutosRestantes / 60),
                ritmo7dTexto: formatarHorasDecimais(ritmo7dMinDia / 60),
                ritmo14dTexto: formatarHorasDecimais(ritmo14dMinDia / 60),
                janelaUsada,
                diasEstimados,
                dataEstimada
            };
        });

        const custoOportunidadeBlocoAtual = computed(() => {
            if (!blocoAtual.value || !cicloAtivo.value || !cicloAtivo.value.blocos) return null;
            const disc = blocoAtual.value.disciplina;
            if (!disc) return null;

            const editalAtual = (editais.value || []).find(e => e.id === cicloAtivo.value.edital_id);
            const discsReais = (editalAtual?.disciplinas || []).filter(d => d.categoria !== 'REVISAO_ANKI');

            const ehAnki = disc.categoria === 'REVISAO_ANKI';
            let pesoProvaPerc = 0;
            if (!ehAnki && discsReais.length > 0) {
                const somaQuestoesProva = discsReais.reduce((acc, d) => acc + (d.qtd_questoes_prova || 0), 0);
                if (somaQuestoesProva > 0) {
                    const somaPontuacao = discsReais.reduce((acc, d) => acc + ((d.peso_prova || 1) * (d.qtd_questoes_prova || 0)), 0);
                    pesoProvaPerc = somaPontuacao > 0
                        ? (((disc.peso_prova || 1) * (disc.qtd_questoes_prova || 0)) / somaPontuacao) * 100
                        : 0;
                } else {
                    const somaPesos = discsReais.reduce((acc, d) => acc + (d.peso_prova || 1), 0);
                    pesoProvaPerc = somaPesos > 0 ? ((disc.peso_prova || 1) / somaPesos) * 100 : 0;
                }
            }

            const totalMinCiclo = cicloAtivo.value.blocos.reduce((acc, b) => acc + (b.duracao_minutos || 0), 0);
            const minDiscCiclo = cicloAtivo.value.blocos
                .filter(b => b.disciplina_id === disc.id)
                .reduce((acc, b) => acc + (b.duracao_minutos || 0), 0);
            const consumoCicloPerc = totalMinCiclo > 0 ? (minDiscCiclo / totalMinCiclo) * 100 : 0;

            const discIdsEdital = new Set((editalAtual?.disciplinas || []).map(d => d.id));
            const sessoesEdital = (sessoes.value || []).filter(s =>
                discIdsEdital.size > 0 ? discIdsEdital.has(s.disciplina_id) : true
            );
            const sessoesDisc = sessoesEdital.filter(s => s.disciplina_id === disc.id);

            const minDiscTotal = sessoesDisc.reduce((acc, s) => acc + (s.tempo_estudado_minutos || 0), 0);
            const minPrepTotal = sessoesEdital.reduce((acc, s) => acc + (s.tempo_estudado_minutos || 0), 0);
            const qDiscTotal = sessoesDisc.reduce((acc, s) => acc + (s.qtd_questoes_total || 0), 0);
            const qPrepTotal = sessoesEdital.reduce((acc, s) => acc + (s.qtd_questoes_total || 0), 0);

            const horasDiscPerc = minPrepTotal > 0 ? (minDiscTotal / minPrepTotal) * 100 : 0;
            const questoesDiscPerc = qPrepTotal > 0 ? (qDiscTotal / qPrepTotal) * 100 : 0;

            let status = 'Equilibrado';
            let badgeClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
            if (ehAnki) {
                status = 'Revisão Transversal';
                badgeClass = 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30';
            } else {
                const diff = consumoCicloPerc - pesoProvaPerc;
                if (diff > 6) {
                    status = 'Alto consumo vs. peso';
                    badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
                } else if (diff < -6) {
                    status = 'Subalocada vs. peso';
                    badgeClass = 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
                }
            }

            return {
                ehAnki,
                blocoMin: blocoAtual.value.duracao_minutos || 60,
                horasCicloDisc: formatarHorasDecimais(minDiscCiclo / 60),
                consumoCicloPerc: Number(consumoCicloPerc.toFixed(1)),
                horasAcumuladasDisc: formatarHorasDecimais(minDiscTotal / 60),
                horasDiscPerc: Number(horasDiscPerc.toFixed(1)),
                questoesDiscTotal: qDiscTotal,
                questoesDiscPerc: Number(questoesDiscPerc.toFixed(1)),
                pesoProva: disc.peso_prova || 1,
                qtdQuestoesProva: disc.qtd_questoes_prova || 0,
                pesoProvaPerc: Number(pesoProvaPerc.toFixed(1)),
                status,
                badgeClass
            };
        });

        const todasDisciplinas = computed(() => {
            const list = [];
            const editalId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
            if (editalId) {
                const ed = editais.value.find(e => e.id === editalId);
                if (ed && ed.disciplinas) {
                    ed.disciplinas.forEach(d => {
                        if (d.categoria !== 'REVISAO_ANKI') list.push(d);
                    });
                }
            }
            return list;
        });

        const topicosDaDisciplina = computed(() => {
            const discId = formSessao.value?.disciplina_id;
            if (!discId) return [];
            const numId = Number(discId);

            let disc = todasDisciplinas.value ? todasDisciplinas.value.find(d => Number(d.id) === numId) : null;

            if (!disc && editais.value) {
                for (const ed of editais.value) {
                    if (ed.disciplinas) {
                        const encontrada = ed.disciplinas.find(d => Number(d.id) === numId);
                        if (encontrada) {
                            disc = encontrada;
                            break;
                        }
                    }
                }
            }

            if ((!disc || !disc.topicos || disc.topicos.length === 0) && editalVerticalizadoData.value) {
                const todas = [
                    ...(editalVerticalizadoData.value.BASICOS || []),
                    ...(editalVerticalizadoData.value.ESPECIFICOS || [])
                ];
                const found = todas.find(d => Number(d.id) === numId);
                if (found && found.topicos) disc = found;
            }

            if (!disc && blocoAtual.value && Number(blocoAtual.value.disciplina_id) === numId) {
                disc = blocoAtual.value.disciplina;
            }

            if (disc && disc.topicos && Array.isArray(disc.topicos)) {
                const lista = [...disc.topicos];
                return lista.sort((a, b) => {
                    const getPeso = (t) => {
                        if (t.prioridade === 1) return 1;
                        if (t.prioridade === 2) return 2;
                        if (t.prioridade === 3) return 3;
                        if (t.mais_cobrado) return 4;
                        return 5;
                    };
                    const pa = getPeso(a);
                    const pb = getPeso(b);
                    if (pa !== pb) return pa - pb;
                    return (a.ordem || 0) - (b.ordem || 0);
                });
            }
            return [];
        });

        const estatisticasEditalAtivo = computed(() => {
            if (!cicloAtivo.value || !editais.value) {
                return { horas: '0h', topicos_vistos: 0, topicos_total: 0, topicos_mes: 0, perc_visto: 0 };
            }
            const ed = editais.value.find(e => e.id === cicloAtivo.value.edital_id);
            return getEstatisticasEdital(ed);
        });

        const percentualGlobalEdital = computed(() => {
            return Number(estatisticasEditalAtivo.value.perc_visto.toFixed(1));
        });

        const aproveitamentoUltimoMes = computed(() => {
            const editaisAtivos = (editais.value || []).filter(e => !e.encerrado);
            if (editaisAtivos.length === 0) return { perc: 0, acertos: 0, total: 0 };

            const discAtivasIds = new Set();
            editaisAtivos.forEach(e => (e.disciplinas || []).forEach(d => discAtivasIds.add(d.id)));

            const d = new Date();
            d.setDate(d.getDate() - 30);
            const ano = d.getFullYear();
            const mes = String(d.getMonth() + 1).padStart(2, '0');
            const dia = String(d.getDate()).padStart(2, '0');
            const dataCorte = `${ano}-${mes}-${dia}`;

            let acertos = 0;
            let total = 0;
            (sessoes.value || []).forEach(s => {
                if (discAtivasIds.size > 0 && !discAtivasIds.has(s.disciplina_id)) return;
                const dataSessao = typeof s.data === 'string' ? s.data.slice(0, 10) : '';
                if (dataSessao && dataSessao >= dataCorte) {
                    acertos += Number(s.qtd_acertos) || 0;
                    total += Number(s.qtd_questoes_total) || 0;
                }
            });
            const perc = total > 0 ? Number(((acertos / total) * 100).toFixed(1)) : 0;
            return { perc, acertos, total };
        });

        const totaisEncerramento = computed(() => {
            let acertosBasicos = 0, errosBasicos = 0, acertosEspec = 0, errosEspec = 0;
            disciplinasEncerramento.value.forEach(d => {
                const a = Number(d.acertos) || 0;
                const e = Number(d.erros) || 0;
                if (d.grupo === 'BASICOS') {
                    acertosBasicos += a;
                    errosBasicos += e;
                } else {
                    acertosEspec += a;
                    errosEspec += e;
                }
            });
            return { acertosBasicos, errosBasicos, acertosEspec, errosEspec };
        });

        const rankingRevisoes = computed(() => {
            if (!resultadoAtual.value || !resultadoAtual.value.desempenho_disciplinas) return [];
            return [...resultadoAtual.value.desempenho_disciplinas].sort((a, b) => (b.revisoes || 0) - (a.revisoes || 0));
        });

        const corFaixaRendimento = (perc) => {
            const v = Number(perc) || 0;
            if (v >= 86) {
                return {
                    faixa: 'Excelente (≥ 86%)',
                    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
                    texto: 'text-blue-600 dark:text-blue-400',
                    barra: 'bg-blue-500'
                };
            }
            if (v >= 76) {
                return {
                    faixa: 'Bom (76%–85%)',
                    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
                    texto: 'text-emerald-600 dark:text-emerald-400',
                    barra: 'bg-emerald-500'
                };
            }
            if (v >= 65) {
                return {
                    faixa: 'Atenção (65%–75%)',
                    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
                    texto: 'text-amber-600 dark:text-amber-400',
                    barra: 'bg-amber-500'
                };
            }
            return {
                faixa: 'Crítico (< 65%)',
                badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
                texto: 'text-rose-600 dark:text-rose-400',
                barra: 'bg-rose-500'
            };
        };

        const rankingNotasProva = computed(() => {
            if (!resultadoAtual.value || !resultadoAtual.value.desempenho_disciplinas) return [];
            const lista = resultadoAtual.value.desempenho_disciplinas
                .map(d => {
                    const acertos = Number(d.acertos_prova) || 0;
                    const erros = Number(d.erros_prova) || 0;
                    const total = acertos + erros;
                    const perc = total > 0 ? (acertos / total) * 100 : (Number(d.acertos_prova_perc) || 0);
                    return {
                        ...d,
                        acertos_prova: acertos,
                        erros_prova: erros,
                        total_prova: total,
                        perc_prova: perc,
                        cor: corFaixaRendimento(perc)
                    };
                })
                .filter(d => d.total_prova > 0 || d.perc_prova > 0);

            return lista.sort((a, b) => {
                if (Math.abs(b.perc_prova - a.perc_prova) > 0.001) return b.perc_prova - a.perc_prova;
                if (b.acertos_prova !== a.acertos_prova) return b.acertos_prova - a.acertos_prova;
                if (a.erros_prova !== b.erros_prova) return a.erros_prova - b.erros_prova;
                return a.nome.localeCompare(b.nome);
            });
        });

        const resumoRendimentoBruto = computed(() => {
            const res = resultadoAtual.value;
            const zero = { acertos: 0, erros: 0, total: 0, perc: 0, cor: corFaixaRendimento(0) };
            if (!res) return { totalBruto: zero, basicas: zero, especificas: zero };

            const montar = (ac, er) => {
                const tot = ac + er;
                const perc = tot > 0 ? (ac / tot) * 100 : 0;
                return { acertos: ac, erros: er, total: tot, perc, cor: corFaixaRendimento(perc) };
            };

            let acBas = Number(res.acertos_basicos) || 0;
            let erBas = Number(res.erros_basicos) || 0;
            let acEsp = Number(res.acertos_especificos) || 0;
            let erEsp = Number(res.erros_especificos) || 0;

            if ((acBas + erBas + acEsp + erEsp) === 0 && rankingNotasProva.value.length > 0) {
                rankingNotasProva.value.forEach(d => {
                    if ((d.grupo_conhecimento || '').toUpperCase() === 'ESPECIFICOS') {
                        acEsp += d.acertos_prova;
                        erEsp += d.erros_prova;
                    } else {
                        acBas += d.acertos_prova;
                        erBas += d.erros_prova;
                    }
                });
            }

            return {
                totalBruto: montar(acBas + acEsp, erBas + erEsp),
                basicas: montar(acBas, erBas),
                especificas: montar(acEsp, erEsp)
            };
        });

        const simuladorRaioX = computed(() => {
            const res = resultadoAtual.value;
            if (!res) return null;

            const notaAtual = Number(res.nota_final) || 0;
            const notaCorte = Number(res.nota_corte) || 0;
            const minAprovado = Number(res.nota_minima_aprovados) || 0;
            const maxAprovado = Number(res.nota_maxima_aprovados) || 0;
            const totalPontos = Number(res.total_pontos_prova) || 0;
            const ganhoPorErro = simuladorModoPenalidade.value === 'cebraspe' ? 2 : 1;

            const comErros = [...rankingNotasProva.value]
                .filter(d => d.erros_prova > 0)
                .sort((a, b) => {
                    if (b.erros_prova !== a.erros_prova) return b.erros_prova - a.erros_prova;
                    return a.perc_prova - b.perc_prova;
                });

            const totalErrosProva = comErros.reduce((acc, d) => acc + d.erros_prova, 0);
            const totalAcertosProva = rankingNotasProva.value.reduce((acc, d) => acc + d.acertos_prova, 0);

            const gerarPlano = (metaNota) => {
                const falta = Math.max(0, metaNota - notaAtual);
                let restante = falta;
                const itens = [];
                let totalCorrigidos = 0;

                for (const d of comErros) {
                    if (restante <= 0) break;
                    const necessarios = Math.ceil(restante / ganhoPorErro);
                    const corrigir = Math.min(d.erros_prova, necessarios);
                    if (corrigir > 0) {
                        const ganho = corrigir * ganhoPorErro;
                        const novosAcertos = d.acertos_prova + corrigir;
                        const novosErros = d.erros_prova - corrigir;
                        const novoPerc = d.total_prova > 0 ? (novosAcertos / d.total_prova) * 100 : d.perc_prova;
                        itens.push({
                            disciplina_id: d.disciplina_id,
                            nome: d.nome,
                            grupo_conhecimento: d.grupo_conhecimento,
                            acertosAtuais: d.acertos_prova,
                            errosAtuais: d.erros_prova,
                            percAtual: d.perc_prova,
                            corrigir,
                            novosAcertos,
                            novosErros,
                            novoPerc,
                            ganhoPontos: ganho
                        });
                        totalCorrigidos += corrigir;
                        restante = Math.max(0, restante - ganho);
                    }
                }

                const notaProjetada = notaAtual + (totalCorrigidos * ganhoPorErro);
                return {
                    metaNota,
                    faltaPontos: falta,
                    itens,
                    totalCorrigidos,
                    notaProjetada,
                    atingiu: notaProjetada >= metaNota,
                    deficitRestante: Math.max(0, metaNota - notaProjetada)
                };
            };

            const planoMin = minAprovado > 0 ? gerarPlano(minAprovado) : null;
            const planoMax = maxAprovado > 0 ? gerarPlano(maxAprovado) : null;

            let errosSimulados = 0;
            const disciplinasSimulador = [...rankingNotasProva.value]
                .sort((a, b) => {
                    if (b.erros_prova !== a.erros_prova) return b.erros_prova - a.erros_prova;
                    return a.perc_prova - b.perc_prova;
                })
                .map(d => {
                    const ajusteRaw = Number(simulacaoAjustes.value[d.disciplina_id]) || 0;
                    const ajuste = Math.max(0, Math.min(d.erros_prova, ajusteRaw));
                    errosSimulados += ajuste;
                    const novosAcertos = d.acertos_prova + ajuste;
                    const novosErros = d.erros_prova - ajuste;
                    const novoPerc = d.total_prova > 0 ? (novosAcertos / d.total_prova) * 100 : d.perc_prova;
                    return {
                        ...d,
                        ajuste,
                        novosAcertos,
                        novosErros,
                        novoPerc,
                        novaCor: corFaixaRendimento(novoPerc),
                        ganhoPontos: ajuste * ganhoPorErro
                    };
                });

            const pontosGanhos = errosSimulados * ganhoPorErro;
            const notaSimulada = notaAtual + pontosGanhos;
            const percSimulado = totalPontos > 0 ? (notaSimulada / totalPontos) * 100 : 0;

            let statusSimulado = 'Abaixo do Corte';
            let statusClasse = 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
            if (maxAprovado > 0 && notaSimulada >= maxAprovado) {
                statusSimulado = 'Atingiu Máx. Aprovado';
                statusClasse = 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
            } else if (minAprovado > 0 && notaSimulada >= minAprovado) {
                statusSimulado = 'Atingiu Mín. Aprovado';
                statusClasse = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
            } else if (notaCorte > 0 && notaSimulada >= notaCorte) {
                statusSimulado = 'Acima da Nota de Corte';
                statusClasse = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
            }

            return {
                notaAtual,
                notaCorte,
                minAprovado,
                maxAprovado,
                totalPontos,
                totalAcertosProva,
                totalErrosProva,
                ganhoPorErro,
                faltaCorte: Math.max(0, notaCorte - notaAtual),
                faltaMin: Math.max(0, minAprovado - notaAtual),
                faltaMax: Math.max(0, maxAprovado - notaAtual),
                planoMin,
                planoMax,
                disciplinasSimulador,
                errosSimulados,
                pontosGanhos,
                notaSimulada,
                percSimulado,
                statusSimulado,
                statusClasse
            };
        });

        const aplicarPlanoSimulacao = (tipo) => {
            if (!simuladorRaioX.value) return;
            const plano = tipo === 'max' ? simuladorRaioX.value.planoMax : simuladorRaioX.value.planoMin;
            const novo = {};
            if (plano && plano.itens) {
                plano.itens.forEach(item => {
                    novo[item.disciplina_id] = item.corrigir;
                });
            }
            simulacaoAjustes.value = novo;
        };

        const ajustarErroSimulacao = (disciplinaId, delta, maxErros) => {
            const atual = Number(simulacaoAjustes.value[disciplinaId]) || 0;
            const prox = Math.max(0, Math.min(maxErros, atual + delta));
            simulacaoAjustes.value = { ...simulacaoAjustes.value, [disciplinaId]: prox };
        };

        const resetarSimulacao = () => {
            simulacaoAjustes.value = {};
        };

        const quadrantesRaioX = computed(() => {
            const quad = {
                dominado: [],
                eficienciaAlta: [],
                eficienciaBaixa: [],
                lacuna: []
            };

            if (!resultadoAtual.value || !resultadoAtual.value.desempenho_disciplinas) return quad;

            const tempos = resultadoAtual.value.desempenho_disciplinas.map(d => d.horas_dedicadas).sort((a, b) => a - b);
            const medianaTempo = tempos.length > 0 ? tempos[Math.floor(tempos.length / 2)] : 0;
            const tempoCorte = medianaTempo > 0 ? medianaTempo : 5.0;

            resultadoAtual.value.desempenho_disciplinas.forEach(d => {
                if (d.horas_dedicadas === 0 && d.questoes_resolvidas === 0 && (!d.acertos_prova_perc || d.acertos_prova_perc === 0)) return;
                const acerto = (d.acertos_prova_perc !== undefined && d.acertos_prova_perc !== null && d.acertos_prova_perc > 0)
                    ? d.acertos_prova_perc
                    : (d.percentual_acerto || 0);

                if (d.horas_dedicadas >= tempoCorte && acerto >= 70) quad.dominado.push(d);
                else if (d.horas_dedicadas < tempoCorte && acerto >= 70) quad.eficienciaAlta.push(d);
                else if (d.horas_dedicadas >= tempoCorte && acerto < 70) quad.eficienciaBaixa.push(d);
                else quad.lacuna.push(d);
            });
            return quad;
        });

        const resumoProvasAvulsas = computed(() => {
            const list = resultadosAvulsos.value || [];
            if (list.length === 0) {
                return {
                    ultimaNota: { valor: '-', sub: 'Nenhuma prova registrada', status: 'neutro' },
                    distanciaCorte: { valor: '-', sub: 'Sem dados de corte', status: 'neutro' },
                    melhorDesempenho: { valor: '-', sub: 'Aguardando registros', status: 'neutro' },
                    pontoMelhoria: { valor: '-', sub: 'Aguardando registros', status: 'neutro' }
                };
            }

            const ordenadas = [...list].sort((a, b) => {
                const dA = a.data_prova ? String(a.data_prova).trim() : '';
                const dB = b.data_prova ? String(b.data_prova).trim() : '';
                if (!dA && !dB) return (a.id || 0) - (b.id || 0);
                if (!dA) return -1;
                if (!dB) return 1;
                return dA.localeCompare(dB);
            });

            const ultima = ordenadas[ordenadas.length - 1];
            const notaUltima = Number(ultima.nota_final) || 0;
            const totalPtsUltima = Number(ultima.total_pontos_prova) || 0;
            let ultimaPerc = totalPtsUltima > 0 ? ((notaUltima / totalPtsUltima) * 100).toFixed(1).replace('.', ',') + '%' : `${notaUltima} pts`;
            const ultimaSub = ultima.nome_prova || (ultima.data_prova ? formatarData(ultima.data_prova) : 'Prova recente');

            let distCorteVal = '-';
            let distCorteSub = 'Corte não informado';
            let distStatus = 'neutro';
            if (ultima.nota_corte !== null && ultima.nota_corte !== undefined && ultima.nota_corte !== '') {
                const corte = Number(ultima.nota_corte);
                if (totalPtsUltima > 0) {
                    const diff = ((notaUltima - corte) / totalPtsUltima) * 100;
                    distCorteVal = (diff >= 0 ? '+' : '') + diff.toFixed(1).replace('.', ',') + '%';
                    distStatus = diff >= 0 ? 'positivo' : 'negativo';
                    distCorteSub = diff >= 0 ? 'Acima da nota de corte' : 'Abaixo da nota de corte';
                } else if (corte > 0) {
                    const diff = ((notaUltima / corte) - 1) * 100;
                    distCorteVal = (diff >= 0 ? '+' : '') + diff.toFixed(1).replace('.', ',') + '%';
                    distStatus = diff >= 0 ? 'positivo' : 'negativo';
                    distCorteSub = diff >= 0 ? 'Acima da nota de corte' : 'Abaixo da nota de corte';
                }
            }

            let melhor = null;
            let melhorPerc = -1;
            ordenadas.forEach(p => {
                const n = Number(p.nota_final) || 0;
                const tot = Number(p.total_pontos_prova) || 0;
                const perc = tot > 0 ? (n / tot) * 100 : n;
                if (perc > melhorPerc) {
                    melhorPerc = perc;
                    melhor = p;
                }
            });
            const melhorVal = melhor ? (Number(melhor.total_pontos_prova) > 0 ? melhorPerc.toFixed(1).replace('.', ',') + '%' : `${melhorPerc} pts`) : '-';
            const melhorSub = melhor ? melhor.nome_prova : '-';

            let totalAcBas = 0, totalErBas = 0, totalAcEsp = 0, totalErEsp = 0;
            ordenadas.forEach(p => {
                totalAcBas += Number(p.acertos_basicos) || 0;
                totalErBas += Number(p.erros_basicos) || 0;
                totalAcEsp += Number(p.acertos_especificos) || 0;
                totalErEsp += Number(p.erros_especificos) || 0;
            });
            const basTotal = totalAcBas + totalErBas;
            const espTotal = totalAcEsp + totalErEsp;
            const percBas = basTotal > 0 ? (totalAcBas / basTotal) * 100 : null;
            const percEsp = espTotal > 0 ? (totalAcEsp / espTotal) * 100 : null;

            let pontoMelhoriaVal = '-';
            let pontoMelhoriaSub = 'Dados insuficientes';
            if (percBas !== null && percEsp !== null) {
                if (percBas < percEsp) {
                    pontoMelhoriaVal = `Básicos (${percBas.toFixed(0)}%)`;
                    pontoMelhoriaSub = `Abaixo de Específicos (${percEsp.toFixed(0)}%)`;
                } else if (percEsp < percBas) {
                    pontoMelhoriaVal = `Específicos (${percEsp.toFixed(0)}%)`;
                    pontoMelhoriaSub = `Abaixo de Básicos (${percBas.toFixed(0)}%)`;
                } else {
                    pontoMelhoriaVal = `Equilibrado (${percBas.toFixed(0)}%)`;
                    pontoMelhoriaSub = 'Básicos e Específicos equilibrados';
                }
            } else if (percBas !== null) {
                pontoMelhoriaVal = `Básicos (${percBas.toFixed(0)}%)`;
                pontoMelhoriaSub = 'Apenas básicos informados';
            } else if (percEsp !== null) {
                pontoMelhoriaVal = `Específicos (${percEsp.toFixed(0)}%)`;
                pontoMelhoriaSub = 'Apenas específicos informados';
            }

            return {
                ultimaNota: { valor: ultimaPerc, sub: ultimaSub, status: 'info' },
                distanciaCorte: { valor: distCorteVal, sub: distCorteSub, status: distStatus },
                melhorDesempenho: { valor: melhorVal, sub: melhorSub, status: 'positivo' },
                pontoMelhoria: { valor: pontoMelhoriaVal, sub: pontoMelhoriaSub, status: 'alerta' }
            };
        });

        // ==========================================
        // 4. FORMATADORES E HELPERS VISUAIS
        // ==========================================
        const formatarTempoTimer = (s) => {
            const hrs = Math.floor(s / 3600);
            const mins = Math.floor((s % 3600) / 60);
            const secs = s % 60;
            return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        };

        const formatarHorasDecimais = (h) => {
            if (!h) return '0h';
            return Number(h).toFixed(1) + 'h';
        };

        const formatarData = (isoStr) => {
            if (!isoStr) return '';
            const p = String(isoStr).split('-');
            if (p.length >= 3) return `${p[2].substring(0, 2)}/${p[1]}`;
            return isoStr;
        };

        const formatarDataCurta = (isoStr) => {
            if (!isoStr) return '';
            const p = String(isoStr).split('-');
            if (p.length >= 3) {
                const day = p[2].includes('T') ? p[2].split('T')[0] : p[2].substring(0, 2);
                return `${day}/${p[1]}/${p[0]}`;
            }
            return isoStr;
        };

        const formatarTituloTopico = (t) => {
            if (!t) return '';
            const tit = (t.titulo || '').trim();
            let base = tit;
            if (!/^\d+(\.\d+)*\.\s+/.test(tit)) {
                const m = tit.match(/^(\d+(\.\d+)*)\s+(.*)$/);
                if (m) base = `${m[1]}. ${m[3]}`;
            }
            const badges = [];
            if (t.prioridade === 1) badges.push('⚡ P1');
            else if (t.prioridade === 2) badges.push('⭐ P2');
            else if (t.prioridade === 3) badges.push('🔹 P3');
            if (t.mais_cobrado) badges.push('🔥');
            const obsSalva = t.ultima_observacao || (mapaObservacoesPorTopico.value && mapaObservacoesPorTopico.value[Number(t.id)]?.ultima_observacao);
            if (obsSalva) badges.push('📝 Com anotação');

            return badges.length > 0 ? `[${badges.join(' ')}] ${base}` : base;
        };

        const formatarPercentualBR = (val) => {
            if (val === null || val === undefined || isNaN(val)) return '-';
            const num = Number(val);
            const s = num.toFixed(2);
            if (s.endsWith('.00')) return num.toFixed(0) + '%';
            if (s.endsWith('0')) return num.toFixed(1).replace('.', ',') + '%';
            return num.toFixed(2).replace('.', ',') + '%';
        };

        const badgeTaxaAcertoBg = (perc) => {
            if (perc >= 80) return 'bg-emerald-50 dark:bg-[#34D399]/15 text-emerald-700 dark:text-[#34D399] border-emerald-200 dark:border-[#34D399]/30';
            if (perc >= 60) return 'bg-amber-50 dark:bg-[#FBBF24]/15 text-amber-700 dark:text-[#FBBF24] border-amber-200 dark:border-[#FBBF24]/30';
            return 'bg-rose-50 dark:bg-[#F87171]/15 text-rose-700 dark:text-[#F87171] border-rose-200 dark:border-[#F87171]/30';
        };

        const badgeSaudeAcerto = (perc) => {
            const p = Number(perc || 0);
            if (p >= 86) return 'text-blue-600 dark:text-blue-400';
            if (p >= 75) return 'text-emerald-600 dark:text-emerald-400';
            if (p >= 65) return 'text-amber-600 dark:text-amber-400';
            return 'text-rose-600 dark:text-rose-400';
        };

        const badgeProgressoVisto = (perc) => {
            const p = Number(perc || 0);
            if (p >= 100) return 'text-emerald-600 dark:text-emerald-400';
            if (p >= 50) return 'text-blue-600 dark:text-blue-400';
            return 'text-indigo-600 dark:text-indigo-400';
        };

        const badgeTextTaxa = (perc) => {
            if (perc >= 80) return 'text-emerald-600 dark:text-[#34D399] font-extrabold';
            if (perc >= 60) return 'text-amber-600 dark:text-[#FBBF24] font-extrabold';
            return 'text-rose-600 dark:text-[#F87171] font-extrabold';
        };

        const getAproveitamentoClasses = (perc) => {
            if (perc >= 80) return { bg: 'from-emerald-500/20 to-emerald-600/20', text: 'text-emerald-500 dark:text-[#34D399]', border: 'border-emerald-500/30 dark:border-[#34D399]/40' };
            if (perc >= 60) return { bg: 'from-blue-500/20 to-blue-600/20', text: 'text-blue-500 dark:text-[#60A5FA]', border: 'border-blue-500/30 dark:border-[#60A5FA]/40' };
            if (perc >= 40) return { bg: 'from-amber-500/20 to-amber-600/20', text: 'text-amber-500 dark:text-[#FBBF24]', border: 'border-amber-500/30 dark:border-[#FBBF24]/40' };
            return { bg: 'from-rose-500/20 to-rose-600/20', text: 'text-rose-500 dark:text-[#F87171]', border: 'border-rose-500/30 dark:border-[#F87171]/40' };
        };

        const getNomeDisciplina = (id) => {
            const d = todasDisciplinas.value.find(x => x.id === id);
            if (d) return d.nome;
            for (const ed of editais.value) {
                const found = (ed.disciplinas || []).find(x => x.id === id);
                if (found) return found.nome;
            }
            return `ID: ${id}`;
        };

        const getNomeTopico = (topicoId) => {
            if (!topicoId) return '';
            const idNum = Number(topicoId);
            for (const d of (todasDisciplinas.value || [])) {
                const t = (d.topicos || []).find(x => Number(x.id) === idNum);
                if (t) return t.titulo;
            }
            for (const ed of (editais.value || [])) {
                for (const d of (ed.disciplinas || [])) {
                    const t = (d.topicos || []).find(x => Number(x.id) === idNum);
                    if (t) return t.titulo;
                }
            }
            return '';
        };

        const toggleVerticalizado = (id) => {
            verticalizadoAberto.value[id] = !verticalizadoAberto.value[id];
        };

        const toggleResumoTrilhaIA = () => {
            mostrarResumoTrilhaIA.value = !mostrarResumoTrilhaIA.value;
        };

        const getTopicosFiltradosEOrdenados = (disc) => {
            if (!disc || !disc.topicos) return [];
            let lista = [...disc.topicos];
            
            // Filtro (se o usuário selecionou apenas Mais Cobrados, Prioritários, P1 ou Pendentes)
            const f = filtroVerticalizado.value[disc.id] || 'todos';
            if (f === 'mais_cobrados') {
                lista = lista.filter(t => t.mais_cobrado);
            } else if (f === 'prioritarios') {
                lista = lista.filter(t => (t.prioridade !== null && t.prioridade !== undefined) || t.mais_cobrado);
            } else if (f === 'p1') {
                lista = lista.filter(t => t.prioridade === 1);
            } else if (f === 'pendentes') {
                lista = lista.filter(t => !t.visto && !t.concluido);
            }

            // Modo de ordenação: 'trilha' (padrão quando a trilha IA está ativa: Pré-requisitos + Pareto P1->P2->P3) ou 'edital'
            const modoOrd = ordenacaoVerticalizado.value[disc.id] || 'trilha';

            if (modoOrd === 'trilha') {
                const getPesoPrioridade = (t) => {
                    if (t.prioridade === 1) return 1;
                    if (t.mais_cobrado && t.prioridade === 2) return 2;
                    if (t.prioridade === 2) return 3;
                    if (t.mais_cobrado) return 4;
                    if (t.prioridade === 3) return 5;
                    return 6;
                };
                lista.sort((a, b) => {
                    const ta = (a.ordem_trilha !== undefined && a.ordem_trilha !== null) ? Number(a.ordem_trilha) : 999999;
                    const tb = (b.ordem_trilha !== undefined && b.ordem_trilha !== null) ? Number(b.ordem_trilha) : 999999;
                    if (ta !== tb) return ta - tb;
                    const pa = getPesoPrioridade(a);
                    const pb = getPesoPrioridade(b);
                    if (pa !== pb) return pa - pb;
                    const oa = (a.ordem !== undefined && a.ordem !== null) ? Number(a.ordem) : Number(a.id || 0);
                    const ob = (b.ordem !== undefined && b.ordem !== null) ? Number(b.ordem) : Number(b.id || 0);
                    return oa - ob;
                });
            } else {
                // Preserva rigorosamente a ordem natural do edital
                lista.sort((a, b) => {
                    const oa = (a.ordem !== undefined && a.ordem !== null) ? Number(a.ordem) : Number(a.id || 0);
                    const ob = (b.ordem !== undefined && b.ordem !== null) ? Number(b.ordem) : Number(b.id || 0);
                    if (oa !== ob) return oa - ob;
                    return (a.titulo || '').localeCompare(b.titulo || '', undefined, { numeric: true, sensitivity: 'base' });
                });
            }

            return lista;
        };

        const setFiltroVerticalizado = (discId, tipo) => {
            filtroVerticalizado.value[discId] = tipo;
        };

        const setOrdenacaoVerticalizado = (discId, modo) => {
            ordenacaoVerticalizado.value[discId] = modo;
        };

        const toggleMaisCobrado = async (topico) => {
            const novoValor = !topico.mais_cobrado;
            topico.mais_cobrado = novoValor;

            sincronizarTopicoEmEstado(topico.id, { mais_cobrado: novoValor });

            try {
                const res = await fetch(`/api/editais/topicos/${topico.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mais_cobrado: novoValor })
                });
                if (!res.ok) throw new Error('Falha ao salvar no banco');
                mostrarAlerta(novoValor ? 'Tópico destacado como Mais Cobrado 🔥' : 'Destaque de Mais Cobrado removido', 'sucesso');
            } catch (e) {
                console.error(e);
                topico.mais_cobrado = !novoValor;
                sincronizarTopicoEmEstado(topico.id, { mais_cobrado: !novoValor });
                mostrarAlerta('Erro ao salvar alteração no banco.', 'erro');
            }
        };

        const alterarPrioridadeTopico = async (topico, valor) => {
            const novaPrioridade = (valor === '' || valor === null || valor === undefined) ? null : parseInt(valor);
            const prioridadeAnterior = topico.prioridade;
            topico.prioridade = novaPrioridade;

            sincronizarTopicoEmEstado(topico.id, { prioridade: novaPrioridade });

            try {
                const res = await fetch(`/api/editais/topicos/${topico.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prioridade: novaPrioridade })
                });
                if (!res.ok) throw new Error('Falha ao salvar no banco');
                mostrarAlerta(novaPrioridade ? `Prioridade P${novaPrioridade} definida para o tópico!` : 'Prioridade removida.', 'sucesso');
            } catch (e) {
                console.error(e);
                topico.prioridade = prioridadeAnterior;
                sincronizarTopicoEmEstado(topico.id, { prioridade: prioridadeAnterior });
                mostrarAlerta('Erro ao persistir prioridade no banco.', 'erro');
            }
        };

        const toggleConcluidoTopico = async (topico) => {
            const novoValor = !topico.concluido;
            topico.concluido = novoValor;
            if (novoValor) topico.visto = true;

            sincronizarTopicoEmEstado(topico.id, { concluido: novoValor, visto: topico.visto });

            try {
                const res = await fetch(`/api/editais/topicos/${topico.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ concluido: novoValor })
                });
                if (!res.ok) throw new Error('Falha ao salvar');
                mostrarAlerta(novoValor ? 'Tópico marcado como concluído! ✅' : 'Tópico marcado como pendente.', 'sucesso');
            } catch (e) {
                console.error(e);
                topico.concluido = !novoValor;
                mostrarAlerta('Erro ao persistir status.', 'erro');
            }
        };

        const sincronizarTopicoEmEstado = (topicoId, updates) => {
            const atualizarEmLista = (lista) => {
                if (!lista) return;
                const item = lista.find(t => t.id === topicoId);
                if (item) Object.assign(item, updates);
            };

            if (todasDisciplinas.value) {
                todasDisciplinas.value.forEach(d => atualizarEmLista(d.topicos));
            }
            if (editais.value) {
                editais.value.forEach(ed => (ed.disciplinas || []).forEach(d => atualizarEmLista(d.topicos)));
            }
            if (editalVerticalizadoData.value) {
                (editalVerticalizadoData.value.BASICOS || []).forEach(d => atualizarEmLista(d.topicos));
                (editalVerticalizadoData.value.ESPECIFICOS || []).forEach(d => atualizarEmLista(d.topicos));
                (editalVerticalizadoData.value.TRILHA_COMPLETA || []).forEach(d => atualizarEmLista(d.topicos));

                // Recalcula as métricas de Pareto e prioridades em tempo real no estado local
                if (editalVerticalizadoData.value.metricas_pareto) {
                    const todasDiscs = [
                        ...(editalVerticalizadoData.value.BASICOS || []),
                        ...(editalVerticalizadoData.value.ESPECIFICOS || [])
                    ];
                    let totTop = 0, totVistos = 0;
                    let mc = 0, mcV = 0, p1 = 0, p1V = 0, p2 = 0, p2V = 0, p3 = 0, p3V = 0;
                    for (const d of todasDiscs) {
                        for (const t of (d.topicos || [])) {
                            totTop++;
                            const isVisto = Boolean(t.visto || t.concluido);
                            if (isVisto) totVistos++;
                            if (t.mais_cobrado) { mc++; if (isVisto) mcV++; }
                            if (t.prioridade === 1) { p1++; if (isVisto) p1V++; }
                            if (t.prioridade === 2) { p2++; if (isVisto) p2V++; }
                            if (t.prioridade === 3) { p3++; if (isVisto) p3V++; }
                        }
                    }
                    const mp = editalVerticalizadoData.value.metricas_pareto;
                    mp.total_topicos = totTop;
                    mp.topicos_vistos = totVistos;
                    mp.total_mais_cobrados = mc;
                    mp.perc_mais_cobrados = totTop > 0 ? Number((mc / totTop * 100).toFixed(1)) : 0;
                    mp.vistos_mais_cobrados = mcV;
                    mp.total_p1 = p1;
                    mp.perc_p1 = totTop > 0 ? Number((p1 / totTop * 100).toFixed(1)) : 0;
                    mp.vistos_p1 = p1V;
                    mp.total_p2 = p2;
                    mp.perc_p2 = totTop > 0 ? Number((p2 / totTop * 100).toFixed(1)) : 0;
                    mp.vistos_p2 = p2V;
                    mp.total_p3 = p3;
                    mp.perc_p3 = totTop > 0 ? Number((p3 / totTop * 100).toFixed(1)) : 0;
                    mp.vistos_p3 = p3V;
                    mp.total_nucleo_pareto = p1 + p2;
                }
            }
        };

        const ordenarTopicosPorTrilha = (listaTopicos) => {
            return [...listaTopicos].sort((a, b) => {
                const ta = (a.ordem_trilha !== undefined && a.ordem_trilha !== null) ? Number(a.ordem_trilha) : 999999;
                const tb = (b.ordem_trilha !== undefined && b.ordem_trilha !== null) ? Number(b.ordem_trilha) : 999999;
                if (ta !== tb) return ta - tb;
                const getPeso = (t) => {
                    if (t.prioridade === 1) return 1;
                    if (t.mais_cobrado && t.prioridade === 2) return 2;
                    if (t.prioridade === 2) return 3;
                    if (t.mais_cobrado) return 4;
                    if (t.prioridade === 3) return 5;
                    return 6;
                };
                const pa = getPeso(a);
                const pb = getPeso(b);
                if (pa !== pb) return pa - pb;
                return (a.ordem || 0) - (b.ordem || 0);
            });
        };

        const mapaObservacoesPorTopico = computed(() => {
            const mapa = {};
            const listaSessoes = [...(sessoes.value || [])].sort((a, b) => {
                const da = a.data || '';
                const db = b.data || '';
                if (da !== db) return db.localeCompare(da);
                return (b.id || 0) - (a.id || 0);
            });

            for (const s of listaSessoes) {
                if (!s || !s.topico_id) continue;
                const txt = (s.observacoes || '').trim();
                if (!txt) continue;
                const tid = Number(s.topico_id);
                if (!mapa[tid]) {
                    mapa[tid] = {
                        topico_id: tid,
                        disciplina_id: Number(s.disciplina_id),
                        ultima_observacao: txt,
                        ultima_observacao_data: s.data || null,
                        ultima_observacao_sessao_id: s.id || null,
                        percentual_acerto: s.percentual_acerto,
                        qtd_questoes_total: s.qtd_questoes_total,
                        qtd_acertos: s.qtd_acertos,
                        tempo_estudado_minutos: s.tempo_estudado_minutos,
                        is_revisao_anki: Boolean(s.is_revisao_anki),
                        historico: []
                    };
                }
                mapa[tid].historico.push({
                    sessao_id: s.id,
                    data: s.data,
                    observacoes: txt,
                    percentual_acerto: s.percentual_acerto,
                    qtd_questoes_total: s.qtd_questoes_total,
                    is_revisao_anki: Boolean(s.is_revisao_anki)
                });
            }

            if (editalVerticalizadoData.value) {
                const discs = [
                    ...(editalVerticalizadoData.value.BASICOS || []),
                    ...(editalVerticalizadoData.value.ESPECIFICOS || [])
                ];
                for (const d of discs) {
                    for (const t of (d.topicos || [])) {
                        const tid = Number(t.id);
                        const txt = (t.ultima_observacao || '').trim();
                        if (txt && !mapa[tid]) {
                            mapa[tid] = {
                                topico_id: tid,
                                disciplina_id: Number(d.id),
                                ultima_observacao: txt,
                                ultima_observacao_data: t.ultima_observacao_data || t.ultima_data || null,
                                ultima_observacao_sessao_id: t.ultima_observacao_sessao_id || null,
                                percentual_acerto: t.percentual,
                                qtd_questoes_total: t.resolvidas,
                                historico: Array.isArray(t.historico_observacoes) ? t.historico_observacoes : [{
                                    sessao_id: t.ultima_observacao_sessao_id,
                                    data: t.ultima_observacao_data || t.ultima_data,
                                    observacoes: txt,
                                    percentual_acerto: t.percentual,
                                    qtd_questoes_total: t.resolvidas
                                }]
                            };
                        }
                    }
                }
            }

            if (cicloAtivo.value && Array.isArray(cicloAtivo.value.blocos)) {
                for (const b of cicloAtivo.value.blocos) {
                    const pt = b.proximo_topico;
                    if (pt && pt.id && (pt.ultima_observacao || '').trim()) {
                        const tid = Number(pt.id);
                        if (!mapa[tid]) {
                            mapa[tid] = {
                                topico_id: tid,
                                disciplina_id: Number(pt.disciplina_id || b.disciplina_id),
                                ultima_observacao: pt.ultima_observacao.trim(),
                                ultima_observacao_data: pt.ultima_observacao_data || null,
                                ultima_observacao_sessao_id: pt.ultima_observacao_sessao_id || null,
                                percentual_acerto: pt.taxa_acerto_perc ?? null,
                                qtd_questoes_total: null,
                                historico: [{
                                    sessao_id: pt.ultima_observacao_sessao_id,
                                    data: pt.ultima_observacao_data,
                                    observacoes: pt.ultima_observacao.trim()
                                }]
                            };
                        }
                    }
                }
            }

            return mapa;
        });

        const mapaUltimaObservacaoPorDisciplina = computed(() => {
            const mapaDisc = {};
            const listaSessoes = [...(sessoes.value || [])].sort((a, b) => {
                const da = a.data || '';
                const db = b.data || '';
                if (da !== db) return db.localeCompare(da);
                return (b.id || 0) - (a.id || 0);
            });

            for (const s of listaSessoes) {
                if (!s || !s.disciplina_id) continue;
                const txt = (s.observacoes || '').trim();
                if (!txt) continue;
                const did = Number(s.disciplina_id);
                if (!mapaDisc[did]) {
                    mapaDisc[did] = {
                        disciplina_id: did,
                        topico_id: s.topico_id ? Number(s.topico_id) : null,
                        topico_titulo: s.topico_id ? getNomeTopico(s.topico_id) : 'Estudo Geral da Disciplina',
                        ultima_observacao: txt,
                        ultima_observacao_data: s.data || null,
                        ultima_observacao_sessao_id: s.id || null,
                        percentual_acerto: s.percentual_acerto,
                        qtd_questoes_total: s.qtd_questoes_total,
                        is_revisao_anki: Boolean(s.is_revisao_anki)
                    };
                }
            }
            return mapaDisc;
        });

        const getObservacaoTopico = (topicoOuId) => {
            if (!topicoOuId) return null;
            const tid = typeof topicoOuId === 'object' ? Number(topicoOuId.id || topicoOuId.topico_id) : Number(topicoOuId);
            if (!tid || isNaN(tid)) return null;
            const infoMapa = mapaObservacoesPorTopico.value[tid];
            if (infoMapa && infoMapa.ultima_observacao) {
                return {
                    ...infoMapa,
                    topico_titulo: infoMapa.topico_titulo || (typeof topicoOuId === 'object' ? (topicoOuId.titulo || topicoOuId.topico_titulo) : '') || getNomeTopico(tid)
                };
            }
            if (typeof topicoOuId === 'object' && (topicoOuId.ultima_observacao || '').trim()) {
                return {
                    topico_id: tid,
                    topico_titulo: topicoOuId.titulo || topicoOuId.topico_titulo || getNomeTopico(tid),
                    ultima_observacao: topicoOuId.ultima_observacao.trim(),
                    ultima_observacao_data: topicoOuId.ultima_observacao_data || topicoOuId.ultima_data || null,
                    ultima_observacao_sessao_id: topicoOuId.ultima_observacao_sessao_id || null,
                    percentual_acerto: topicoOuId.percentual ?? topicoOuId.taxa_acerto_perc ?? null,
                    qtd_questoes_total: topicoOuId.resolvidas ?? topicoOuId.questoes_resolvidas ?? null,
                    historico: Array.isArray(topicoOuId.historico_observacoes) ? topicoOuId.historico_observacoes : []
                };
            }
            return null;
        };

        const getUltimaObservacaoDisciplina = (discId) => {
            if (!discId) return null;
            return mapaUltimaObservacaoPorDisciplina.value[Number(discId)] || null;
        };

        const observacaoTopicoSelecionadoNoModal = computed(() => {
            const tid = formSessao.value?.topico_id;
            if (!tid) return null;
            const obsTop = getObservacaoTopico(tid);
            if (obsTop && obsTop.ultima_observacao) {
                return { ...obsTop, eh_do_topico_selecionado: true };
            }
            return null;
        });

        const getTopicosDaDisciplinaPorId = (discId) => {
            if (!discId) return [];
            const numId = Number(discId);
            if (editalVerticalizadoData.value) {
                const todosDiscs = [
                    ...(editalVerticalizadoData.value.BASICOS || []),
                    ...(editalVerticalizadoData.value.ESPECIFICOS || []),
                    ...(editalVerticalizadoData.value.TRILHA_COMPLETA || [])
                ];
                const d = todosDiscs.find(x => Number(x.id) === numId);
                if (d && Array.isArray(d.topicos) && d.topicos.length > 0) {
                    return ordenarTopicosPorTrilha(d.topicos);
                }
            }
            const dLocal = (todasDisciplinas.value || []).find(x => Number(x.id) === numId);
            if (dLocal && Array.isArray(dLocal.topicos) && dLocal.topicos.length > 0) {
                return ordenarTopicosPorTrilha(dLocal.topicos);
            }
            if (editais.value) {
                for (const ed of editais.value) {
                    const dEd = (ed.disciplinas || []).find(x => Number(x.id) === numId);
                    if (dEd && Array.isArray(dEd.topicos) && dEd.topicos.length > 0) {
                        return ordenarTopicosPorTrilha(dEd.topicos);
                    }
                }
            }
            return [];
        };

        const topicosDaDisciplinaBlocoAtual = computed(() => {
            if (!blocoAtual.value || !blocoAtual.value.disciplina_id) return [];
            if (blocoAtual.value.disciplina?.categoria === 'REVISAO_ANKI') return [];
            return getTopicosDaDisciplinaPorId(blocoAtual.value.disciplina_id);
        });

        const getProximoTopicoTrilha = (discId) => {
            if (!discId) return null;
            const numId = Number(discId);
            let topicos = [];
            if (editalVerticalizadoData.value) {
                const todosDiscs = [
                    ...(editalVerticalizadoData.value.BASICOS || []),
                    ...(editalVerticalizadoData.value.ESPECIFICOS || []),
                    ...(editalVerticalizadoData.value.TRILHA_COMPLETA || [])
                ];
                const d = todosDiscs.find(x => Number(x.id) === numId);
                if (d && d.topicos && d.topicos.length > 0) {
                    topicos = d.topicos;
                } else if (d && d.proximo_topico) {
                    return d.proximo_topico;
                }
            }

            // Se o edital verticalizado ainda estiver carregando, usa o próximo tópico já calculado no bloco do ciclo ativo
            if ((!topicos || topicos.length === 0) && cicloAtivo.value && cicloAtivo.value.blocos) {
                const blocoDisc = cicloAtivo.value.blocos.find(b => Number(b.disciplina_id) === numId);
                if (blocoDisc && blocoDisc.proximo_topico) return blocoDisc.proximo_topico;
            }

            if (!topicos || topicos.length === 0) {
                const d = (todasDisciplinas.value || []).find(x => Number(x.id) === numId);
                if (d && d.topicos && d.topicos.length > 0) topicos = d.topicos;
            }

            if ((!topicos || topicos.length === 0) && editais.value) {
                for (const ed of editais.value) {
                    if (ed.disciplinas) {
                        const d = ed.disciplinas.find(x => Number(x.id) === numId);
                        if (d && d.topicos && d.topicos.length > 0) {
                            topicos = d.topicos;
                            break;
                        }
                    }
                }
            }

            if (!topicos || topicos.length === 0) return null;

            // 1. Verifica se o usuário selecionou/fixou um tópico em andamento para retomar nesta disciplina
            const topicoFixadoId = topicoSelecionadoManualPorDisciplina.value?.[numId];
            if (topicoFixadoId) {
                const topicoFixado = topicos.find(t => Number(t.id) === Number(topicoFixadoId));
                if (topicoFixado) {
                    const obsFix = getObservacaoTopico(topicoFixado);
                    return obsFix ? {
                        ...topicoFixado,
                        ultima_observacao: obsFix.ultima_observacao,
                        ultima_observacao_data: obsFix.ultima_observacao_data,
                        em_andamento_retomada: true
                    } : { ...topicoFixado, em_andamento_retomada: true };
                }
            }

            const vistosIds = new Set(
                (sessoes.value || [])
                    .filter(s => s && s.topico_id != null)
                    .map(s => Number(s.topico_id))
            );

            const ordenados = ordenarTopicosPorTrilha(topicos);
            const pendentes = ordenados.filter(t => !t.visto && !t.concluido && !vistosIds.has(Number(t.id)));
            const pool = pendentes.length > 0 ? pendentes : ordenados;

            const escolhido = pool[0] || null;
            if (!escolhido) return null;
            const obsEsc = getObservacaoTopico(escolhido);
            return obsEsc ? {
                ...escolhido,
                ultima_observacao: obsEsc.ultima_observacao,
                ultima_observacao_data: obsEsc.ultima_observacao_data
            } : escolhido;
        };

        const proximoTopicoBlocoAtual = computed(() => {
            if (!blocoAtual.value || !blocoAtual.value.disciplina_id) return null;
            if (blocoAtual.value.disciplina && blocoAtual.value.disciplina.categoria === 'REVISAO_ANKI') {
                const ptAnki = blocoAtual.value.proximo_topico || null;
                if (!ptAnki) return null;
                const obsAnki = getObservacaoTopico(ptAnki);
                return obsAnki ? {
                    ...ptAnki,
                    ultima_observacao: obsAnki.ultima_observacao,
                    ultima_observacao_data: obsAnki.ultima_observacao_data
                } : ptAnki;
            }
            return getProximoTopicoTrilha(blocoAtual.value.disciplina_id);
        });

        const observacaoBlocoAtualCiclo = computed(() => {
            const pt = proximoTopicoBlocoAtual.value;
            if (!pt) return null;
            const obsTopico = getObservacaoTopico(pt);
            if (obsTopico && obsTopico.ultima_observacao) {
                return {
                    ...obsTopico,
                    topico_id: Number(pt.id),
                    topico_titulo: pt.titulo || obsTopico.topico_titulo,
                    eh_do_topico_atual: true
                };
            }
            return null;
        });

        const selecionarTopicoNoCiclo = async (discId, topicoOuId) => {
            if (!discId) return;
            const numDiscId = Number(discId);
            if (!topicoOuId) {
                const copia = { ...(topicoSelecionadoManualPorDisciplina.value || {}) };
                delete copia[numDiscId];
                topicoSelecionadoManualPorDisciplina.value = copia;
                seletorTopicoCicloAberto.value = false;
                await persistirTopicoEmAndamentoNoServidor(numDiscId, null);
                return;
            }
            const tid = typeof topicoOuId === 'object' ? Number(topicoOuId.id || topicoOuId.topico_id) : Number(topicoOuId);
            if (!tid) return;
            topicoSelecionadoManualPorDisciplina.value = {
                ...(topicoSelecionadoManualPorDisciplina.value || {}),
                [numDiscId]: tid
            };
            seletorTopicoCicloAberto.value = false;
            await persistirTopicoEmAndamentoNoServidor(numDiscId, tid);
        };

        const concluirPendenciaTopicoNoCiclo = async (discId) => {
            if (!discId) return;
            const numDiscId = Number(discId);
            const copia = { ...(topicoSelecionadoManualPorDisciplina.value || {}) };
            delete copia[numDiscId];
            topicoSelecionadoManualPorDisciplina.value = copia;
            const ok = await persistirTopicoEmAndamentoNoServidor(numDiscId, null);
            if (ok) {
                mostrarAlerta('Tópico liberado! A trilha apontará o próximo tópico inédito da matéria.', 'sucesso');
            }
        };

        const toggleExpandirObservacaoSessao = () => {
            observacaoSessaoExpandida.value = !observacaoSessaoExpandida.value;
            if (observacaoSessaoExpandida.value) {
                nextTick(() => {
                    const el = document.getElementById('textarea-observacao-sessao');
                    if (el) el.focus();
                });
            }
        };

        const inserirTagObservacaoSessao = (prefixo) => {
            observacaoSessaoExpandida.value = true;
            const atual = (formSessao.value.observacoes || '').trim();
            if (!atual) {
                formSessao.value.observacoes = `${prefixo} `;
            } else if (!atual.endsWith('\n')) {
                formSessao.value.observacoes = `${atual}\n${prefixo} `;
            } else {
                formSessao.value.observacoes = `${atual}${prefixo} `;
            }
            nextTick(() => {
                const el = document.getElementById('textarea-observacao-sessao');
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                }
            });
        };

        const usarObservacaoAnteriorNoFormulario = (texto) => {
            if (!texto) return;
            observacaoSessaoExpandida.value = true;
            formSessao.value.observacoes = texto;
            nextTick(() => {
                const el = document.getElementById('textarea-observacao-sessao');
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                }
            });
        };

        const iniciarEstudoDoTopico = (disc, topico) => {
            let discId = null;
            if (typeof disc === 'number' || (typeof disc === 'string' && /^\d+$/.test(disc))) {
                discId = Number(disc);
            } else if (disc && disc.id) {
                discId = Number(disc.id);
            } else if (disc && disc.disciplina_id) {
                discId = Number(disc.disciplina_id);
            } else if (topico && topico.disciplina_id) {
                discId = Number(topico.disciplina_id);
            } else if (blocoAtual.value && blocoAtual.value.disciplina_id) {
                discId = Number(blocoAtual.value.disciplina_id);
            } else {
                discId = todasDisciplinas.value[0]?.id || '';
            }

            let topicoId = '';
            if (topico && topico.id) {
                topicoId = topico.id;
            } else if (typeof topico === 'number' || (typeof topico === 'string' && /^\d+$/.test(topico))) {
                topicoId = Number(topico);
            } else {
                const prox = getProximoTopicoTrilha(discId);
                topicoId = prox ? prox.id : '';
            }

            const blocoCorrespondente = (blocoAtual.value && Number(blocoAtual.value.disciplina_id) === Number(discId)) ? blocoAtual.value : null;

            formSessao.value = {
                id: null,
                disciplina_id: discId,
                bloco_ciclo_id: blocoCorrespondente ? blocoCorrespondente.id : null,
                topico_id: topicoId,
                tempo_estudado_minutos: timerSegundos.value >= 60 ? Math.round(timerSegundos.value / 60) : 60,
                qtd_questoes_total: 0,
                qtd_acertos: 0,
                qtd_erros: 0,
                is_revisao_anki: false,
                avancar_ciclo: !!blocoCorrespondente,
                observacoes: '',
                retomar_topico_no_ciclo: true,
                data: getDataHojeLocal()
            };
            observacaoSessaoExpandida.value = false;
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        };

        const onDisciplinaSessaoChange = () => {
            const dId = formSessao.value.disciplina_id;
            if (!dId) {
                formSessao.value.topico_id = '';
                return;
            }
            const prox = getProximoTopicoTrilha(Number(dId));
            formSessao.value.topico_id = prox ? prox.id : '';
        };

        const getTopicoRowClass = (topico) => {
            if (topico.mais_cobrado && topico.prioridade === 1) {
                return 'bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-transparent border-l-4 border-l-rose-500 dark:from-amber-500/25 dark:via-rose-500/20';
            }
            if (topico.mais_cobrado) {
                return 'bg-amber-500/10 dark:bg-amber-500/15 border-l-4 border-l-amber-500';
            }
            if (topico.prioridade === 1) {
                return 'bg-rose-500/10 dark:bg-rose-500/15 border-l-4 border-l-rose-500';
            }
            if (topico.prioridade === 2) {
                return 'bg-amber-500/5 dark:bg-amber-500/10 border-l-4 border-l-amber-400';
            }
            if (topico.prioridade === 3) {
                return 'bg-sky-500/5 dark:bg-sky-500/10 border-l-4 border-l-sky-400';
            }
            return 'border-l-4 border-l-transparent hover:bg-slate-50 dark:hover:bg-[#1B2638]/50';
        };

        const badgePrioridadeSelectClass = (p) => {
            if (p === 1) return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40';
            if (p === 2) return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40';
            if (p === 3) return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40';
            return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-[#1E293B] dark:text-[#94A3B8] dark:border-[#334155]';
        };

        // ==========================================
        // 5. CONTROLE DO TIMER
        // ==========================================
        const toggleTimer = () => {
            if (timerRodando.value) {
                if (timerInterval) {
                    clearInterval(timerInterval);
                    timerInterval = null;
                }
                timerRodando.value = false;
            } else {
                timerRodando.value = true;
                if (timerInterval) clearInterval(timerInterval);
                timerInterval = setInterval(() => {
                    timerSegundos.value++;
                }, 1000);
            }
        };

        const resetTimer = () => {
            if (timerInterval) {
                clearInterval(timerInterval);
                timerInterval = null;
            }
            timerRodando.value = false;
            timerSegundos.value = 0;
        };

        // ==========================================
        // 6. CÁLCULOS E ESTATÍSTICAS LOCAIS
        // ==========================================
        function getEstatisticasDisciplina(id) {
            let qtd = 0;
            let acertos = 0;
            let perc = 0;
            let perc_vistos = 0;

            const sessoesDisc = (sessoes.value || []).filter(s => s.disciplina_id === id);
            const totalQLocal = sessoesDisc.reduce((acc, s) => acc + (s.qtd_questoes_total || s.qtd_questoes || 0), 0);
            const totalALocal = sessoesDisc.reduce((acc, s) => acc + (s.qtd_acertos || 0), 0);

            const stats = dashboardData.value?.rendimento_disciplinas || [];
            const d = stats.find(x => x.disciplina_id === id);

            if (d && d.total_questoes > 0) {
                qtd = d.total_questoes;
                acertos = d.acertos !== undefined ? d.acertos : totalALocal;
                perc = d.percentual_acerto || 0;
            } else if (totalQLocal > 0) {
                qtd = totalQLocal;
                acertos = totalALocal;
                perc = (totalALocal / totalQLocal) * 100;
            }

            let disciplina = null;
            for (const ed of (editais.value || [])) {
                const found = (ed.disciplinas || []).find(x => x.id === id);
                if (found) {
                    disciplina = found;
                    break;
                }
            }
            if (disciplina && disciplina.topicos && disciplina.topicos.length > 0) {
                const topicosId = disciplina.topicos.map(t => t.id);
                const topicosVistos = new Set(sessoesDisc.filter(s => s.topico_id !== null && s.topico_id !== undefined).map(s => s.topico_id));
                perc_vistos = (topicosVistos.size / topicosId.length) * 100;
            }

            return {
                qtd,
                questoes_feitas: qtd,
                total_questoes: qtd,
                acertos,
                perc,
                taxa_acerto: perc,
                percentual_acerto: perc,
                perc_vistos
            };
        }

        function getEstatisticasEdital(ed) {
            if (!ed) return { horas: '0h', topicos_vistos: 0, topicos_total: 0, topicos_mes: 0, perc_visto: 0 };
            let topicos_total = 0;
            const topicosVistos = new Set();
            const topicosVistosMes = new Set();
            const mesAtualPrefix = getDataHojeLocal().slice(0, 7);

            const discIds = (ed.disciplinas || []).map(d => d.id);
            const sessoesEdital = (sessoes.value || []).filter(s => discIds.includes(s.disciplina_id));
            const horas = sessoesEdital.reduce((acc, s) => acc + (s.tempo_estudado_minutos || 0), 0) / 60;

            (ed.disciplinas || []).forEach(d => {
                if (d.categoria !== 'REVISAO_ANKI' && d.topicos) {
                    topicos_total += d.topicos.length;
                }
            });

            sessoesEdital.forEach(s => {
                if (s.topico_id !== null && s.topico_id !== undefined) {
                    topicosVistos.add(s.topico_id);
                    const dataSessao = typeof s.data === 'string' ? s.data.slice(0, 7) : '';
                    if (dataSessao === mesAtualPrefix) {
                        topicosVistosMes.add(s.topico_id);
                    }
                }
            });

            const perc_visto = topicos_total > 0 ? (topicosVistos.size / topicos_total) * 100 : 0;
            return {
                horas: formatarHorasDecimais(horas),
                topicos_vistos: topicosVistos.size,
                topicos_total,
                topicos_mes: topicosVistosMes.size,
                perc_visto
            };
        }

        function getTempoEstudadoCicloAtual() {
            if (!cicloAtivo.value) return '00:00:00';
            const sessoesCiclo = sessoes.value.filter(
                s => s.ciclo_id === cicloAtivo.value.id && s.volta_ciclo === cicloAtivo.value.voltas_completas
            );
            const totalMins = sessoesCiclo.reduce((acc, s) => acc + s.tempo_estudado_minutos, 0);
            return formatarTempoTimer(totalMins * 60);
        }

        function getTempoTotalCicloAtual() {
            if (!cicloAtivo.value) return '0h';
            if (typeof cicloAtivo.value.minutos_acumulados_preparacao === 'number') {
                return formatarHorasDecimais(cicloAtivo.value.minutos_acumulados_preparacao / 60);
            }
            const editalId = cicloAtivo.value.edital_id;
            const editalAtual = (editais.value || []).find(e => e.id === editalId);
            const discIds = new Set((editalAtual?.disciplinas || []).map(d => d.id));
            const sessoesPrep = sessoes.value.filter(s =>
                discIds.size > 0 ? discIds.has(s.disciplina_id) : s.ciclo_id === cicloAtivo.value.id
            );
            const totalMins = sessoesPrep.reduce((acc, s) => acc + s.tempo_estudado_minutos, 0);
            return formatarHorasDecimais(totalMins / 60);
        }

        function getTotaisMatrizSemanal() {
            if (!matrizSemanalData.value || !matrizSemanalData.value.labels) return null;

            const numSemanas = matrizSemanalData.value.labels.length;
            const totaisSemanas = Array.from({ length: numSemanas }, () => ({ certas: 0, resolvidas: 0 }));
            let totalGeralCertas = 0;
            let totalGeralResolvidas = 0;

            const processarGrupo = (grupo) => {
                if (!grupo) return;
                grupo.forEach(disc => {
                    (disc.semanas || []).forEach((sem, idx) => {
                        if (totaisSemanas[idx]) {
                            totaisSemanas[idx].certas += sem.certas;
                            totaisSemanas[idx].resolvidas += sem.resolvidas;
                        }
                    });
                    totalGeralCertas += disc.total_certas;
                    totalGeralResolvidas += disc.total_resolvidas;
                });
            };

            if (matrizSemanalData.value.dados) {
                processarGrupo(matrizSemanalData.value.dados.BASICOS);
                processarGrupo(matrizSemanalData.value.dados.ESPECIFICOS);
            }

            const semanasProcessadas = totaisSemanas.map(t => {
                const perc = t.resolvidas > 0 ? ((t.certas / t.resolvidas) * 100).toFixed(1) : 0;
                return { ...t, percentual: perc };
            });

            const percGeral = totalGeralResolvidas > 0 ? ((totalGeralCertas / totalGeralResolvidas) * 100).toFixed(1) : 0;

            return {
                semanas: semanasProcessadas,
                totalGeral: {
                    certas: totalGeralCertas,
                    resolvidas: totalGeralResolvidas,
                    percentual: percGeral
                }
            };
        }

        function getRankingDisciplinas() {
            if (!dashboardData.value || !dashboardData.value.rendimento_disciplinas) {
                return { melhores: [], piores: [] };
            }

            const arr = [...dashboardData.value.rendimento_disciplinas].filter(a => a.total_questoes > 0);

            const piores = [...arr].sort((a, b) => {
                if (a.percentual_acerto !== b.percentual_acerto) return a.percentual_acerto - b.percentual_acerto;
                return b.total_questoes - a.total_questoes;
            }).slice(0, 3);

            const melhores = [...arr].sort((a, b) => {
                if (b.percentual_acerto !== a.percentual_acerto) return b.percentual_acerto - a.percentual_acerto;
                return b.total_questoes - a.total_questoes;
            }).slice(0, 3);

            return { piores, melhores };
        }

        // ==========================================
        // 7. CÁLCULOS DE RESULTADOS E RAIO-X
        // ==========================================
        const calcularPercentualTotal = (a) => {
            if (!a) return '-';
            const ac = (Number(a.acertos_basicos) || 0) + (Number(a.acertos_especificos) || 0);
            const er = (Number(a.erros_basicos) || 0) + (Number(a.erros_especificos) || 0);
            if (ac + er === 0) return '-';
            return ((ac / (ac + er)) * 100).toFixed(1) + '%';
        };

        const calcularPercentualRendimento = (av) => {
            if (!av) return '-';
            const totalPts = Number(av.total_pontos_prova);
            const nota = Number(av.nota_final);
            if (totalPts > 0) return formatarPercentualBR((nota / totalPts) * 100);
            return calcularPercentualTotal(av);
        };

        const calcularPercentualCorte = (av) => {
            if (!av) return '-';
            const totalPts = Number(av.total_pontos_prova);
            const corte = Number(av.nota_corte);
            if (totalPts > 0 && av.nota_corte !== null && av.nota_corte !== undefined && av.nota_corte !== '') {
                return formatarPercentualBR((corte / totalPts) * 100);
            }
            return '-';
        };

        const calcularRendimentoRaioX = (res) => {
            if (!res) return '-';
            const totalPts = Number(res.total_pontos_prova);
            const nota = Number(res.nota_final);
            if (totalPts > 0) return formatarPercentualBR((nota / totalPts) * 100);

            let totalQ = 0;
            if (res.disciplinas_resultado && res.disciplinas_resultado.length > 0) {
                totalQ = res.disciplinas_resultado.reduce((acc, d) => acc + (Number(d.acertos) || 0) + (Number(d.erros) || 0), 0);
            }
            if (totalQ > 0) return formatarPercentualBR((nota / totalQ) * 100);
            if (res.acerto_geral_perc > 0) return formatarPercentualBR(res.acerto_geral_perc);
            return '-';
        };

        const calcularCorteRaioX = (res) => {
            if (!res) return '-';
            const totalPts = Number(res.total_pontos_prova);
            const corte = Number(res.nota_corte);
            if (corte === null || corte === undefined || corte === 0) return '-';
            if (totalPts > 0) return formatarPercentualBR((corte / totalPts) * 100);

            let totalQ = 0;
            if (res.disciplinas_resultado && res.disciplinas_resultado.length > 0) {
                totalQ = res.disciplinas_resultado.reduce((acc, d) => acc + (Number(d.acertos) || 0) + (Number(d.erros) || 0), 0);
            }
            if (totalQ > 0) return formatarPercentualBR((corte / totalQ) * 100);
            return '-';
        };

        const calcularComparativoInfo = (av) => {
            if (!av) return { texto: '-', classes: 'bg-slate-100 dark:bg-[#243247] text-slate-600 dark:text-[#B8C4D6] border border-slate-200 dark:border-[#2D3D54]' };
            const totalPts = Number(av.total_pontos_prova);
            const nota = Number(av.nota_final) || 0;
            const temCorte = (av.nota_corte !== null && av.nota_corte !== undefined && av.nota_corte !== '');
            const corte = temCorte ? Number(av.nota_corte) : null;

            if (totalPts > 0 && corte !== null) {
                const diff = ((nota - corte) / totalPts) * 100;
                const diffFmt = (diff >= 0 ? '+' : '') + diff.toFixed(2).replace('.', ',') + '%';
                const isAprovado = diff >= 0;
                let icone = isAprovado ? '✓ ' : '✗ ';
                let statusTexto = isAprovado ? 'Aprovado' : 'Reprovado';
                let isEspera = false;
                if (av.resultado_final === 'Lista de Espera' || av.resultado_final === 'Cadastro Reserva') {
                    statusTexto = av.resultado_final;
                    icone = '⏳ ';
                    isEspera = true;
                }
                return {
                    texto: `${icone}${statusTexto} (${diffFmt})`,
                    classes: isAprovado
                        ? 'bg-emerald-50 dark:bg-[#34D399]/15 text-emerald-700 dark:text-[#34D399] border border-emerald-200 dark:border-[#34D399]/30'
                        : (isEspera
                            ? 'bg-amber-50 dark:bg-[#FBBF24]/15 text-amber-700 dark:text-[#FBBF24] border border-amber-200 dark:border-[#FBBF24]/30'
                            : 'bg-rose-50 dark:bg-[#F87171]/15 text-rose-700 dark:text-[#F87171] border border-rose-200 dark:border-[#F87171]/30')
                };
            } else if (corte !== null && corte > 0) {
                const diff = ((nota / corte) - 1) * 100;
                const diffFmt = (diff >= 0 ? '+' : '') + diff.toFixed(2).replace('.', ',') + '%';
                const isAprovado = diff >= 0;
                let icone = isAprovado ? '✓ ' : '✗ ';
                let statusTexto = isAprovado ? 'Aprovado' : 'Reprovado';
                let isEspera = false;
                if (av.resultado_final === 'Lista de Espera' || av.resultado_final === 'Cadastro Reserva') {
                    statusTexto = av.resultado_final;
                    icone = '⏳ ';
                    isEspera = true;
                }
                return {
                    texto: `${icone}${statusTexto} (${diffFmt})`,
                    classes: isAprovado
                        ? 'bg-emerald-50 dark:bg-[#34D399]/15 text-emerald-700 dark:text-[#34D399] border border-emerald-200 dark:border-[#34D399]/30'
                        : (isEspera
                            ? 'bg-amber-50 dark:bg-[#FBBF24]/15 text-amber-700 dark:text-[#FBBF24] border border-amber-200 dark:border-[#FBBF24]/30'
                            : 'bg-rose-50 dark:bg-[#F87171]/15 text-rose-700 dark:text-[#F87171] border border-rose-200 dark:border-[#F87171]/30')
                };
            }

            const isAprovado = av.resultado_final === 'Aprovado';
            const isEspera = av.resultado_final === 'Lista de Espera' || av.resultado_final === 'Cadastro Reserva';
            const icone = isAprovado ? '✓ ' : (isEspera ? '⏳ ' : (av.resultado_final ? '✗ ' : ''));
            return {
                texto: (icone ? icone : '') + (av.resultado_final || '-'),
                classes: isAprovado
                    ? 'bg-emerald-50 dark:bg-[#34D399]/15 text-emerald-700 dark:text-[#34D399] border border-emerald-200 dark:border-[#34D399]/30'
                    : (isEspera
                        ? 'bg-amber-50 dark:bg-[#FBBF24]/15 text-amber-700 dark:text-[#FBBF24] border border-amber-200 dark:border-[#FBBF24]/30'
                        : (av.resultado_final
                            ? 'bg-rose-50 dark:bg-[#F87171]/15 text-rose-700 dark:text-[#F87171] border border-rose-200 dark:border-[#F87171]/30'
                            : 'bg-slate-100 dark:bg-[#243247] text-slate-600 dark:text-[#B8C4D6] border border-slate-200 dark:border-[#2D3D54]'))
            };
        };

        const gerarInsightsRaioX = () => {
            insightsRaioX.value = [];
            const q = quadrantesRaioX.value;

            if (resultadoAtual.value?.total_dias_estudados > 0) {
                insightsRaioX.value.push(`<b>Constância da Preparação:</b> Você dedicou <b>${resultadoAtual.value.total_dias_estudados} dias</b> com estudo registrado para este concurso, totalizando <b>${(resultadoAtual.value.total_horas || 0).toFixed(1)} horas líquidas</b>.`);
            }

            if (q.eficienciaBaixa.length > 0) {
                const nomes = q.eficienciaBaixa.map(d => d.nome).join(', ');
                insightsRaioX.value.push(`<b>Alerta de Retorno:</b> Você investiu muito tempo em <b>${nomes}</b> mas o acerto ficou abaixo de 70%. É recomendado mudar o material base ou o método (ex: trocar vídeo por PDF e focar em questões comentadas).`);
            }
            if (q.eficienciaAlta.length > 0) {
                const nomes = q.eficienciaAlta.slice(0, 2).map(d => d.nome).join(', ');
                insightsRaioX.value.push(`<b>Alta Retenção:</b> <b>${nomes}</b> tiveram excelente desempenho com poucas horas. Provavelmente você tem base forte; mantenha apenas via revisões rápidas e baterias de questões.`);
            }
            if (q.lacuna.length > 0) {
                const nomes = q.lacuna.slice(0, 2).map(d => d.nome).join(', ');
                insightsRaioX.value.push(`<b>Prioridade Urgente:</b> <b>${nomes}</b> estão com baixo tempo e baixo rendimento. Devem receber peso maior no seu próximo ciclo de estudos.`);
            }
            if (insightsRaioX.value.length === 0) {
                insightsRaioX.value.push('Sua preparação está equilibrada entre os blocos. Continue mantendo a constância nos estudos e revisões no Anki.');
            }
        };

        // ==========================================
        // 8. INTEGRAÇÕES COM A API (FETCH)
        // ==========================================
        const ordenarPorDataDesc = (lista) => {
            if (!Array.isArray(lista)) return [];
            return [...lista].sort((a, b) => {
                const dataA = a.data_prova ? String(a.data_prova).trim() : '';
                const dataB = b.data_prova ? String(b.data_prova).trim() : '';
                if (!dataA && !dataB) return (b.id || 0) - (a.id || 0);
                if (!dataA) return 1;
                if (!dataB) return -1;
                if (dataB !== dataA) return dataB.localeCompare(dataA);
                return (b.id || 0) - (a.id || 0);
            });
        };

        const carregarEditais = async () => {
            try {
                const res = await fetch('/api/editais');
                if (res.ok) editais.value = await res.json();
            } catch (e) {
                console.error('Erro ao carregar editais:', e);
            }
        };

        async function carregarDashboardData(edital_id) {
            if (!edital_id) return;
            try {
                const [rDash, rMat, rCal, rVert] = await Promise.all([
                    fetch('/api/dashboard'),
                    fetch(`/api/dashboard/matriz-semanal?edital_id=${edital_id}`),
                    fetch(`/api/dashboard/calendario-estudos?edital_id=${edital_id}&dias=30`),
                    fetch(`/api/dashboard/edital-verticalizado?edital_id=${edital_id}`)
                ]);

                if (rDash.ok) dashboardData.value = await rDash.json();
                if (rMat.ok) matrizSemanalData.value = await rMat.json();
                if (rCal.ok) calendarioData.value = await rCal.json();
                if (rVert.ok) {
                    editalVerticalizadoData.value = await rVert.json();
                    if (!abaVerticalizado.value || typeof abaVerticalizado.value !== 'string') {
                        abaVerticalizado.value = 'basicos';
                    }
                }

                if (abaAtiva.value === 'dashboard') {
                    nextTick(() => setTimeout(renderCharts, 80));
                }
            } catch (e) {
                console.error('Erro ao carregar indicadores do dashboard:', e);
            }
        }

        const carregarResultadosAvulsos = async () => {
            try {
                const response = await fetch('/api/resultados_avulsos');
                if (response.ok) {
                    const dados = await response.json();
                    resultadosAvulsos.value = ordenarPorDataDesc(dados);
                }
            } catch (e) {
                console.error('Erro ao carregar resultados avulsos:', e);
            }
        };

        const carregarResultadosEncerrados = async () => {
            try {
                const res = await fetch('/api/resultados/encerrados');
                if (res.ok) {
                    resultadosEncerrados.value = await res.json();
                }
            } catch (e) {
                console.error('Erro ao carregar ciclos encerrados:', e);
            }
        };

        async function atualizarDadosCicloESessoes() {
            const editaisAtivos = (editais.value || []).filter(e => !e.encerrado);
            const targetEditalId = cicloAtivo.value?.edital_id || (editaisAtivos.length > 0 ? editaisAtivos[0].id : null);
            const [rCiclo, rSess] = await Promise.all([
                fetch('/api/ciclos/ativo'),
                fetch('/api/sessoes?limite=500'),
                targetEditalId ? carregarDashboardData(targetEditalId) : Promise.resolve(),
                carregarRoteiroEstudo(true).catch(() => {}),
                carregarCentralRevisoes(true).catch(() => {}),
                (abaAtiva.value === 'historico_preparacoes' || abaAtiva.value === 'dashboard' || historicoPreparacoesData.value)
                    ? carregarHistoricoPreparacoes().catch(() => {})
                    : Promise.resolve(),
                carregarCalendarioAnual(calendarioAnualData.value?.ano || null).catch(() => {})
            ]);
            if (rCiclo && rCiclo.ok) cicloAtivo.value = await rCiclo.json();
            if (rSess && rSess.ok) sessoes.value = await rSess.json();
            sincronizarTopicosEmAndamentoDoServidor();
        }

        async function loadAllData() {
            carregandoDados.value = true;
            try {
                const [, rEd, rCiclo, rSess] = await Promise.all([
                    carregarDadosProvaServidor(),
                    fetch('/api/editais'),
                    fetch('/api/ciclos/ativo'),
                    fetch('/api/sessoes?limite=500')
                ]);

                if (rCiclo.ok) cicloAtivo.value = await rCiclo.json();
                if (rSess.ok) sessoes.value = await rSess.json();

                if (rEd.ok) {
                    editais.value = await rEd.json();
                    const editaisAtivos = editais.value.filter(e => !e.encerrado);
                    if (editaisAtivos.length === 0) {
                        cicloAtivo.value = null;
                        estadoAplicacao.value = 'wizard';
                        wizardPasso.value = 0;
                        await Promise.all([
                            carregarResultadosAvulsos(),
                            carregarResultadosEncerrados(),
                            carregarCalendarioAnual(),
                            carregarHistoricoPreparacoes().catch(() => {})
                        ]);
                        return;
                    } else {
                        estadoAplicacao.value = 'app';
                    }
                }

                sincronizarTopicosEmAndamentoDoServidor();

                if (abaAtiva.value === 'ciclo') {
                    renderDonut();
                    scrollToCurrentBlock();
                }

                const editaisAtivos = (editais.value || []).filter(e => !e.encerrado);
                const targetEditalId = cicloAtivo.value?.edital_id || (editaisAtivos.length > 0 ? editaisAtivos[0].id : null);
                await Promise.all([
                    targetEditalId ? carregarDashboardData(targetEditalId) : Promise.resolve(),
                    carregarResultadosAvulsos(),
                    carregarResultadosEncerrados(),
                    carregarCalendarioAnual()
                ]);

                if (abaAtiva.value === 'ciclo') {
                    renderDonut();
                }

                // Carrega status da IA e insights em segundo plano sem travar a inicialização do app
                verificarStatusChaveIA().catch(() => {});
                carregarInsightsIA().catch(() => {});
                carregarRoteiroEstudo(true).catch(() => {});
                carregarCentralRevisoes(true).catch(() => {});
            } catch (e) {
                console.error('Erro ao inicializar dados:', e);
                mostrarAlerta('Não foi possível sincronizar todos os dados com o servidor.', 'erro');
            } finally {
                carregandoDados.value = false;
            }
        }

        // ==========================================
        // 9. AÇÕES DO WIZARD E EDITAIS
        // ==========================================
        const wizardDisciplinas = ref([]);
        const wizardNovaDisc = ref({
            nome: '',
            grupo_conhecimento: 'BASICOS',
            texto_topicos: ''
        });
        const wizardModoSeparacao = ref('auto'); // 'auto' | 'linha' | 'ponto'

        const extrairListaTopicosWizard = (texto, modo = 'auto') => {
            const bruto = (texto || '').trim();
            if (!bruto) return [];

            const limpar = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/[.;]+$/, '').trim();
            const splitPorPontoSeguro = (str) => {
                // Não quebra logo após numeração de tópico (ex.: "1.1. ", "10.4. ") nem após "nº" / "art." / "inc."
                return str
                    .split(/(?<![0-9])(?<!\b(?:art|inc|par|al|cap|sec|fl|fls|pag|pág|ref|ex|obs))\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9])|;\s+/i)
                    .map(limpar)
                    .filter(Boolean);
            };

            const linhas = bruto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

            if (modo === 'linha') {
                return linhas.map(limpar).filter(Boolean);
            }

            if (modo === 'ponto') {
                const junto = bruto.replace(/\r?\n+/g, ' ');
                return splitPorPontoSeguro(junto);
            }

            // Modo automático:
            // Se houver linhas começando com numeração (ex.: "1.1. Princípios...", "11 Lei...") -> respeita cada linha fielmente!
            const regexInicioNumerado = /^\d+(?:\.\d+)*[\.\)\-\s]+/;
            const qtdLinhasNumeradas = linhas.filter(l => regexInicioNumerado.test(l)).length;
            const temContinuacaoMinuscula = linhas.some((l, idx) => idx > 0 && /^[a-záéíóúâêôãõç]/.test(l));

            if (qtdLinhasNumeradas >= 2 && !temContinuacaoMinuscula) {
                return linhas.map(limpar).filter(Boolean);
            }

            // Verifica ponto final real no meio da linha (ignorando a numeração inicial "1.1. ")
            const temFraseComPontoMeio = linhas.some(l => {
                const semPrefixo = l.replace(regexInicioNumerado, '');
                return /(?<![0-9])\.\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(semPrefixo);
            });

            if (temContinuacaoMinuscula || (linhas.length <= 2 && temFraseComPontoMeio) || (qtdLinhasNumeradas === 0 && temFraseComPontoMeio)) {
                const junto = bruto.replace(/\r?\n+/g, ' ');
                return splitPorPontoSeguro(junto);
            }

            return linhas.map(limpar).filter(Boolean);
        };

        const previewTopicosWizard = computed(() => {
            return extrairListaTopicosWizard(wizardNovaDisc.value.texto_topicos, wizardModoSeparacao.value);
        });

        const wizardDisciplinasBasicas = computed(() => {
            return wizardDisciplinas.value
                .map((d, idx) => ({ ...d, _idx: idx }))
                .filter(d => d.grupo_conhecimento === 'BASICOS');
        });

        const wizardDisciplinasEspecificas = computed(() => {
            return wizardDisciplinas.value
                .map((d, idx) => ({ ...d, _idx: idx }))
                .filter(d => d.grupo_conhecimento === 'ESPECIFICOS');
        });

        const adicionarDisciplinaWizard = (silencioso = false) => {
            const nome = (wizardNovaDisc.value.nome || '').trim().replace(/:+$/, '').trim();
            const topicos = extrairListaTopicosWizard(wizardNovaDisc.value.texto_topicos, wizardModoSeparacao.value);

            if (!nome) {
                if (!silencioso) mostrarAlerta('Informe o nome da disciplina antes de adicionar.', 'aviso');
                return false;
            }
            if (topicos.length === 0) {
                if (!silencioso) mostrarAlerta('Cole pelo menos um tópico para esta disciplina.', 'aviso');
                return false;
            }

            wizardDisciplinas.value.push({
                nome: nome.toUpperCase(),
                grupo_conhecimento: wizardNovaDisc.value.grupo_conhecimento || 'BASICOS',
                topicos,
                expandida: false
            });

            wizardNovaDisc.value.nome = '';
            wizardNovaDisc.value.texto_topicos = '';
            if (!silencioso) {
                mostrarAlerta(`Disciplina "${nome.toUpperCase()}" adicionada com ${topicos.length} tópico(s)!`, 'sucesso');
            }
            return true;
        };

        const removerDisciplinaWizard = (idx) => {
            wizardDisciplinas.value.splice(idx, 1);
        };

        const editarDisciplinaWizard = (idx) => {
            const d = wizardDisciplinas.value[idx];
            if (!d) return;
            wizardNovaDisc.value = {
                nome: d.nome,
                grupo_conhecimento: d.grupo_conhecimento,
                texto_topicos: d.topicos.join('\n')
            };
            wizardDisciplinas.value.splice(idx, 1);
        };

        const removerTopicoWizard = (discIdx, topIdx) => {
            const d = wizardDisciplinas.value[discIdx];
            if (!d) return;
            d.topicos.splice(topIdx, 1);
            if (d.topicos.length === 0) {
                wizardDisciplinas.value.splice(discIdx, 1);
            }
        };

        const preencherExemploWizard = () => {
            wizardDados.value.nome = wizardDados.value.nome || 'TSE Unificado - Analista Judiciário (TI)';
            wizardDisciplinas.value = [
                {
                    nome: 'LÍNGUA PORTUGUESA',
                    grupo_conhecimento: 'BASICOS',
                    topicos: [
                        'Compreensão e interpretação de textos de gêneros variados',
                        'Ortografia oficial',
                        'Domínio dos mecanismos de coesão textual'
                    ],
                    expandida: false
                },
                {
                    nome: 'DIREITO ADMINISTRATIVO',
                    grupo_conhecimento: 'BASICOS',
                    topicos: [
                        'Noções de organização administrativa',
                        'Ato administrativo',
                        'Agentes públicos',
                        'Lei nº 14.133/2021'
                    ],
                    expandida: false
                },
                {
                    nome: 'ENGENHARIA DE SOFTWARE',
                    grupo_conhecimento: 'ESPECIFICOS',
                    topicos: [
                        'Ciclo de vida do software',
                        'Metodologias ágeis (Scrum, Kanban)',
                        'Arquitetura de microsserviços'
                    ],
                    expandida: false
                },
                {
                    nome: 'BANCO DE DADOS',
                    grupo_conhecimento: 'ESPECIFICOS',
                    topicos: [
                        'Projeto de banco de dados relacional',
                        'Linguagem SQL e PL/SQL',
                        'SGBDs Oracle e PostgreSQL'
                    ],
                    expandida: false
                }
            ];
            mostrarAlerta('Exemplo modelo preenchido com 4 disciplinas!', 'sucesso');
        };

        const processarEditalWizard = async () => {
            // Se o usuário digitou uma disciplina e esqueceu de clicar em "Adicionar", inclui automaticamente
            if (wizardNovaDisc.value.nome.trim() && wizardNovaDisc.value.texto_topicos.trim()) {
                adicionarDisciplinaWizard(true);
            }

            if (wizardDisciplinas.value.length === 0) {
                mostrarAlerta('Adicione ao menos uma disciplina com seus tópicos.', 'aviso');
                return;
            }

            processandoEdital.value = true;
            try {
                const payload = {
                    nome: wizardDados.value.nome,
                    texto_basicos: '',
                    texto_especificos: '',
                    disciplinas: wizardDisciplinas.value.map(d => ({
                        nome: d.nome,
                        grupo_conhecimento: d.grupo_conhecimento,
                        topicos: d.topicos
                    }))
                };

                const res = await fetch('/api/editais/texto', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    const data = await res.json();
                    const rEd = await fetch(`/api/editais/${data.edital_id}`);
                    if (rEd.ok) {
                        wizardEditalGerado.value = await rEd.json();
                        wizardPasso.value = 3;
                    }
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Falha ao processar as disciplinas do edital.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao processar edital.', 'erro');
            } finally {
                processandoEdital.value = false;
            }
        };

        const salvarPesoDisciplina = async (disc) => {
            try {
                const res = await fetch(`/api/editais/disciplinas/${disc.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        peso_prova: disc.peso_prova,
                        relevancia_dificuldade: disc.relevancia_dificuldade,
                        categoria: disc.categoria,
                        incluir_no_ciclo: disc.incluir_no_ciclo,
                        qtd_questoes_prova: disc.qtd_questoes_prova
                    })
                });
                if (!res.ok) {
                    mostrarAlerta('Não foi possível salvar a alteração da disciplina.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de rede ao atualizar disciplina.', 'erro');
            }
        };

        const finalizarWizard = async () => {
            if (!wizardEditalGerado.value?.id) return;
            try {
                const res = await fetch('/api/ciclos/gerar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: wizardEditalGerado.value.id,
                        carga_horaria_semanal: cicloForm.value.carga_horaria_semanal,
                        duracao_bloco_minutos: cicloForm.value.duracao_bloco_minutos
                    })
                });
                if (res.ok) {
                    await loadAllData();
                    estadoAplicacao.value = 'app';
                    abaAtiva.value = 'ciclo';
                    mostrarAlerta('Ciclo inteligente gerado com sucesso! Bons estudos.', 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Falha ao gerar o ciclo.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao finalizar configuração.', 'erro');
            }
        };

        async function gerarCicloNovoComEdital(edital_id) {
            if (!confirm('Deseja regerar o ciclo de estudos com os novos parâmetros? O ciclo atual será substituído.')) return;
            try {
                // Corrigido: antes usava `method: method` (ReferenceError)
                const res = await fetch('/api/ciclos/gerar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id,
                        carga_horaria_semanal: cicloAtivo.value?.carga_horaria_semanal || cicloForm.value.carga_horaria_semanal || 20,
                        duracao_bloco_minutos: cicloForm.value.duracao_bloco_minutos || 60
                    })
                });
                if (res.ok) {
                    mostrarAlerta('Novo ciclo recalculado e gerado com sucesso!', 'sucesso');
                    await loadAllData();
                    abaAtiva.value = 'ciclo';
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao regerar ciclo.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de rede ao regerar ciclo.', 'erro');
            }
        }

        async function excluirEdital(id) {
            if (!confirm('Tem certeza que deseja excluir este edital e TODOS os seus ciclos e sessões? Esta ação é irreversível.')) return;
            try {
                const res = await fetch(`/api/editais/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    mostrarAlerta('Edital removido com sucesso!', 'sucesso');
                    await loadAllData();
                } else {
                    mostrarAlerta('Erro ao excluir edital.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de rede ao excluir edital.', 'erro');
            }
        }

        // ==========================================
        // EDITOR DE EDITAL (DISCIPLINAS E TÓPICOS)
        // ==========================================
        const editaisExpandidosMap = ref({});

        const editalEstaEmPreparacao = (ed) => {
            if (!ed || ed.encerrado) return false;
            if (cicloAtivo.value?.edital_id) {
                return Number(ed.id) === Number(cicloAtivo.value.edital_id);
            }
            return true;
        };

        const isEditalExpandido = (ed) => {
            if (!ed) return false;
            const override = editaisExpandidosMap.value[ed.id];
            if (override !== undefined) return Boolean(override);
            return editalEstaEmPreparacao(ed);
        };

        const toggleEditalExpandido = (ed) => {
            if (!ed) return;
            editaisExpandidosMap.value = {
                ...editaisExpandidosMap.value,
                [ed.id]: !isEditalExpandido(ed)
            };
        };

        const modalEditarEditalAberto = ref(false);
        const editalEmEdicao = ref(null);
        const salvandoEditalEditor = ref(false);
        const discExpandidaEditorId = ref(null);
        const novoTopicoPorDiscEditor = ref({});
        const formNovaDiscEdital = ref({
            nome: '',
            grupo_conhecimento: 'BASICOS',
            categoria: 'TEORICA_DIREITO',
            peso_prova: 1.0,
            relevancia_dificuldade: 3,
            texto_topicos: ''
        });

        const recarregarEditalEmEdicao = async (editalId) => {
            const res = await fetch(`/api/editais/${editalId}`, { cache: 'no-store' });
            if (res.ok) {
                const atualizado = await res.json();
                editalEmEdicao.value = atualizado;
                const idx = editais.value.findIndex(e => Number(e.id) === Number(editalId));
                if (idx !== -1) {
                    editais.value[idx] = atualizado;
                }
            }
        };

        const abrirModalEditarEdital = async (ed) => {
            if (!ed) return;
            formNovaDiscEdital.value = {
                nome: '',
                grupo_conhecimento: 'BASICOS',
                categoria: 'TEORICA_DIREITO',
                peso_prova: 1.0,
                relevancia_dificuldade: 3,
                texto_topicos: ''
            };
            novoTopicoPorDiscEditor.value = {};
            discExpandidaEditorId.value = null;
            editalEmEdicao.value = ed;
            modalEditarEditalAberto.value = true;
            await recarregarEditalEmEdicao(ed.id);
        };

        const fecharModalEditarEdital = () => {
            modalEditarEditalAberto.value = false;
            editalEmEdicao.value = null;
        };

        const previewTopicosNovaDiscEdital = computed(() => {
            return extrairListaTopicosWizard(formNovaDiscEdital.value.texto_topicos, 'auto');
        });

        const adicionarDisciplinaNoEditor = async () => {
            if (!editalEmEdicao.value) return;
            const nome = (formNovaDiscEdital.value.nome || '').trim().replace(/:+$/, '').trim();
            if (!nome) {
                mostrarAlerta('Informe o nome da disciplina.', 'aviso');
                return;
            }
            const topicosTitulos = extrairListaTopicosWizard(formNovaDiscEdital.value.texto_topicos, 'auto');
            salvandoEditalEditor.value = true;
            try {
                const res = await fetch(`/api/editais/${editalEmEdicao.value.id}/disciplinas`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        nome,
                        grupo_conhecimento: formNovaDiscEdital.value.grupo_conhecimento,
                        categoria: formNovaDiscEdital.value.categoria,
                        peso_prova: Number(formNovaDiscEdital.value.peso_prova || 1.0),
                        relevancia_dificuldade: Number(formNovaDiscEdital.value.relevancia_dificuldade || 3),
                        incluir_no_ciclo: false,
                        topicos: topicosTitulos.map((titulo, idx) => ({ titulo, ordem: idx }))
                    })
                });
                if (res.ok) {
                    const nova = await res.json();
                    await recarregarEditalEmEdicao(editalEmEdicao.value.id);
                    discExpandidaEditorId.value = nova.id;
                    formNovaDiscEdital.value.nome = '';
                    formNovaDiscEdital.value.texto_topicos = '';
                    mostrarAlerta(`Disciplina "${nova.nome}" adicionada ao edital!`, 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao adicionar disciplina.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao adicionar disciplina.', 'erro');
            } finally {
                salvandoEditalEditor.value = false;
            }
        };

        const excluirDisciplinaNoEditor = async (disc) => {
            if (!editalEmEdicao.value || !disc) return;
            if (!confirm(`Remover a disciplina "${disc.nome}" e todos os seus tópicos deste edital?`)) return;
            try {
                const res = await fetch(`/api/editais/disciplinas/${disc.id}`, { method: 'DELETE' });
                if (res.ok) {
                    await recarregarEditalEmEdicao(editalEmEdicao.value.id);
                    if (discExpandidaEditorId.value === disc.id) discExpandidaEditorId.value = null;
                    mostrarAlerta(`Disciplina "${disc.nome}" removida.`, 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao remover disciplina.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de rede ao remover disciplina.', 'erro');
            }
        };

        const adicionarTopicoNoEditor = async (disc) => {
            if (!editalEmEdicao.value || !disc) return;
            const titulo = (novoTopicoPorDiscEditor.value[disc.id] || '').trim();
            if (!titulo) {
                mostrarAlerta('Digite o nome do tópico.', 'aviso');
                return;
            }
            try {
                const res = await fetch(`/api/editais/disciplinas/${disc.id}/topicos`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        titulo,
                        ordem: (disc.topicos || []).length
                    })
                });
                if (res.ok) {
                    novoTopicoPorDiscEditor.value = { ...novoTopicoPorDiscEditor.value, [disc.id]: '' };
                    await recarregarEditalEmEdicao(editalEmEdicao.value.id);
                    mostrarAlerta('Tópico adicionado!', 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao adicionar tópico.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao adicionar tópico.', 'erro');
            }
        };

        const excluirTopicoNoEditor = async (disc, top) => {
            if (!editalEmEdicao.value || !top) return;
            if (!confirm(`Remover o tópico "${top.titulo}" de ${disc.nome}?`)) return;
            try {
                const res = await fetch(`/api/editais/topicos/${top.id}`, { method: 'DELETE' });
                if (res.ok) {
                    await recarregarEditalEmEdicao(editalEmEdicao.value.id);
                    mostrarAlerta('Tópico removido.', 'sucesso');
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao remover tópico.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao remover tópico.', 'erro');
            }
        };

        const carregarEditalVerticalizado = async (id) => {
            await carregarDashboardData(id);
            abaAtiva.value = 'verticalizado';
            mostrarAlerta('Relatório verticalizado sincronizado!', 'sucesso');
        };

        const analisarTrilhaVerticalizadoIA = async (forcar = true) => {
            if (analisandoTrilhaIA.value) return;
            const targetEditalId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
            if (!targetEditalId) {
                mostrarAlerta('Nenhum edital ativo encontrado para análise.', 'aviso');
                return;
            }

            analisandoTrilhaIA.value = true;
            progressoTrilhaIA.value = 6;
            tempoDecorridoTrilhaIA.value = 0;
            etapaTrilhaIA.value = 'Descobrindo o modelo Gemini mais rápido disponível...';
            if (forcar) {
                modalProgressoTrilhaAberto.value = true;
            }

            const inicioMs = Date.now();
            const timerProgresso = setInterval(() => {
                const segs = Math.floor((Date.now() - inicioMs) / 1000);
                tempoDecorridoTrilhaIA.value = segs;
                const p = progressoTrilhaIA.value;
                if (p < 25) {
                    progressoTrilhaIA.value = Math.min(25, p + 4);
                } else if (p < 60) {
                    progressoTrilhaIA.value = Math.min(60, p + 1.8);
                    etapaTrilhaIA.value = 'Analisando disciplinas, pré-requisitos e perfil da banca...';
                } else if (p < 88) {
                    progressoTrilhaIA.value = Math.min(88, p + 0.9);
                    etapaTrilhaIA.value = 'Classificando tópicos Mais Cobrados (Pareto 80/20) e P1/P2/P3...';
                } else if (p < 95) {
                    progressoTrilhaIA.value = Math.min(95, p + 0.25);
                    etapaTrilhaIA.value = 'Validando cobertura 100% dos tópicos e sincronizando ciclo...';
                }
            }, 400);

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 150000);
            try {
                const res = await fetch('/api/ia/gerar-trilha-verticalizado', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ edital_id: targetEditalId, forcar: !!forcar }),
                    signal: controller.signal
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.detail || 'Falha ao gerar trilha com IA');
                }
                const dadosTrilha = await res.json();

                progressoTrilhaIA.value = 96;
                etapaTrilhaIA.value = 'Atualizando painel verticalizado e esteira do ciclo...';

                // Recarrega editais, ciclo ativo (com blocos ordenados e tópicos apontados) e verticalizado
                const [rEd, rCiclo] = await Promise.all([
                    fetch('/api/editais'),
                    fetch('/api/ciclos/ativo')
                ]);
                if (rEd.ok) editais.value = await rEd.json();
                if (rCiclo.ok) cicloAtivo.value = await rCiclo.json();
                await carregarDashboardData(targetEditalId);

                progressoTrilhaIA.value = 100;
                etapaTrilhaIA.value = 'Análise estratégica concluída com sucesso!';
                if (modalProgressoTrilhaAberto.value) {
                    await new Promise(resolve => setTimeout(resolve, 450));
                }

                if (forcar) {
                    const totMc = dadosTrilha?.metricas_pareto?.total_mais_cobrados || 0;
                    const totP1 = dadosTrilha?.metricas_pareto?.total_p1 || 0;
                    const cob = dadosTrilha?.cobertura_ia;
                    const infoCob = cob && cob.total_disciplinas
                        ? `${cob.disciplinas_analisadas_ia}/${cob.total_disciplinas} disciplinas via IA • `
                        : '';
                    mostrarAlerta(
                        `✨ Trilha IA & Pareto 80/20 salva! (${infoCob}${totMc} Mais Cobrados 🔥, ${totP1} P1 ⚡ e Ciclo sincronizado)`,
                        'sucesso'
                    );
                }
                carregarInsightsIA(true).catch(() => {});
            } catch (e) {
                console.error('Erro na análise da Trilha IA:', e);
                if (forcar) {
                    const msgErro = e.name === 'AbortError'
                        ? 'Tempo limite atingido ao consultar a IA. Tente novamente em instantes.'
                        : (e.message || 'verifique a conexão');
                    mostrarAlerta('Erro ao analisar trilha com IA: ' + msgErro, 'erro');
                }
            } finally {
                clearInterval(timerProgresso);
                clearTimeout(timeoutId);
                analisandoTrilhaIA.value = false;
                modalProgressoTrilhaAberto.value = false;
            }
        };

        // ==========================================
        // 10. AÇÕES DO CICLO E SESSÕES DE ESTUDO
        // ==========================================
        function triggerConfetti() {
            if (typeof confetti !== 'undefined') {
                confetti({
                    particleCount: 140,
                    spread: 75,
                    origin: { y: 0.6 },
                    colors: ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6']
                });
            }
        }

        async function avancarBloco() {
            if (!cicloAtivo.value && !editandoCiclo.value) return;
            try {
                const oldVoltas = cicloAtivo.value.voltas_completas;
                const res = await fetch(`/api/ciclos/${cicloAtivo.value.id}/avancar`, { method: 'POST' });
                if (res.ok) {
                    await atualizarDadosCicloESessoes();
                    if (cicloAtivo.value.voltas_completas > oldVoltas) {
                        triggerConfetti();
                        mostrarAlerta('Parabéns! Você completou mais um giro completo no ciclo!', 'sucesso');
                    } else {
                        mostrarAlerta('Bloco avançado na fila.', 'sucesso');
                    }
                    resetTimer();
                    if (abaAtiva.value === 'ciclo') {
                        renderDonut();
                        scrollToCurrentBlock();
                    }
                }
            } catch (e) {
                mostrarAlerta('Erro ao avançar bloco.', 'erro');
            }
        }

        async function selecionarBlocoManual(idx) {
            if (!cicloAtivo.value && !editandoCiclo.value) return;
            const currentIdx = cicloAtivo.value.bloco_atual_index;
            const blocoClicado = cicloAtivo.value.blocos[idx];

            if (idx === currentIdx) {
                abrirModalCheckinComBloco(blocoClicado);
                return;
            }
            if (!blocoClicado.concluido && idx > currentIdx) {
                const isRevisaoAnki = blocoClicado.disciplina?.categoria === 'REVISAO_ANKI';
                const topicoAnki = isRevisaoAnki ? (blocoClicado.proximo_topico || null) : null;
                const discAlvoId = topicoAnki?.disciplina_id || blocoClicado.disciplina_id;

                let discObj = null;
                for (const ed of (editais.value || [])) {
                    const found = (ed.disciplinas || []).find(d => Number(d.id) === Number(discAlvoId));
                    if (found) {
                        discObj = found;
                        break;
                    }
                }

                const topicoPrevisto = isRevisaoAnki
                    ? topicoAnki
                    : (getProximoTopicoTrilha(discAlvoId) || blocoClicado.proximo_topico || null);

                const sessoesDisc = (sessoes.value || []).filter(s => Number(s.disciplina_id) === Number(discAlvoId));
                const statsDisc = getEstatisticasDisciplina(discAlvoId);
                const totalQuestoes = statsDisc.total_questoes || 0;
                const totalAcertos = statsDisc.acertos || 0;
                const totalErros = Math.max(0, totalQuestoes - totalAcertos);
                const rendimentoPerc = Number((statsDisc.percentual_acerto || 0).toFixed(1));

                const topicosLista = (discObj && Array.isArray(discObj.topicos)) ? discObj.topicos : [];
                const topicosTotal = topicosLista.length;
                const topicosVistosSet = new Set(
                    sessoesDisc
                        .filter(s => s.topico_id !== null && s.topico_id !== undefined)
                        .map(s => Number(s.topico_id))
                );
                const topicosVistos = topicosVistosSet.size;
                const topicosFaltam = Math.max(0, topicosTotal - topicosVistos);
                const coberturaPerc = topicosTotal > 0 ? Number(((topicosVistos / topicosTotal) * 100).toFixed(1)) : 0;
                const p1Faltam = topicosLista.filter(t => Number(t.prioridade) === 1 && !topicosVistosSet.has(Number(t.id))).length;

                const revisoesAnki = sessoesDisc.filter(s => Boolean(s.is_revisao_anki) || s.tipo === 'revisao').length;
                const contagemPorTopico = {};
                sessoesDisc.forEach(s => {
                    if (!s.is_revisao_anki && s.topico_id !== null && s.topico_id !== undefined) {
                        contagemPorTopico[s.topico_id] = (contagemPorTopico[s.topico_id] || 0) + 1;
                    }
                });
                const revisoesTopico = Object.values(contagemPorTopico).reduce((acc, c) => acc + Math.max(0, c - 1), 0);
                const totalRevisoes = revisoesAnki + revisoesTopico;

                const minutosEstudados = sessoesDisc.reduce((acc, s) => acc + (Number(s.tempo_estudado_minutos) || 0), 0);
                const horasEstudadasFmt = formatarHorasDecimais(minutosEstudados / 60);

                let ultimoEstudoTexto = 'Nunca estudada';
                let ultimaObservacao = '';
                if (sessoesDisc.length > 0) {
                    const ordenadas = [...sessoesDisc].sort((a, b) => {
                        const da = String(a.data || '').slice(0, 10);
                        const db = String(b.data || '').slice(0, 10);
                        if (da !== db) return db.localeCompare(da);
                        return (b.id || 0) - (a.id || 0);
                    });
                    const maisRecente = ordenadas[0];
                    if (maisRecente && maisRecente.data) {
                        const dataStr = String(maisRecente.data).slice(0, 10);
                        const [ano, mes, dia] = dataStr.split('-');
                        const hojeStr = getDataHojeLocal();
                        const diffDias = Math.round((new Date(hojeStr + 'T00:00:00') - new Date(dataStr + 'T00:00:00')) / 86400000);
                        const sufixo = diffDias <= 0 ? 'hoje' : (diffDias === 1 ? 'ontem' : `há ${diffDias} dias`);
                        ultimoEstudoTexto = `${dia}/${mes}/${ano} (${sufixo})`;
                    }
                    const sessaoComObs = ordenadas.find(s => s.observacoes && String(s.observacoes).trim());
                    if (sessaoComObs) ultimaObservacao = String(sessaoComObs.observacoes).trim();
                }

                previewBlocoFuturo.value = {
                    blocoNumero: idx + 1,
                    blocosRestantes: idx - currentIdx,
                    duracaoMinutos: blocoClicado.duracao_minutos || 60,
                    isRevisaoAnki,
                    disciplinaNome: isRevisaoAnki
                        ? (topicoAnki?.disciplina_nome || discObj?.nome || blocoClicado.disciplina?.nome || 'Revisão Anki')
                        : (discObj?.nome || blocoClicado.disciplina?.nome || 'Disciplina'),
                    grupoConhecimento: discObj?.grupo_conhecimento || blocoClicado.disciplina?.grupo_conhecimento || '',
                    categoria: blocoClicado.disciplina?.categoria || discObj?.categoria || '',
                    peso: discObj?.peso ?? blocoClicado.disciplina?.peso ?? null,
                    dificuldade: discObj?.dificuldade ?? blocoClicado.disciplina?.dificuldade ?? null,
                    topicoPrevisto,
                    topicosTotal,
                    topicosVistos,
                    topicosFaltam,
                    coberturaPerc,
                    p1Faltam,
                    totalQuestoes,
                    totalAcertos,
                    totalErros,
                    rendimentoPerc,
                    totalRevisoes,
                    revisoesAnki,
                    revisoesTopico,
                    totalSessoes: sessoesDisc.length,
                    horasEstudadasFmt,
                    ultimoEstudoTexto,
                    ultimaObservacao
                };
                modalPreviewBlocoAberto.value = true;
                return;
            }

            const voltaAtual = cicloAtivo.value.voltas_completas || 0;
            let sessoesBloco = sessoes.value.filter(s => s.bloco_ciclo_id === blocoClicado.id);
            if (sessoesBloco.length === 0) {
                sessoesBloco = sessoes.value.filter(
                    s => s.ciclo_id === cicloAtivo.value.id &&
                         s.disciplina_id === blocoClicado.disciplina_id &&
                         (s.volta_ciclo === voltaAtual || s.volta_ciclo === undefined || s.volta_ciclo === null)
                );
            }
            if (sessoesBloco.length > 0) {
                const ultimaSessao = sessoesBloco.reduce((a, b) => (new Date(a.data_criacao) > new Date(b.data_criacao) ? a : b));
                let topicoTitulo = '';
                if (ultimaSessao.topico_id) {
                    for (const ed of (editais.value || [])) {
                        for (const disc of (ed.disciplinas || [])) {
                            const tFound = (disc.topicos || []).find(t => Number(t.id) === Number(ultimaSessao.topico_id));
                            if (tFound) {
                                topicoTitulo = tFound.titulo;
                                break;
                            }
                        }
                        if (topicoTitulo) break;
                    }
                }
                resumoSessaoAtual.value = {
                    sessao: ultimaSessao,
                    bloco: blocoClicado,
                    topicoTitulo
                };
                modalResumoAberto.value = true;
            } else {
                mostrarAlerta('Nenhuma sessão registrada para este bloco na volta atual (bloco pulado).', 'aviso');
            }
        }

        function abrirModalCheckin() {
            const tempoCronometrado = timerSegundos.value >= 60 ? Math.round(timerSegundos.value / 60) : 60;
            const isRevisao = blocoAtual.value && blocoAtual.value.disciplina && blocoAtual.value.disciplina.categoria === 'REVISAO_ANKI';
            const topicoAnki = (isRevisao && blocoAtual.value?.proximo_topico) ? blocoAtual.value.proximo_topico : null;
            const dId = topicoAnki?.disciplina_id
                ? topicoAnki.disciplina_id
                : ((!isRevisao && blocoAtual.value && blocoAtual.value.disciplina_id) ? blocoAtual.value.disciplina_id : (todasDisciplinas.value[0]?.id || ''));
            const topicoSugerido = topicoAnki || getProximoTopicoTrilha(dId);
            formSessao.value = {
                id: null,
                disciplina_id: dId,
                bloco_ciclo_id: blocoAtual.value ? blocoAtual.value.id : null,
                topico_id: topicoSugerido ? topicoSugerido.id : '',
                tempo_estudado_minutos: tempoCronometrado,
                qtd_questoes_total: 0,
                qtd_acertos: 0,
                qtd_erros: 0,
                is_revisao_anki: isRevisao,
                avancar_ciclo: true,
                observacoes: '',
                retomar_topico_no_ciclo: true,
                data: getDataHojeLocal()
            };
            observacaoSessaoExpandida.value = false;
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        }

        function abrirModalCheckinComBloco(b) {
            const bloco = b || blocoAtual.value;
            const isRevisao = bloco && bloco.disciplina && bloco.disciplina.categoria === 'REVISAO_ANKI';
            const tempoSugerido = timerSegundos.value >= 60
                ? Math.round(timerSegundos.value / 60)
                : 60; // 60 min por padrão conforme solicitado
            const topicoAnki = (isRevisao && bloco?.proximo_topico) ? bloco.proximo_topico : null;
            const dId = topicoAnki?.disciplina_id
                ? topicoAnki.disciplina_id
                : ((bloco && !isRevisao) ? bloco.disciplina_id : (todasDisciplinas.value[0]?.id || ''));
            const topicoSugerido = topicoAnki || getProximoTopicoTrilha(dId);

            formSessao.value = {
                id: null,
                is_revisao_anki: isRevisao,
                disciplina_id: dId,
                bloco_ciclo_id: bloco ? bloco.id : (blocoAtual.value ? blocoAtual.value.id : null),
                topico_id: topicoSugerido ? topicoSugerido.id : '',
                tempo_estudado_minutos: tempoSugerido,
                qtd_questoes_total: 0,
                qtd_acertos: 0,
                qtd_erros: 0,
                avancar_ciclo: true,
                observacoes: '',
                retomar_topico_no_ciclo: true,
                data: getDataHojeLocal()
            };
            observacaoSessaoExpandida.value = false;
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        }

        async function salvarSessaoEstudo() {
            if (salvandoSessao.value) return;

            if (!formSessao.value.is_revisao_anki && topicosDaDisciplina.value.length > 0 && !formSessao.value.topico_id) {
                mostrarAlerta('Selecione o Tópico Estudado para contabilizar a cobertura do edital.', 'erro');
                return;
            }

            if (!formSessao.value.is_revisao_anki && formSessao.value.qtd_acertos === 0 && formSessao.value.qtd_erros === 0) {
                mostrarAlerta('Registre pelo menos 1 questão (acerto ou erro) na sessão.', 'erro');
                return;
            }

            if (!formSessao.value.data) {
                formSessao.value.data = getDataHojeLocal();
            }

            const hoje = getDataHojeLocal();
            if (formSessao.value.data > hoje) {
                mostrarAlerta('Não é permitido registrar sessões em datas futuras.', 'erro');
                return;
            }

            const a = Math.max(0, Number(formSessao.value.qtd_acertos) || 0);
            const e = Math.max(0, Number(formSessao.value.qtd_erros) || 0);
            formSessao.value.qtd_acertos = a;
            formSessao.value.qtd_erros = e;
            formSessao.value.qtd_questoes_total = a + e;

            const oldVoltas = cicloAtivo.value ? (cicloAtivo.value.voltas_completas || 0) : 0;
            let oldPerc = 0;
            try {
                if (cicloAtivo.value && editais.value) {
                    const ed = editais.value.find(item => item.id === cicloAtivo.value.edital_id);
                    if (ed) oldPerc = getEstatisticasEdital(ed).perc_visto;
                }
            } catch (err) {
                console.warn(err);
            }

            const method = formSessao.value.id ? 'PUT' : 'POST';
            const url = formSessao.value.id ? `/api/sessoes/${formSessao.value.id}` : '/api/sessoes';

            const payload = { ...formSessao.value };
            if (payload.topico_id === '' || payload.topico_id === null || payload.topico_id === undefined) {
                payload.topico_id = null;
            } else {
                payload.topico_id = parseInt(payload.topico_id, 10);
            }
            if (payload.bloco_ciclo_id === '' || payload.bloco_ciclo_id === undefined) {
                payload.bloco_ciclo_id = null;
            } else if (payload.bloco_ciclo_id !== null) {
                payload.bloco_ciclo_id = parseInt(payload.bloco_ciclo_id, 10);
            }
            if (!payload.id && !payload.bloco_ciclo_id && blocoAtual.value) {
                payload.bloco_ciclo_id = blocoAtual.value.id;
            }
            if (payload.avancar_ciclo === undefined) {
                payload.avancar_ciclo = true;
            }
            payload.observacoes = (payload.observacoes || '').trim() || null;

            const discIdNum = Number(payload.disciplina_id);
            const topIdNum = payload.topico_id ? Number(payload.topico_id) : null;
            const temObservacao = Boolean(payload.observacoes);
            const retomarNoCiclo = Boolean(formSessao.value.retomar_topico_no_ciclo);
            payload.retomar_topico_no_ciclo = retomarNoCiclo;

            salvandoSessao.value = true;
            let res;
            try {
                res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } catch (netErr) {
                console.error('Erro de rede no fetch:', netErr);
                mostrarAlerta('Erro de rede ao salvar sessão.', 'erro');
                salvandoSessao.value = false;
                return;
            }

            if (!res.ok) {
                const errJson = await res.json().catch(() => ({}));
                mostrarAlerta(errJson.detail || 'Erro ao salvar sessão.', 'erro');
                salvandoSessao.value = false;
                return;
            }

            if (discIdNum && !payload.is_revisao_anki) {
                if (topIdNum && temObservacao && retomarNoCiclo) {
                    topicoSelecionadoManualPorDisciplina.value = {
                        ...(topicoSelecionadoManualPorDisciplina.value || {}),
                        [discIdNum]: topIdNum
                    };
                } else if (!temObservacao || !retomarNoCiclo) {
                    const copia = { ...(topicoSelecionadoManualPorDisciplina.value || {}) };
                    delete copia[discIdNum];
                    topicoSelecionadoManualPorDisciplina.value = copia;
                }
            }

            modalCheckinAberto.value = false;
            observacaoSessaoExpandida.value = false;
            salvandoSessao.value = false;
            resetTimer();

            try {
                await atualizarDadosCicloESessoes();

                let newPerc = 0;
                if (cicloAtivo.value && editais.value) {
                    const ed = editais.value.find(item => item.id === cicloAtivo.value.edital_id);
                    if (ed) newPerc = getEstatisticasEdital(ed).perc_visto;
                }

                const oldDecile = Math.floor(oldPerc / 10);
                const newDecile = Math.floor(newPerc / 10);

                if (newDecile > oldDecile && newDecile > 0) {
                    triggerConfetti();
                    mostrarAlerta(`Parabéns! Você atingiu ${newDecile * 10}% de cobertura do edital!`, 'sucesso');
                } else if (cicloAtivo.value && cicloAtivo.value.voltas_completas > oldVoltas) {
                    triggerConfetti();
                    mostrarAlerta('Sessão registrada! Parabéns, você completou uma volta inteira do ciclo!', 'sucesso');
                } else {
                    mostrarAlerta('Sessão de estudo registrada com sucesso!', 'sucesso');
                }

                renderDonut();
                scrollToCurrentBlock();
            } catch (uiErr) {
                console.error('Erro pós-salvamento na interface:', uiErr);
                mostrarAlerta('Sessão registrada com sucesso!', 'sucesso');
            }
        }

        function editarSessao(s) {
            const obsExistente = (s.observacoes || '').trim();
            formSessao.value = {
                id: s.id,
                disciplina_id: s.disciplina_id,
                bloco_ciclo_id: s.bloco_ciclo_id,
                topico_id: s.topico_id || '',
                tempo_estudado_minutos: s.tempo_estudado_minutos,
                qtd_questoes_total: s.qtd_questoes_total,
                qtd_acertos: s.qtd_acertos,
                qtd_erros: s.qtd_erros,
                is_revisao_anki: s.is_revisao_anki,
                avancar_ciclo: false,
                observacoes: s.observacoes || '',
                retomar_topico_no_ciclo: true,
                data: s.data
            };
            observacaoSessaoExpandida.value = Boolean(obsExistente);
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        }

        async function excluirSessao(id) {
            if (!confirm('Deseja realmente excluir este registro de sessão?')) return;
            try {
                const res = await fetch(`/api/sessoes/${id}`, { method: 'DELETE' });
                if (res.ok) {
                    mostrarAlerta('Sessão excluída com sucesso!', 'sucesso');
                    await loadAllData();
                } else {
                    mostrarAlerta('Erro ao excluir sessão.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao excluir sessão.', 'erro');
            }
        }

        async function excluirTodasSessoes() {
            if (!confirm('Tem certeza que deseja apagar TODAS as sessões de estudo? Esta ação não pode ser desfeita e as métricas serão zeradas.')) return;
            try {
                const r = await fetch('/api/sessoes/todas', { method: 'DELETE' });
                if (r.ok) {
                    sessoes.value = [];
                    mostrarAlerta('Todas as sessões foram excluídas!', 'sucesso');
                    await loadAllData();
                } else {
                    mostrarAlerta('Erro ao excluir sessões.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão.', 'erro');
            }
        }

        // ==========================================
        // 11. AÇÕES DE RESULTADOS E PROVAS AVULSAS
        // ==========================================
        const abrirResultados = async () => {
            abaAtiva.value = 'resultados';
            abaRaizResultados.value = 'registrar';
            await Promise.all([
                carregarResultadosAvulsos(),
                carregarResultadosEncerrados()
            ]);
        };

        const carregarResultados = async () => { };
        const salvarResultado = async () => { };

        const abrirModalDetalhesAvulso = (av) => {
            avulsoSelecionado.value = av;
        };

        const fecharModalDetalhesAvulso = () => {
            avulsoSelecionado.value = null;
        };

        const mudarAbaHistorico = (aba) => {
            abaHistorico.value = aba;
            nextTick(() => {
                setTimeout(() => {
                    if (aba === 'avulsos') renderGraficosAvulsos();
                    if (aba === 'encerrados') renderizarGraficosResultados();
                }, 120);
            });
        };

        const editarResultadoAvulso = (av) => {
            if (!av) return;
            idEmEdicaoAvulso.value = av.id;
            formAvulso.value = {
                nome_prova: av.nome_prova || '',
                banca: av.banca || '',
                data_prova: av.data_prova || '',
                acertos_basicos: (av.acertos_basicos !== null && av.acertos_basicos !== undefined) ? av.acertos_basicos : '',
                erros_basicos: (av.erros_basicos !== null && av.erros_basicos !== undefined) ? av.erros_basicos : '',
                nota_basicos: (av.nota_basicos !== null && av.nota_basicos !== undefined) ? av.nota_basicos : '',
                acertos_especificos: (av.acertos_especificos !== null && av.acertos_especificos !== undefined) ? av.acertos_especificos : '',
                erros_especificos: (av.erros_especificos !== null && av.erros_especificos !== undefined) ? av.erros_especificos : '',
                nota_especificos: (av.nota_especificos !== null && av.nota_especificos !== undefined) ? av.nota_especificos : '',
                nota_discursiva: (av.nota_discursiva !== null && av.nota_discursiva !== undefined) ? av.nota_discursiva : '',
                nota_final: (av.nota_final !== null && av.nota_final !== undefined) ? av.nota_final : '',
                total_pontos_prova: (av.total_pontos_prova !== null && av.total_pontos_prova !== undefined) ? av.total_pontos_prova : '',
                nota_corte: (av.nota_corte !== null && av.nota_corte !== undefined) ? av.nota_corte : '',
                posicao: (av.posicao !== null && av.posicao !== undefined) ? av.posicao : '',
                resultado_final: av.resultado_final || 'Aprovado'
            };
            abaAtiva.value = 'resultados';
            abaRaizResultados.value = 'registrar';
            abaRegistrar.value = 'antiga';
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        const cancelarEdicaoAvulso = () => {
            idEmEdicaoAvulso.value = null;
            formAvulso.value = {
                nome_prova: '',
                banca: '',
                data_prova: '',
                total_pontos_prova: '',
                acertos_basicos: '',
                erros_basicos: '',
                nota_basicos: '',
                acertos_especificos: '',
                erros_especificos: '',
                nota_especificos: '',
                nota_discursiva: '',
                nota_final: '',
                nota_corte: '',
                posicao: '',
                resultado_final: 'Aprovado'
            };
        };

        const salvarResultadoAvulso = async () => {
            if (salvandoAvulso.value) return;
            salvandoAvulso.value = true;
            try {
                const toNumOrNull = (v) => (v === '' || v === null || v === undefined) ? null : Number(v);
                const toIntOrNull = (v) => (v === '' || v === null || v === undefined) ? null : parseInt(v, 10);

                const payload = {
                    nome_prova: formAvulso.value.nome_prova,
                    banca: formAvulso.value.banca || null,
                    data_prova: formAvulso.value.data_prova || null,
                    nota_final: Number(formAvulso.value.nota_final) || 0,
                    nota_corte: toNumOrNull(formAvulso.value.nota_corte),
                    total_pontos_prova: toNumOrNull(formAvulso.value.total_pontos_prova),
                    acertos_basicos: toIntOrNull(formAvulso.value.acertos_basicos),
                    erros_basicos: toIntOrNull(formAvulso.value.erros_basicos),
                    nota_basicos: toNumOrNull(formAvulso.value.nota_basicos),
                    acertos_especificos: toIntOrNull(formAvulso.value.acertos_especificos),
                    erros_especificos: toIntOrNull(formAvulso.value.erros_especificos),
                    nota_especificos: toNumOrNull(formAvulso.value.nota_especificos),
                    nota_discursiva: toNumOrNull(formAvulso.value.nota_discursiva),
                    posicao: toIntOrNull(formAvulso.value.posicao) || 0,
                    resultado_final: formAvulso.value.resultado_final || 'Aprovado'
                };

                const isEdicao = Boolean(idEmEdicaoAvulso.value);
                const url = isEdicao ? `/api/resultados_avulsos/${idEmEdicaoAvulso.value}` : '/api/resultados_avulsos';
                const method = isEdicao ? 'PUT' : 'POST';

                const response = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (response.ok) {
                    mostrarAlerta(isEdicao ? 'Prova antiga atualizada com sucesso!' : 'Prova antiga cadastrada com sucesso!', 'sucesso');
                    cancelarEdicaoAvulso();
                    await carregarResultadosAvulsos();
                    abaRaizResultados.value = 'historico';
                    abaHistorico.value = 'avulsos';
                    setTimeout(renderGraficosAvulsos, 150);
                } else {
                    const errData = await response.json().catch(() => ({}));
                    mostrarAlerta(errData.detail || 'Erro ao salvar prova avulsa.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de rede ao salvar prova avulsa.', 'erro');
            } finally {
                salvandoAvulso.value = false;
            }
        };

        const deletarResultadoAvulso = async (id) => {
            if (!confirm('Tem certeza que deseja excluir este registro de prova?')) return;
            try {
                const response = await fetch('/api/resultados_avulsos/' + id, { method: 'DELETE' });
                if (response.ok) {
                    mostrarAlerta('Registro excluído com sucesso.', 'sucesso');
                    await carregarResultadosAvulsos();
                    setTimeout(renderGraficosAvulsos, 120);
                } else {
                    mostrarAlerta('Erro ao excluir prova avulsa.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão.', 'erro');
            }
        };

        const prepararFormEncerramento = () => {
            const editalId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
            if (!editalId) return;

            const edital = editais.value.find(e => e.id === editalId);
            if (!edital || !edital.disciplinas) return;

            const discValidas = edital.disciplinas.filter(d => d.categoria !== 'REVISAO_ANKI');

            disciplinasEncerramento.value = discValidas.map(d => ({
                disciplina_id: d.id,
                nome: d.nome,
                grupo: d.grupo_conhecimento || (d.categoria === 'ESPECIFICAS' ? 'ESPECIFICOS' : 'BASICOS'),
                acertos: 0,
                erros: 0
            }));

            if (cicloAtivo.value) {
                formResultado.value.nome_prova = cicloAtivo.value.nome;
            } else if (edital) {
                formResultado.value.nome_prova = edital.nome;
            }
            if (!formResultado.value.data_prova) {
                formResultado.value.data_prova = getDataHojeLocal();
            }
        };

        const encerrarPreparacaoAvulsa = async () => {
            if (!confirm('Tem certeza que deseja encerrar esta preparação e registrá-la como Resultado Oficial?')) return;

            formResultado.value.nota_final = formAvulso.value.nota_final || 0;
            formResultado.value.nota_corte = formAvulso.value.nota_corte || 0;
            formResultado.value.nota_minima_aprovados = 0;
            formResultado.value.nota_maxima_aprovados = 0;
            formResultado.value.posicao = formAvulso.value.posicao || 0;
            formResultado.value.total_vagas = 0;
            formResultado.value.resultado_final = formAvulso.value.resultado_final || 'Aprovado';

            try {
                const response = await fetch('/api/resultados/' + cicloAtivo.value.edital_id + '/encerrar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formResultado.value)
                });
                if (response.ok) {
                    resultadoAtual.value = await response.json();
                    mostrarAlerta('Preparação encerrada com sucesso!', 'sucesso');
                    setTimeout(() => { renderGraficosAvulsos(); }, 100);
                } else {
                    const errorData = await response.json().catch(() => ({}));
                    mostrarAlerta(errorData.detail || 'Erro ao encerrar preparação.', 'erro');
                }
            } catch (error) {
                console.error('Erro ao encerrar:', error);
                mostrarAlerta('Erro de conexão ao encerrar a preparação.', 'erro');
            }
        };

        const encerrarCicloOficial = async () => {
            if (salvandoEncerramento.value) return;

            const editalId = editandoCiclo.value
                ? (formResultado.value?.edital_id || resultadoAtual.value?.edital_id || cicloAtivo.value?.edital_id)
                : (cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null));

            if (!editalId) {
                mostrarAlerta('Nenhum edital selecionado ou ativo.', 'erro');
                return;
            }

            const totais = totaisEncerramento.value;

            const payload = {
                nota_final: Number(formResultado.value.nota_final) || 0,
                nota_corte: Number(formResultado.value.nota_corte) || 0,
                total_pontos_prova: formResultado.value.total_pontos_prova ? Number(formResultado.value.total_pontos_prova) : null,
                nota_minima_aprovados: Number(formResultado.value.nota_minima_aprovados) || 0,
                nota_maxima_aprovados: Number(formResultado.value.nota_maxima_aprovados) || 0,
                posicao: Number(formResultado.value.posicao) || 0,
                total_vagas: Number(formResultado.value.total_vagas) || 0,
                resultado_final: formResultado.value.resultado_final || 'Aprovado',
                acertos_basicos: totais.acertosBasicos,
                erros_basicos: totais.errosBasicos,
                nota_basicos: totais.acertosBasicos,
                acertos_especificos: totais.acertosEspec,
                erros_especificos: totais.errosEspec,
                nota_especificos: totais.acertosEspec,
                nota_discursiva: Number(formResultado.value.nota_discursiva) || 0,
                disciplinas: disciplinasEncerramento.value.map(d => ({
                    disciplina_id: d.disciplina_id,
                    acertos: Number(d.acertos) || 0,
                    erros: Number(d.erros) || 0
                }))
            };

            salvandoEncerramento.value = true;
            try {
                const url = editandoCiclo.value
                    ? `/api/resultados/${editalId}`
                    : `/api/resultados/${editalId}/encerrar`;
                const method = editandoCiclo.value ? 'PUT' : 'POST';

                const response = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (response.ok) {
                    resultadoAtual.value = await response.json();
                    const eraEdicao = editandoCiclo.value;
                    mostrarAlerta(eraEdicao ? 'Ciclo atualizado com sucesso!' : 'Preparação encerrada e arquivada no histórico!', 'sucesso');
                    editandoCiclo.value = false;

                    await Promise.all([
                        carregarEditais(),
                        carregarResultadosEncerrados()
                    ]);

                    if (!eraEdicao) {
                        const editaisAtivos = (editais.value || []).filter(e => !e.encerrado);
                        if (cicloAtivo.value && cicloAtivo.value.edital_id === editalId) {
                            cicloAtivo.value = null;
                        }
                        if (editaisAtivos.length === 0) {
                            cicloAtivo.value = null;
                            dashboardData.value = {
                                metricas_gerais: {
                                    tempo_total_minutos: 0,
                                    tempo_total_horas: 0,
                                    total_sessoes: 0,
                                    total_questoes: 0,
                                    total_acertos: 0,
                                    total_erros: 0,
                                    percentual_acerto_geral: 0
                                },
                                rendimento_disciplinas: [],
                                top_topicos_rendimento: [],
                                rendimento_historico_diario: [],
                                rendimento_semanal: []
                            };
                            matrizSemanalData.value = null;
                            calendarioData.value = null;
                            editalVerticalizadoData.value = null;
                            estadoAplicacao.value = 'wizard';
                            wizardPasso.value = 0;
                        } else {
                            await atualizarDadosCicloESessoes();
                            abaRaizResultados.value = 'historico';
                            abaHistorico.value = 'encerrados';
                            await visualizarDashboardEncerrado(editalId);
                        }
                    } else {
                        abaRaizResultados.value = 'historico';
                        abaHistorico.value = 'encerrados';
                        await visualizarDashboardEncerrado(editalId);
                    }
                } else {
                    const data = await response.json().catch(() => ({}));
                    mostrarAlerta(data.detail || 'Erro ao encerrar preparação.', 'erro');
                }
            } catch (error) {
                console.error(error);
                mostrarAlerta('Erro de conexão ao salvar encerramento.', 'erro');
            } finally {
                salvandoEncerramento.value = false;
            }
        };

        const visualizarDashboardEncerrado = async (edital_id) => {
            carregandoResultados.value = true;
            try {
                const response = await fetch('/api/resultados/' + edital_id);
                if (response.ok) {
                    resultadoAtual.value = await response.json();
                    simulacaoAjustes.value = {};
                    const totAcertos = (resultadoAtual.value.desempenho_disciplinas || []).reduce((acc, d) => acc + (Number(d.acertos_prova) || 0), 0);
                    const penCfg = Number(dadosProva.value?.fator_penalidade_erro) || 0;
                    simuladorModoPenalidade.value = (penCfg >= 1 || (totAcertos > 0 && Number(resultadoAtual.value.nota_final) < totAcertos)) ? 'cebraspe' : 'padrao';
                    abaRaizResultados.value = 'historico';
                    abaHistorico.value = 'encerrados';
                    nextTick(() => {
                        setTimeout(() => { renderizarGraficosResultados(); }, 150);
                    });
                } else {
                    mostrarAlerta('Erro ao carregar o Raio-X deste ciclo.', 'erro');
                }
            } catch (error) {
                console.error(error);
                mostrarAlerta('Erro de conexão ao carregar Raio-X.', 'erro');
            } finally {
                carregandoResultados.value = false;
            }
        };

        const editarCicloEncerrado = async (res) => {
            await visualizarDashboardEncerrado(res.edital_id);

            editandoCiclo.value = true;
            abaAtiva.value = 'resultados';
            abaRaizResultados.value = 'registrar';
            abaRegistrar.value = 'encerramento';

            const edital = editais.value.find(e => e.id === res.edital_id);
            if (edital && edital.disciplinas) {
                const discValidas = edital.disciplinas.filter(d => d.categoria !== 'REVISAO_ANKI');
                const salvas = (resultadoAtual.value?.disciplinas_resultado) || [];

                disciplinasEncerramento.value = discValidas.map(d => {
                    const encontrada = salvas.find(s => s.disciplina_id === d.id);
                    return {
                        disciplina_id: d.id,
                        nome: d.nome,
                        grupo: d.grupo_conhecimento || (d.categoria === 'ESPECIFICAS' ? 'ESPECIFICOS' : 'BASICOS'),
                        acertos: encontrada ? encontrada.acertos : 0,
                        erros: encontrada ? encontrada.erros : 0
                    };
                });
            }

            formResultado.value = {
                edital_id: res.edital_id,
                nome_prova: res.nome_edital || (edital ? edital.nome : ''),
                data_prova: res.data_encerramento ? res.data_encerramento.split('T')[0] : getDataHojeLocal(),
                nota_final: res.nota_final || '',
                total_pontos_prova: (res.total_pontos_prova !== null && res.total_pontos_prova !== undefined) ? res.total_pontos_prova : (resultadoAtual.value?.total_pontos_prova || ''),
                nota_corte: res.nota_corte || '',
                nota_minima_aprovados: res.nota_minima_aprovados || '',
                nota_maxima_aprovados: res.nota_maxima_aprovados || '',
                posicao: res.posicao || '',
                total_vagas: res.total_vagas || '',
                resultado_final: res.resultado_final || 'Aprovado'
            };

            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        const deletarCicloEncerrado = async (edital_id) => {
            if (!confirm('Tem certeza que deseja excluir o encerramento deste ciclo? Ele voltará a ficar ativo.')) return;
            try {
                const res = await fetch(`/api/resultados/${edital_id}`, { method: 'DELETE' });
                if (res.ok) {
                    mostrarAlerta('Encerramento removido. O ciclo voltou a ficar ativo.', 'sucesso');
                    await carregarEditais();
                    if (resultadoAtual.value && resultadoAtual.value.edital_id === edital_id) {
                        resultadoAtual.value = null;
                    }
                    await carregarResultadosEncerrados();
                }
            } catch (e) {
                console.error(e);
                mostrarAlerta('Erro ao remover encerramento.', 'erro');
            }
        };

        const exportarPDF = () => {
            const element = document.getElementById('pdf-content');
            if (!element || typeof html2pdf === 'undefined') {
                mostrarAlerta('Biblioteca de PDF indisponível no momento.', 'erro');
                return;
            }
            const nomeArquivo = cicloAtivo.value?.nome ? `raio_x_${cicloAtivo.value.nome}.pdf` : 'raio_x_resultado.pdf';
            const opt = {
                margin: 10,
                filename: nomeArquivo,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 2 },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };
            html2pdf().set(opt).from(element).save();
        };

        // ==========================================
        // 12. RENDERIZAÇÃO DE GRÁFICOS (CHART.JS)
        // ==========================================
        const siglaDisciplinaOrbital = (nome, isAnki = false) => {
            if (isAnki) return 'ANKI';
            const raw = String(nome || '')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .toUpperCase()
                .replace(/[^A-Z0-9\s]/g, ' ')
                .trim();
            if (!raw) return 'MAT';

            const mapaExato = [
                ['REFORMA TRIBUTARIA', 'RTRIB'],
                ['LEGISLACAO TRIBUTARIA', 'LTRIB'],
                ['DIREITO TRIBUTARIO', 'DTRIB'],
                ['DIREITO ADMINISTRATIVO', 'DADM'],
                ['DIREITO CONSTITUCIONAL', 'DCON'],
                ['DIREITO CIVIL', 'DCIV'],
                ['DIREITO PENAL', 'DPEN'],
                ['LINGUA PORTUGUESA', 'PORT'],
                ['PORTUGUES', 'PORT'],
                ['CONTABILIDADE GERAL', 'CONTG'],
                ['CONTABILIDADE PUBLICA', 'CONTP'],
                ['CONTABILIDADE AVANCADA', 'CONTA'],
                ['CONTABILIDADE', 'CONT'],
                ['MICROECONOMIA', 'MICRO'],
                ['MACROECONOMIA', 'MACRO'],
                ['ECONOMIA', 'ECON'],
                ['ESTATISTICA', 'ESTAT'],
                ['MATEMATICA FINANCEIRA', 'MATF'],
                ['RACIOCINIO LOGICO', 'RLM'],
                ['AUDITORIA FISCAL', 'AUDF'],
                ['AUDITORIA', 'AUD'],
                ['FINANCAS PUBLICAS', 'FINP'],
                ['CIENCIA DE DADOS', 'DADOS'],
                ['INTELIGENCIA ARTIFICIAL', 'IA'],
                ['DESENVOLVIMENTO DE SISTEMAS', 'DEV'],
                ['INFRAESTRUTURA', 'INFRA'],
                ['SEGURANCA DA INFORMACAO', 'SEG'],
                ['BANCO DE DADOS', 'BD'],
                ['TECNOLOGIA DA INFORMACAO', 'TI'],
                ['ADMINISTRACAO FINANCEIRA', 'AFO'],
                ['ADMINISTRACAO', 'ADM']
            ];
            for (const [chave, sigla] of mapaExato) {
                if (raw.includes(chave)) return sigla;
            }

            const stop = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM', 'PARA', 'COM', 'POR', 'A', 'O']);
            const palavras = raw.split(/\s+/).filter(p => p && !stop.has(p));
            if (palavras.length === 0) return raw.slice(0, 4);
            if (palavras.length === 1) return palavras[0].slice(0, 5);
            if (palavras.length === 2) return (palavras[0].slice(0, 2) + palavras[1].slice(0, 3)).slice(0, 5);
            return palavras.slice(0, 4).map(p => p[0]).join('');
        };

        const corRendimentoOrbital = (taxa, isAnki = false) => {
            if (isAnki) {
                return { c1: '#a78bfa', c2: '#7c3aed', solid: '#8b5cf6', label: 'Revisão Anki' };
            }
            if (taxa === null || taxa === undefined || Number.isNaN(Number(taxa))) {
                return { c1: '#94a3b8', c2: '#475569', solid: '#64748b', label: 'Sem questões' };
            }
            const v = Number(taxa);
            if (v >= 86) return { c1: '#60a5fa', c2: '#1d4ed8', solid: '#2563eb', label: 'Excelente (86%+)' };
            if (v >= 76) return { c1: '#34d399', c2: '#047857', solid: '#10b981', label: 'Bom (76–85%)' };
            if (v >= 65) return { c1: '#fbbf24', c2: '#b45309', solid: '#f59e0b', label: 'Atenção (65–75%)' };
            return { c1: '#fb7185', c2: '#be123c', solid: '#f43f5e', label: 'Crítico (<65%)' };
        };

        const blocoOrbitalHover = ref(null);

        const cicloOrbitalData = computed(() => {
            const blocos = (cicloAtivo.value && Array.isArray(cicloAtivo.value.blocos)) ? cicloAtivo.value.blocos : [];
            const n = blocos.length;
            const cx = 140;
            const cy = 140;
            const r = 102;
            const nodeR = n <= 5 ? 25 : (n <= 8 ? 21 : (n <= 12 ? 17 : 13));
            const idxAtual = n > 0 ? ((Number(cicloAtivo.value?.bloco_atual_index) || 0) % n) : 0;

            if (n === 0) {
                return { nodes: [], arcs: [], pointerDeg: 0, nodeR, cx, cy, r };
            }

            const nodes = blocos.map((b, i) => {
                const ang = (-Math.PI / 2) + ((2 * Math.PI * i) / n);
                const x = cx + r * Math.cos(ang);
                const y = cy + r * Math.sin(ang);
                const isAnki = b.disciplina?.categoria === 'REVISAO_ANKI' || b.disciplina?.nome === 'REVISÃO ANKI';
                const stats = !isAnki ? getEstatisticasDisciplina(b.disciplina_id) : null;
                const taxa = (stats && stats.taxa_acerto !== null && stats.taxa_acerto !== undefined)
                    ? Number(stats.taxa_acerto)
                    : null;
                const cor = corRendimentoOrbital(taxa, isAnki);
                const nome = b.disciplina?.nome || `Bloco ${i + 1}`;
                const sigla = siglaDisciplinaOrbital(nome, isAnki);
                const isAtual = i === idxAtual;
                const concluido = Boolean(b.concluido);

                return {
                    idx: i,
                    id: b.id,
                    x,
                    y,
                    angDeg: (ang * 180) / Math.PI,
                    nome,
                    sigla,
                    isAnki,
                    isAtual,
                    concluido,
                    duracao: b.duracao_minutos || 0,
                    taxa,
                    cor,
                    gradId: `orbGrad-${i}`
                };
            });

            const arcs = [];
            if (n > 1) {
                const gapStart = (nodeR + 4) / r;
                const gapEnd = (nodeR + 8) / r;
                for (let i = 0; i < n; i++) {
                    const a1 = (-Math.PI / 2) + ((2 * Math.PI * i) / n) + gapStart;
                    const a2 = (-Math.PI / 2) + ((2 * Math.PI * (i + 1)) / n) - gapEnd;
                    if (a2 <= a1 + 0.04) continue;
                    const x1 = cx + r * Math.cos(a1);
                    const y1 = cy + r * Math.sin(a1);
                    const x2 = cx + r * Math.cos(a2);
                    const y2 = cy + r * Math.sin(a2);
                    const largeArc = (a2 - a1) > Math.PI ? 1 : 0;
                    const nextIdx = (i + 1) % n;
                    const isActiveArc = nextIdx === idxAtual;
                    arcs.push({
                        idx: i,
                        d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
                        isActiveArc,
                        cor: isActiveArc ? nodes[nextIdx].cor.solid : null
                    });
                }
            }

            const pointerDeg = (idxAtual * 360) / n;
            return { nodes, arcs, pointerDeg, nodeR, cx, cy, r };
        });

        function renderDonut() {
            nextTick(() => {
                const ctxD = document.getElementById('chartCicloDonut');
                if (!ctxD) return;

                if (chartCicloDonutInstance) {
                    chartCicloDonutInstance.destroy();
                    chartCicloDonutInstance = null;
                }

                if (!cicloAtivo.value || !cicloAtivo.value.blocos) return;

                const isDark = tema.value === 'dark';

                const labels = [];
                const data = [];
                const colors = [];
                const borderColors = [];
                const saudePorBloco = [];

                const currentIndex = cicloAtivo.value.bloco_atual_index;

                cicloAtivo.value.blocos.forEach((b, idx) => {
                    const nome = b.disciplina ? b.disciplina.nome : (getNomeDisciplina(b.disciplina_id) || `Fase ${idx + 1}`);
                    const saudeInfo = obterSaudeBlocoDonut(b);
                    const taxa = saudeInfo ? saudeInfo.taxa : null;

                    labels.push(`Fase ${idx + 1}: ${nome}`);
                    data.push(b.duracao_minutos);
                    saudePorBloco.push(
                        saudeInfo
                            ? { taxa: Number(saudeInfo.taxa.toFixed(1)), qtd: saudeInfo.qtd, origem: saudeInfo.origem }
                            : null
                    );

                    if (taxa !== null) {
                        const alpha = (idx === currentIndex || b.concluido) ? 1 : (isDark ? 0.35 : 0.32);
                        colors.push(getCorSaudeTaxa(taxa, isDark, alpha));
                    } else if (idx === currentIndex) {
                        colors.push(isDark ? '#22D3EE' : '#2563EB');
                    } else if (b.concluido) {
                        colors.push(isDark ? '#64748B' : '#94A3B8');
                    } else {
                        colors.push(isDark ? '#162335' : '#E2E8F0');
                    }
                    borderColors.push(isDark ? '#2b4162' : '#ffffff');
                });

                chartCicloDonutInstance = new Chart(ctxD, {
                    type: 'doughnut',
                    data: {
                        labels: labels,
                        datasets: [{
                            data: data,
                            backgroundColor: colors,
                            borderColor: borderColors,
                            borderWidth: data.map((_, i) => i === currentIndex ? 4 : 2),
                            hoverOffset: 6,
                            offset: data.map((_, i) => i === currentIndex ? 12 : 0)
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '70%',
                        layout: { padding: 6 },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function (context) {
                                        let label = context.label || '';
                                        if (label) label += ': ';
                                        label += context.parsed + ' min';
                                        const saude = saudePorBloco[context.dataIndex];
                                        if (saude) {
                                            const tipoTxt = saude.origem === 'ciclo_atual' ? 'Ciclo atual' : 'Geral da matéria';
                                            label += ` · ${tipoTxt}: ${saude.taxa}% (${saude.qtd}q)`;
                                        } else {
                                            label += ' · Sem questões';
                                        }
                                        return label;
                                    }
                                }
                            }
                        }
                    },
                    plugins: [{
                        id: 'activeSlicePointer',
                        afterDraw(chart) {
                            if (!cicloAtivo.value && !editandoCiclo.value) return;
                            const ctx = chart.ctx;
                            const activeIdx = cicloAtivo.value.bloco_atual_index;
                            const isDark = tema.value === 'dark';

                            const meta = chart.getDatasetMeta(0);
                            if (!meta || !meta.data[activeIdx]) return;

                            const arc = meta.data[activeIdx];
                            const centerAngle = (arc.startAngle + arc.endAngle) / 2;

                            const distance = 18;
                            const offset = arc.options.offset || 0;
                            const targetRadius = arc.outerRadius + offset + 6;
                            const targetX = arc.x + Math.cos(centerAngle) * targetRadius;
                            const targetY = arc.y + Math.sin(centerAngle) * targetRadius;

                            const startRadius = targetRadius + distance;
                            const startX = arc.x + Math.cos(centerAngle) * startRadius;
                            const startY = arc.y + Math.sin(centerAngle) * startRadius;

                            ctx.save();
                            ctx.shadowColor = isDark ? 'rgba(34, 211, 238, 0.45)' : 'rgba(37, 99, 235, 0.35)';
                            ctx.shadowBlur = 8;

                            ctx.beginPath();
                            ctx.moveTo(startX, startY);
                            ctx.lineTo(targetX, targetY);
                            ctx.strokeStyle = isDark ? '#22D3EE' : '#334155';
                            ctx.lineWidth = 2.5;
                            ctx.stroke();

                            ctx.beginPath();
                            ctx.arc(startX, startY, 3.5, 0, 2 * Math.PI);
                            ctx.fillStyle = isDark ? '#22D3EE' : '#ffffff';
                            ctx.fill();
                            ctx.lineWidth = 2;
                            ctx.stroke();

                            const angle = Math.atan2(targetY - startY, targetX - startX);
                            ctx.beginPath();
                            ctx.moveTo(targetX, targetY);
                            ctx.lineTo(targetX - 12 * Math.cos(angle - Math.PI / 7), targetY - 12 * Math.sin(angle - Math.PI / 7));
                            ctx.lineTo(targetX - 7 * Math.cos(angle), targetY - 7 * Math.sin(angle));
                            ctx.lineTo(targetX - 12 * Math.cos(angle + Math.PI / 7), targetY - 12 * Math.sin(angle + Math.PI / 7));
                            ctx.closePath();
                            ctx.fillStyle = isDark ? '#22D3EE' : '#334155';
                            ctx.fill();

                            ctx.restore();
                        }
                    }]
                });
            });
        }

        function renderCharts() {
            const ctxD = document.getElementById('chartDisciplinas');
            const ctxES = document.getElementById('chartEvolucaoSemanal');
            const ctxE = document.getElementById('chartEvolucao');
            if (!ctxD || !ctxES || !ctxE || !dashboardData.value) return;

            const discData = dashboardData.value.rendimento_disciplinas || [];
            if (chartDiscInstance) chartDiscInstance.destroy();
            chartDiscInstance = new Chart(ctxD, {
                type: 'bar',
                data: {
                    labels: discData.map(d => d.disciplina_nome.substring(0, 16)),
                    datasets: [{
                        label: '% Acerto',
                        data: discData.map(d => d.percentual_acerto),
                        backgroundColor: discData.map(d => d.percentual_acerto >= 80 ? '#10b981' : (d.percentual_acerto >= 60 ? '#f59e0b' : '#f43f5e')),
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, max: 100 } }
                }
            });

            const totaisSemanais = getTotaisMatrizSemanal();
            if (chartEvolucaoSemanalInstance) chartEvolucaoSemanalInstance.destroy();
            chartEvolucaoSemanalInstance = new Chart(ctxES, {
                type: 'line',
                data: {
                    labels: (matrizSemanalData.value && matrizSemanalData.value.labels) ? matrizSemanalData.value.labels : [],
                    datasets: [{
                        label: '% Acertos na Semana',
                        data: (totaisSemanais && totaisSemanais.semanas) ? totaisSemanais.semanas.map(s => parseFloat(s.percentual)) : [],
                        borderColor: '#6366f1',
                        backgroundColor: 'rgba(99, 102, 241, 0.12)',
                        fill: true,
                        tension: 0.35,
                        borderWidth: 2.5,
                        pointBackgroundColor: '#6366f1',
                        pointRadius: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { min: 0, max: 100 } }
                }
            });

            const hist = dashboardData.value.rendimento_historico_diario || [];
            if (chartEvolucaoInstance) chartEvolucaoInstance.destroy();
            chartEvolucaoInstance = new Chart(ctxE, {
                type: 'line',
                data: {
                    labels: hist.map(h => formatarData(h.data)),
                    datasets: [{
                        label: '% Acertos no Dia',
                        data: hist.map(h => h.percentual_acerto),
                        borderColor: '#2563eb',
                        backgroundColor: 'rgba(37, 99, 235, 0.1)',
                        fill: true,
                        tension: 0.3,
                        borderWidth: 2.5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, max: 100 } }
                }
            });
        }

        function renderCalendarioAnalytics() {
            nextTick(() => {
                if (!calendarioData.value || !calendarioData.value.analytics) return;
                const analytics = calendarioData.value.analytics;
                const isDark = document.documentElement.classList.contains('dark') || (typeof tema !== 'undefined' && tema.value === 'dark');

                const ctxAd = document.getElementById('chartAderencia');
                if (ctxAd) {
                    if (chartAderenciaInstance) chartAderenciaInstance.destroy();
                    chartAderenciaInstance = new Chart(ctxAd, {
                        type: 'doughnut',
                        data: {
                            labels: ['Estudados', 'Não Estudados'],
                            datasets: [{
                                data: [analytics.taxa_aderencia, Math.max(0, 100 - analytics.taxa_aderencia)],
                                backgroundColor: ['#38BDF8', isDark ? '#1E293B' : '#e2e8f0'],
                                borderWidth: 0
                            }]
                        },
                        options: {
                            cutout: '76%',
                            plugins: { legend: { display: false }, tooltip: { enabled: false } }
                        },
                        plugins: [{
                            id: 'textCenter',
                            beforeDraw: function (chart) {
                                const width = chart.width, height = chart.height, ctx = chart.ctx;
                                ctx.restore();
                                const fontSize = (height / 85).toFixed(2);
                                ctx.font = '800 ' + fontSize + 'em "Plus Jakarta Sans", sans-serif';
                                ctx.textBaseline = 'middle';
                                ctx.fillStyle = isDark ? '#F1F5F9' : '#0f172a';
                                const text = analytics.taxa_aderencia + '%';
                                const textX = Math.round((width - ctx.measureText(text).width) / 2);
                                const textY = height / 2;
                                ctx.fillText(text, textX, textY);
                                ctx.save();
                            }
                        }]
                    });
                }

                const ctxDS = document.getElementById('chartDiaSemana');
                if (ctxDS) {
                    if (chartDiaSemanaInstance) chartDiaSemanaInstance.destroy();
                    const dsMap = analytics.media_horas_dsemana || {};
                    const dsValues = [
                        Number(dsMap[0] !== undefined ? dsMap[0] : (dsMap['0'] || 0)),
                        Number(dsMap[1] !== undefined ? dsMap[1] : (dsMap['1'] || 0)),
                        Number(dsMap[2] !== undefined ? dsMap[2] : (dsMap['2'] || 0)),
                        Number(dsMap[3] !== undefined ? dsMap[3] : (dsMap['3'] || 0)),
                        Number(dsMap[4] !== undefined ? dsMap[4] : (dsMap['4'] || 0)),
                        Number(dsMap[5] !== undefined ? dsMap[5] : (dsMap['5'] || 0)),
                        Number(dsMap[6] !== undefined ? dsMap[6] : (dsMap['6'] || 0))
                    ];
                    chartDiaSemanaInstance = new Chart(ctxDS, {
                        type: 'bar',
                        data: {
                            labels: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
                            datasets: [{
                                label: 'Média de Horas',
                                data: dsValues,
                                backgroundColor: dsValues.map(v => v < 2 ? '#f43f5e' : (isDark ? '#60A5FA' : '#2563EB')),
                                borderRadius: 5
                            }]
                        },
                        options: {
                            maintainAspectRatio: false,
                            indexAxis: 'y',
                            plugins: {
                                legend: { display: false },
                                tooltip: {
                                    backgroundColor: isDark ? '#111827' : '#ffffff',
                                    titleColor: isDark ? '#F3F4F6' : '#0f172a',
                                    bodyColor: isDark ? '#B8C4D6' : '#334155',
                                    borderColor: isDark ? '#2D3D54' : '#cbd5e1',
                                    borderWidth: 1
                                }
                            },
                            scales: {
                                x: {
                                    beginAtZero: true,
                                    ticks: { color: isDark ? '#cbd5e1' : '#64748b' },
                                    grid: { color: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }
                                },
                                y: {
                                    ticks: { color: isDark ? '#cbd5e1' : '#334155', font: { weight: 'bold' } },
                                    grid: { display: false }
                                }
                            }
                        }
                    });
                }

                const ctxI = document.getElementById('chartIntensidade');
                if (ctxI) {
                    if (chartIntensidadeInstance) chartIntensidadeInstance.destroy();
                    const bins = { '0-1h': 0, '1-2h': 0, '2-3h': 0, '3-4h': 0, '4-5h': 0, '5h+': 0 };
                    (analytics.distribuicao_horas || []).forEach(h => {
                        if (h <= 1) bins['0-1h']++;
                        else if (h <= 2) bins['1-2h']++;
                        else if (h <= 3) bins['2-3h']++;
                        else if (h <= 4) bins['3-4h']++;
                        else if (h <= 5) bins['4-5h']++;
                        else bins['5h+']++;
                    });
                    chartIntensidadeInstance = new Chart(ctxI, {
                        type: 'bar',
                        data: {
                            labels: Object.keys(bins),
                            datasets: [{
                                label: 'Dias',
                                data: Object.values(bins),
                                backgroundColor: isDark ? '#818CF8' : '#6366f1',
                                borderRadius: 6,
                                categoryPercentage: 0.85,
                                barPercentage: 0.9
                            }]
                        },
                        options: {
                            maintainAspectRatio: false,
                            plugins: {
                                legend: { display: false },
                                tooltip: {
                                    backgroundColor: isDark ? '#111827' : '#ffffff',
                                    titleColor: isDark ? '#F3F4F6' : '#0f172a',
                                    bodyColor: isDark ? '#B8C4D6' : '#334155',
                                    borderColor: isDark ? '#2D3D54' : '#cbd5e1',
                                    borderWidth: 1
                                }
                            },
                            scales: {
                                x: {
                                    ticks: { color: isDark ? '#cbd5e1' : '#64748b' },
                                    grid: { display: false }
                                },
                                y: {
                                    beginAtZero: true,
                                    ticks: { color: isDark ? '#cbd5e1' : '#64748b' },
                                    grid: { color: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }
                                }
                            }
                        }
                    });
                }

                const ctxER = document.getElementById('chartEvolucaoRisco');
                if (ctxER) {
                    if (chartEvolucaoRiscoInstance) chartEvolucaoRiscoInstance.destroy();
                    const evolucao = analytics.evolucao_diaria || [];
                    const ma7 = [];
                    const ma30 = [];
                    for (let i = 0; i < evolucao.length; i++) {
                        let sum7 = 0, c7 = 0;
                        for (let j = Math.max(0, i - 6); j <= i; j++) { sum7 += evolucao[j].horas; c7++; }
                        ma7.push(Number((sum7 / c7).toFixed(2)));

                        let sum30 = 0, c30 = 0;
                        for (let j = Math.max(0, i - 29); j <= i; j++) { sum30 += evolucao[j].horas; c30++; }
                        ma30.push(Number((sum30 / c30).toFixed(2)));
                    }
                    chartEvolucaoRiscoInstance = new Chart(ctxER, {
                        type: 'line',
                        data: {
                            labels: evolucao.map(e => e.data.substring(5, 10).replace('-', '/')),
                            datasets: [
                                { type: 'bar', label: 'Horas no Dia', data: evolucao.map(e => e.horas), backgroundColor: isDark ? '#334155' : '#cbd5e1', borderRadius: 4, order: 3 },
                                { type: 'line', label: 'Média Móvel 7d', data: ma7, borderColor: isDark ? '#60A5FA' : '#2563eb', borderWidth: 2.5, tension: 0.3, pointRadius: 0, order: 2 },
                                { type: 'line', label: 'Média Móvel 30d', data: ma30, borderColor: isDark ? '#FBBF24' : '#f59e0b', borderWidth: 2, borderDash: [5, 5], tension: 0.3, pointRadius: 0, order: 1 }
                            ]
                        },
                        options: {
                            maintainAspectRatio: false,
                            scales: {
                                x: {
                                    ticks: { color: isDark ? '#cbd5e1' : '#64748b' },
                                    grid: { display: false }
                                },
                                y: {
                                    beginAtZero: true,
                                    suggestedMax: 7,
                                    ticks: { color: isDark ? '#cbd5e1' : '#64748b' },
                                    grid: { color: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }
                                }
                            },
                            plugins: {
                                legend: {
                                    position: 'bottom',
                                    labels: {
                                        color: isDark ? '#F1F5F9' : '#1E293B',
                                        font: { weight: '600', size: 11 }
                                    }
                                },
                                tooltip: {
                                    backgroundColor: isDark ? '#111827' : '#ffffff',
                                    titleColor: isDark ? '#F3F4F6' : '#0f172a',
                                    bodyColor: isDark ? '#B8C4D6' : '#334155',
                                    borderColor: isDark ? '#2D3D54' : '#cbd5e1',
                                    borderWidth: 1
                                }
                            }
                        },
                        plugins: [{
                            id: 'burnoutZone',
                            beforeDraw: function (chart) {
                                const yAxis = chart.scales.y;
                                const ctx = chart.ctx;
                                if (yAxis.max > 6) {
                                    const yTop = yAxis.getPixelForValue(yAxis.max);
                                    const yBottom = yAxis.getPixelForValue(6);
                                    ctx.save();
                                    ctx.fillStyle = isDark ? 'rgba(244, 63, 94, 0.15)' : 'rgba(244, 63, 94, 0.08)';
                                    ctx.fillRect(chart.chartArea.left, yTop, chart.chartArea.right - chart.chartArea.left, yBottom - yTop);
                                    ctx.fillStyle = isDark ? '#F87171' : 'rgba(225, 29, 72, 0.75)';
                                    ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
                                    ctx.fillText('ZONA DE FADIGA / BURNOUT (>6h)', chart.chartArea.left + 10, yBottom - 6);
                                    ctx.restore();
                                }
                            }
                        }]
                    });
                }
            });
        }

        const renderGraficosAvulsos = () => {
            setTimeout(() => {
                if (chartEvolucaoAvulsosInstance) {
                    chartEvolucaoAvulsosInstance.destroy();
                    chartEvolucaoAvulsosInstance = null;
                }
                if (chartDesempenhoAvulsosInstance) {
                    chartDesempenhoAvulsosInstance.destroy();
                    chartDesempenhoAvulsosInstance = null;
                }

                const canvasEv = document.getElementById('chartEvolucaoAvulsos');
                const canvasDes = document.getElementById('chartDesempenhoAvulsos');
                if (!canvasEv || !canvasDes) return;

                const isDark = tema.value === 'dark';
                const dadosOrdenados = [...resultadosAvulsos.value].sort((a, b) => {
                    const dataA = a.data_prova ? String(a.data_prova).trim() : '';
                    const dataB = b.data_prova ? String(b.data_prova).trim() : '';
                    if (!dataA && !dataB) return (a.id || 0) - (b.id || 0);
                    if (!dataA) return -1;
                    if (!dataB) return 1;
                    if (dataA !== dataB) return dataA.localeCompare(dataB);
                    return (a.id || 0) - (b.id || 0);
                });
                const labels = dadosOrdenados.map(a => a.nome_prova);

                const ctxEv = canvasEv.getContext('2d');
                chartEvolucaoAvulsosInstance = new Chart(ctxEv, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [
                            {
                                label: 'Distância do Corte (%)',
                                data: dadosOrdenados.map(a => {
                                    if (a.nota_corte === null || a.nota_corte === undefined || a.nota_final === null || a.nota_final === undefined) return null;
                                    const nota = Number(a.nota_final);
                                    const corte = Number(a.nota_corte);
                                    const totalPts = Number(a.total_pontos_prova);
                                    if (totalPts > 0) return Number((((nota - corte) / totalPts) * 100).toFixed(2));
                                    if (corte > 0) return Number((((nota / corte) - 1) * 100).toFixed(2));
                                    return null;
                                }),
                                borderColor: isDark ? '#60A5FA' : '#2563EB',
                                backgroundColor: isDark ? 'rgba(96, 165, 250, 0.15)' : 'rgba(37, 99, 235, 0.12)',
                                fill: true,
                                tension: 0.3,
                                pointRadius: 5,
                                pointHoverRadius: 8,
                                pointBackgroundColor: isDark ? '#60A5FA' : '#2563EB',
                                pointBorderColor: isDark ? '#111827' : '#ffffff',
                                pointBorderWidth: 2
                            },
                            {
                                label: 'Linha de Corte (0%)',
                                data: dadosOrdenados.map(() => 0),
                                borderColor: isDark ? '#F87171' : '#EF4444',
                                borderDash: [6, 4],
                                borderWidth: 2,
                                fill: false,
                                tension: 0,
                                pointRadius: 0,
                                pointHoverRadius: 0
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                ticks: {
                                    color: isDark ? '#B8C4D6' : '#64748B',
                                    font: { size: 12 },
                                    maxRotation: 0,
                                    autoSkip: true
                                },
                                grid: {
                                    color: isDark ? 'rgba(45, 61, 84, 0.4)' : 'rgba(226, 232, 240, 0.8)'
                                }
                            },
                            y: {
                                ticks: {
                                    color: isDark ? '#B8C4D6' : '#64748B',
                                    font: { size: 12 },
                                    callback: function (val) {
                                        return (val >= 0 ? '+' : '') + val + '%';
                                    }
                                },
                                grid: {
                                    color: isDark ? 'rgba(45, 61, 84, 0.4)' : 'rgba(226, 232, 240, 0.8)'
                                }
                            }
                        },
                        plugins: {
                            legend: {
                                labels: {
                                    color: isDark ? '#F3F4F6' : '#1E293B',
                                    font: { size: 12, weight: '600' }
                                }
                            },
                            tooltip: {
                                backgroundColor: isDark ? '#111827' : '#ffffff',
                                titleColor: isDark ? '#F3F4F6' : '#0f172a',
                                bodyColor: isDark ? '#B8C4D6' : '#334155',
                                borderColor: isDark ? '#2D3D54' : '#e2e8f0',
                                borderWidth: 1,
                                padding: 10,
                                callbacks: {
                                    label: function (context) {
                                        let label = context.dataset.label || '';
                                        if (label) label += ': ';
                                        if (context.parsed.y !== null) {
                                            const yVal = Number(context.parsed.y);
                                            label += (yVal >= 0 ? '+' : '') + yVal.toFixed(2).replace('.', ',') + '%';
                                        }
                                        return label;
                                    }
                                }
                            }
                        }
                    }
                });

                const ctxDes = canvasDes.getContext('2d');
                chartDesempenhoAvulsosInstance = new Chart(ctxDes, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [
                            {
                                label: 'Básicos (% Acerto)',
                                data: dadosOrdenados.map(a => {
                                    const ac = Number(a.acertos_basicos) || 0;
                                    const er = Number(a.erros_basicos) || 0;
                                    return (ac + er > 0) ? Number(((ac / (ac + er)) * 100).toFixed(1)) : 0;
                                }),
                                backgroundColor: isDark ? '#60A5FA' : '#2563EB',
                                borderRadius: 6
                            },
                            {
                                label: 'Específicos (% Acerto)',
                                data: dadosOrdenados.map(a => {
                                    const ac = Number(a.acertos_especificos) || 0;
                                    const er = Number(a.erros_especificos) || 0;
                                    return (ac + er > 0) ? Number(((ac / (ac + er)) * 100).toFixed(1)) : 0;
                                }),
                                backgroundColor: isDark ? '#C4B5FD' : '#8B5CF6',
                                borderRadius: 6
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: {
                            x: {
                                ticks: {
                                    color: isDark ? '#B8C4D6' : '#64748B',
                                    font: { size: 12 },
                                    maxRotation: 0,
                                    autoSkip: true
                                },
                                grid: { display: false }
                            },
                            y: {
                                min: 0,
                                max: 100,
                                ticks: {
                                    color: isDark ? '#B8C4D6' : '#64748B',
                                    font: { size: 12 },
                                    callback: function (value) { return value + '%'; }
                                },
                                grid: {
                                    color: isDark ? 'rgba(45, 61, 84, 0.4)' : 'rgba(226, 232, 240, 0.8)'
                                }
                            }
                        },
                        plugins: {
                            legend: {
                                labels: {
                                    color: isDark ? '#F3F4F6' : '#1E293B',
                                    font: { size: 12, weight: '600' }
                                }
                            },
                            tooltip: {
                                backgroundColor: isDark ? '#111827' : '#ffffff',
                                titleColor: isDark ? '#F3F4F6' : '#0f172a',
                                bodyColor: isDark ? '#B8C4D6' : '#334155',
                                borderColor: isDark ? '#2D3D54' : '#e2e8f0',
                                borderWidth: 1,
                                padding: 10,
                                callbacks: {
                                    label: function (context) {
                                        let label = context.dataset.label || '';
                                        if (label) label += ': ';
                                        if (context.parsed.y !== null) label += context.parsed.y + '%';
                                        return label;
                                    }
                                }
                            }
                        }
                    }
                });
            }, 100);
        };

        const renderizarGraficosResultados = () => {
            if (!resultadoAtual.value) return;

            gerarInsightsRaioX();

            const ctxScatter = document.getElementById('scatterRaioX');
            const ctxRadar = document.getElementById('radarChartNotas');
            if (!ctxScatter && !ctxRadar) {
                setTimeout(renderizarGraficosResultados, 100);
                return;
            }

            if (ctxRadar) {
                if (window.radarChartInstance) window.radarChartInstance.destroy();
                window.radarChartInstance = new Chart(ctxRadar, {
                    type: 'radar',
                    data: {
                        labels: ['Sua Nota', 'Nota Corte', 'Mín. Aprovado', 'Máx. Aprovado'],
                        datasets: [{
                            label: 'Pontuação',
                            data: [
                                Number(resultadoAtual.value.nota_final) || 0,
                                Number(resultadoAtual.value.nota_corte) || 0,
                                Number(resultadoAtual.value.nota_minima_aprovados) || 0,
                                Number(resultadoAtual.value.nota_maxima_aprovados) || 0
                            ],
                            backgroundColor: 'rgba(99, 102, 241, 0.2)',
                            borderColor: 'rgba(99, 102, 241, 1)',
                            pointBackgroundColor: 'rgba(99, 102, 241, 1)'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        scales: { r: { beginAtZero: true } }
                    }
                });
            }

            const ctxBar = document.getElementById('barChartDisciplinas');
            if (ctxBar && resultadoAtual.value.desempenho_disciplinas) {
                if (window.barChartInstance) window.barChartInstance.destroy();

                const labels = resultadoAtual.value.desempenho_disciplinas.map(d => d.nome);
                const dataAcerto = resultadoAtual.value.desempenho_disciplinas.map(d => d.percentual_acerto);
                const dataVisto = resultadoAtual.value.desempenho_disciplinas.map(d => d.percentual_visto);

                window.barChartInstance = new Chart(ctxBar, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [
                            { label: '% Acerto', data: dataAcerto, backgroundColor: 'rgba(16, 185, 129, 0.8)', borderRadius: 4 },
                            { label: '% Edital Visto', data: dataVisto, backgroundColor: 'rgba(99, 102, 241, 0.8)', borderRadius: 4 }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        indexAxis: 'y',
                        scales: { x: { max: 100 } }
                    }
                });
            }

            if (ctxScatter && resultadoAtual.value.desempenho_disciplinas) {
                if (window.scatterRaioXInstance) {
                    window.scatterRaioXInstance.destroy();
                    window.scatterRaioXInstance = null;
                }

                const quad = quadrantesRaioX.value;
                const getPontoCor = (d) => {
                    if (quad.dominado.some(x => x.disciplina_id === d.disciplina_id)) return '#34D399';
                    if (quad.eficienciaAlta.some(x => x.disciplina_id === d.disciplina_id)) return '#22D3EE';
                    if (quad.eficienciaBaixa.some(x => x.disciplina_id === d.disciplina_id)) return '#FBBF24';
                    return '#F87171';
                };

                const dadosScatter = resultadoAtual.value.desempenho_disciplinas.map(d => {
                    const acerto = (d.acertos_prova_perc !== undefined && d.acertos_prova_perc !== null && d.acertos_prova_perc > 0)
                        ? d.acertos_prova_perc
                        : (d.percentual_acerto || 0);
                    return {
                        x: Number((d.horas_dedicadas || 0).toFixed(1)),
                        y: Number((acerto || 0).toFixed(1)),
                        nome: d.nome,
                        revisoes: d.revisoes || 0,
                        cor: getPontoCor(d)
                    };
                });

                window.scatterRaioXInstance = new Chart(ctxScatter, {
                    type: 'scatter',
                    data: {
                        datasets: [{
                            label: 'Disciplinas',
                            data: dadosScatter,
                            backgroundColor: dadosScatter.map(d => d.cor),
                            borderColor: dadosScatter.map(d => d.cor),
                            pointRadius: 8,
                            pointHoverRadius: 11
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function (context) {
                                        const p = context.raw;
                                        return `${p.nome}: ${p.x}h estudadas | ${p.y}% acerto`;
                                    }
                                }
                            }
                        },
                        scales: {
                            x: {
                                title: { display: true, text: 'Tempo Dedicado (horas)', color: '#64748b', font: { weight: 'bold', size: 11 } },
                                beginAtZero: true
                            },
                            y: {
                                title: { display: true, text: 'Rendimento (%)', color: '#64748b', font: { weight: 'bold', size: 11 } },
                                beginAtZero: true,
                                max: 100
                            }
                        }
                    }
                });
            }
        };

        // ==========================================
        // 13. NAVEGAÇÃO DE TELAS E SCROLL AUTOMÁTICO
        // ==========================================
        function voltarAoWizard() {
            estadoAplicacao.value = 'wizard';
            wizardPasso.value = 0;
        }

        function iniciarApp() {
            estadoAplicacao.value = 'app';
            if (abaAtiva.value === 'ciclo') {
                nextTick(() => {
                    renderDonut();
                    scrollToCurrentBlock();
                });
            }
        }

        const abaDashboardModo = ref('atual'); // 'atual' | 'todas'
        const buscaDiscDashboardGlobal = ref('');
        const ordemDiscDashboardGlobal = ref('rendimento_desc');
        let chartDiscTotalizadorGlobalInst = null;

        const calendarioAnualData = ref(null);
        const carregandoCalendarioAnual = ref(false);
        const filtroPrepCalendarioAnual = ref(null);
        const diaHoverCalendarioAnual = ref(null);

        const carregarCalendarioAnual = async (ano = null) => {
            carregandoCalendarioAnual.value = true;
            try {
                const qs = (ano !== null && ano !== undefined && ano !== '') ? `?ano=${encodeURIComponent(ano)}` : '';
                const resp = await fetch(`/api/dashboard/calendario-anual${qs}`, { cache: 'no-store' });
                if (resp.ok) {
                    calendarioAnualData.value = await resp.json();
                }
            } catch (err) {
                console.error('Erro ao carregar calendário anual:', err);
            } finally {
                carregandoCalendarioAnual.value = false;
            }
        };

        const diaTemEstudoFiltrado = (dia) => {
            if (!dia || !dia.estudou || !dia.preparacoes || dia.preparacoes.length === 0) return false;
            if (!filtroPrepCalendarioAnual.value) return true;
            return dia.preparacoes.some(p => p.edital_id === filtroPrepCalendarioAnual.value);
        };

        const estiloCelulaDiaAnual = (dia) => {
            if (!dia || !dia.estudou || !dia.preparacoes || dia.preparacoes.length === 0) return {};
            const preps = filtroPrepCalendarioAnual.value
                ? dia.preparacoes.filter(p => p.edital_id === filtroPrepCalendarioAnual.value)
                : dia.preparacoes;
            if (preps.length === 0) {
                return { opacity: '0.25' };
            }
            if (preps.length === 1) {
                return {
                    backgroundColor: preps[0].cor_hex,
                    color: '#ffffff',
                    borderColor: preps[0].cor_hex
                };
            }
            const step = 100 / preps.length;
            const stops = preps.map((p, i) => {
                const ini = (i * step).toFixed(1);
                const fim = ((i + 1) * step).toFixed(1);
                return `${p.cor_hex} ${ini}% ${fim}%`;
            }).join(', ');
            return {
                background: `linear-gradient(135deg, ${stops})`,
                color: '#ffffff',
                borderColor: preps[0].cor_hex
            };
        };

        const tooltipDiaAnual = (dia) => {
            if (!dia) return '';
            if (!dia.estudou || !dia.preparacoes || dia.preparacoes.length === 0) {
                return `${dia.data_br}: Sem estudo registrado`;
            }
            const detalhes = dia.preparacoes.map(p => {
                const qTxt = p.questoes > 0 ? ` • ${p.questoes} q.` : '';
                return `Preparação: ${p.nome} (${p.horas_fmt}${qTxt})`;
            }).join(' | ');
            return `${dia.data_br} — ${detalhes}`;
        };

        const disciplinasTotalizadorGlobal = computed(() => {
            const base = historicoPreparacoesData.value?.disciplinas_globais || [];
            const termo = (buscaDiscDashboardGlobal.value || '').trim().toLowerCase();
            const filtrada = base
                .filter(d => !termo || (d.nome || '').toLowerCase().includes(termo) || (d.preparacoes || []).some(p => p.toLowerCase().includes(termo)))
                .map(d => ({
                    ...d,
                    cor: corFaixaRendimento(d.aproveitamento_perc)
                }));

            return filtrada.sort((a, b) => {
                if (ordemDiscDashboardGlobal.value === 'rendimento_asc') {
                    if (a.total_questoes === 0 && b.total_questoes > 0) return 1;
                    if (b.total_questoes === 0 && a.total_questoes > 0) return -1;
                    return a.aproveitamento_perc - b.aproveitamento_perc || b.total_questoes - a.total_questoes;
                }
                if (ordemDiscDashboardGlobal.value === 'questoes_desc') {
                    return b.total_questoes - a.total_questoes || b.aproveitamento_perc - a.aproveitamento_perc;
                }
                if (ordemDiscDashboardGlobal.value === 'horas_desc') {
                    return b.horas_estudadas - a.horas_estudadas || b.aproveitamento_perc - a.aproveitamento_perc;
                }
                // default: rendimento_desc
                if (a.total_questoes === 0 && b.total_questoes > 0) return 1;
                if (b.total_questoes === 0 && a.total_questoes > 0) return -1;
                return b.aproveitamento_perc - a.aproveitamento_perc || b.total_questoes - a.total_questoes;
            });
        });

        const totaisDisciplinasGlobal = computed(() => {
            const lista = disciplinasTotalizadorGlobal.value;
            let minutos = 0;
            let sessoesTot = 0;
            let questoes = 0;
            let acertos = 0;
            let erros = 0;
            lista.forEach(d => {
                minutos += Number(d.minutos_estudados) || 0;
                sessoesTot += Number(d.total_sessoes) || 0;
                questoes += Number(d.total_questoes) || 0;
                acertos += Number(d.total_acertos) || 0;
                erros += Number(d.total_erros) || 0;
            });
            const perc = questoes > 0 ? Number(((acertos / questoes) * 100).toFixed(1)) : 0;
            return {
                horas: Number((minutos / 60).toFixed(1)),
                sessoes: sessoesTot,
                questoes,
                acertos,
                erros,
                perc,
                cor: corFaixaRendimento(perc)
            };
        });

        const renderChartDashboardGlobal = () => {
            const ctx = document.getElementById('chartDisciplinasTotalizadorGlobal');
            if (!ctx || !historicoPreparacoesData.value) return;
            const lista = (historicoPreparacoesData.value.disciplinas_globais || [])
                .filter(d => d.total_questoes > 0)
                .sort((a, b) => b.aproveitamento_perc - a.aproveitamento_perc);

            if (chartDiscTotalizadorGlobalInst) {
                chartDiscTotalizadorGlobalInst.destroy();
                chartDiscTotalizadorGlobalInst = null;
            }

            const corBarra = (v) => {
                if (v >= 86) return '#3b82f6';
                if (v >= 76) return '#10b981';
                if (v >= 65) return '#f59e0b';
                return '#f43f5e';
            };

            chartDiscTotalizadorGlobalInst = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: lista.map(d => d.nome.length > 22 ? d.nome.substring(0, 22) + '…' : d.nome),
                    datasets: [{
                        label: '% Rendimento Consolidado',
                        data: lista.map(d => d.aproveitamento_perc),
                        backgroundColor: lista.map(d => corBarra(d.aproveitamento_perc)),
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, max: 100 } }
                }
            });
        };

        const mudarAbaDashboardModo = async (modo) => {
            abaDashboardModo.value = modo;
            if (modo === 'todas') {
                if (!historicoPreparacoesData.value) {
                    await carregarHistoricoPreparacoes();
                }
                nextTick(() => setTimeout(renderChartDashboardGlobal, 80));
            } else {
                nextTick(() => setTimeout(renderCharts, 80));
            }
        };

        const abrirDashboard = () => {
            abaAtiva.value = 'dashboard';
            if (!historicoPreparacoesData.value) {
                carregarHistoricoPreparacoes().then(() => {
                    if (abaDashboardModo.value === 'todas') {
                        nextTick(() => setTimeout(renderChartDashboardGlobal, 80));
                    }
                }).catch(() => {});
            }
            if (abaDashboardModo.value === 'todas') {
                setTimeout(renderChartDashboardGlobal, 100);
            } else {
                setTimeout(renderCharts, 100);
            }
        };

        // ==========================================
        // HISTÓRICO DE PREPARAÇÕES (VISÃO GLOBAL)
        // ==========================================
        const historicoPreparacoesData = ref(null);
        const carregandoHistoricoPreparacoes = ref(false);
        const filtroStatusHistoricoPrep = ref('todas'); // 'todas' | 'ativas' | 'encerradas'
        const ordenacaoHistoricoPrep = ref('score'); // 'score' | 'aproveitamento' | 'edital_visto' | 'horas' | 'questoes' | 'dias'
        const buscaDisciplinaHistorico = ref('');
        const filtroDesempenhoDiscHistorico = ref('todas');

        let chartHistEvolucaoMensalInst = null;
        let chartHistComparativoPrepsInst = null;
        let chartHistDiaSemanaInst = null;

        const formatarDataBR = (isoStr) => {
            if (!isoStr) return '-';
            const partes = String(isoStr).split('T')[0].split('-');
            if (partes.length !== 3) return isoStr;
            return `${partes[2]}/${partes[1]}/${partes[0]}`;
        };

        const preparacoesHistoricoFiltradas = computed(() => {
            const lista = historicoPreparacoesData.value?.preparacoes || [];
            const filtradas = lista.filter((p) => {
                if (filtroStatusHistoricoPrep.value === 'ativas') return !p.encerrado;
                if (filtroStatusHistoricoPrep.value === 'encerradas') return !!p.encerrado;
                return true;
            });
            const copia = [...filtradas];
            copia.sort((a, b) => {
                switch (ordenacaoHistoricoPrep.value) {
                    case 'aproveitamento':
                        return (b.aproveitamento_perc - a.aproveitamento_perc) || (b.total_questoes - a.total_questoes);
                    case 'edital_visto':
                        return (b.edital_visto_perc - a.edital_visto_perc) || (b.topicos_concluidos - a.topicos_concluidos);
                    case 'horas':
                        return b.horas_estudadas - a.horas_estudadas;
                    case 'questoes':
                        return b.total_questoes - a.total_questoes;
                    case 'dias':
                        return b.dias_estudados - a.dias_estudados;
                    case 'score':
                    default:
                        return (b.score_preparacao - a.score_preparacao) || (b.aproveitamento_perc - a.aproveitamento_perc);
                }
            });
            return copia;
        });

        const disciplinasHistoricoFiltradas = computed(() => {
            const lista = historicoPreparacoesData.value?.disciplinas_globais || [];
            const termo = (buscaDisciplinaHistorico.value || '').trim().toLowerCase();
            return lista.filter((d) => {
                if (filtroDesempenhoDiscHistorico.value !== 'todas' && d.status_desempenho !== filtroDesempenhoDiscHistorico.value) {
                    return false;
                }
                if (termo && !d.nome.toLowerCase().includes(termo)) {
                    return false;
                }
                return true;
            });
        });

        const renderGraficosHistoricoPreparacoes = () => {
            if (typeof Chart === 'undefined' || !historicoPreparacoesData.value) return;
            const isDark = tema.value === 'dark';
            const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';
            const tickColor = isDark ? '#94A3B8' : '#475569';

            // 1. Evolução Mensal Global (Horas + % Aproveitamento)
            const ctxMensal = document.getElementById('chartHistEvolucaoMensal');
            if (ctxMensal) {
                if (chartHistEvolucaoMensalInst) chartHistEvolucaoMensalInst.destroy();
                const serie = historicoPreparacoesData.value.evolucao_mensal || [];
                chartHistEvolucaoMensalInst = new Chart(ctxMensal, {
                    type: 'bar',
                    data: {
                        labels: serie.map(m => m.label),
                        datasets: [
                            {
                                type: 'bar',
                                label: 'Horas Estudadas',
                                data: serie.map(m => m.horas),
                                backgroundColor: isDark ? 'rgba(56, 189, 248, 0.55)' : 'rgba(37, 99, 235, 0.65)',
                                borderRadius: 6,
                                yAxisID: 'y'
                            },
                            {
                                type: 'line',
                                label: 'Aproveitamento (%)',
                                data: serie.map(m => m.aproveitamento_perc),
                                borderColor: '#10b981',
                                backgroundColor: 'rgba(16, 185, 129, 0.15)',
                                tension: 0.35,
                                pointRadius: 4,
                                yAxisID: 'y1'
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { labels: { color: tickColor, font: { size: 11 } } } },
                        scales: {
                            x: { ticks: { color: tickColor }, grid: { display: false } },
                            y: { position: 'left', beginAtZero: true, ticks: { color: tickColor }, grid: { color: gridColor } },
                            y1: { position: 'right', min: 0, max: 100, ticks: { color: tickColor, callback: (v) => v + '%' }, grid: { display: false } }
                        }
                    }
                });
            }

            // 2. Comparativo entre Preparações (Aproveitamento % vs Edital Visto %)
            const ctxPreps = document.getElementById('chartHistComparativoPreps');
            if (ctxPreps) {
                if (chartHistComparativoPrepsInst) chartHistComparativoPrepsInst.destroy();
                const preps = (historicoPreparacoesData.value.ranking_preparacoes || []).slice(0, 8);
                chartHistComparativoPrepsInst = new Chart(ctxPreps, {
                    type: 'bar',
                    data: {
                        labels: preps.map(p => p.nome.length > 18 ? p.nome.slice(0, 18) + '…' : p.nome),
                        datasets: [
                            {
                                label: 'Aproveitamento (%)',
                                data: preps.map(p => p.aproveitamento_perc),
                                backgroundColor: isDark ? 'rgba(52, 211, 153, 0.75)' : 'rgba(16, 185, 129, 0.8)',
                                borderRadius: 6
                            },
                            {
                                label: 'Edital Visto (%)',
                                data: preps.map(p => p.edital_visto_perc),
                                backgroundColor: isDark ? 'rgba(129, 140, 248, 0.75)' : 'rgba(99, 102, 241, 0.8)',
                                borderRadius: 6
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { labels: { color: tickColor, font: { size: 11 } } } },
                        scales: {
                            x: { ticks: { color: tickColor }, grid: { display: false } },
                            y: { min: 0, max: 100, ticks: { color: tickColor, callback: (v) => v + '%' }, grid: { color: gridColor } }
                        }
                    }
                });
            }

            // 3. Rendimento por Dia da Semana
            const ctxSemana = document.getElementById('chartHistDiaSemana');
            if (ctxSemana) {
                if (chartHistDiaSemanaInst) chartHistDiaSemanaInst.destroy();
                const dias = historicoPreparacoesData.value.distribuicao_dia_semana || [];
                chartHistDiaSemanaInst = new Chart(ctxSemana, {
                    type: 'bar',
                    data: {
                        labels: dias.map(d => d.dia_label),
                        datasets: [
                            {
                                type: 'bar',
                                label: 'Horas',
                                data: dias.map(d => d.horas),
                                backgroundColor: isDark ? 'rgba(251, 191, 36, 0.65)' : 'rgba(245, 158, 11, 0.75)',
                                borderRadius: 6,
                                yAxisID: 'y'
                            },
                            {
                                type: 'line',
                                label: 'Aproveitamento (%)',
                                data: dias.map(d => d.aproveitamento_perc),
                                borderColor: '#38bdf8',
                                tension: 0.35,
                                pointRadius: 4,
                                yAxisID: 'y1'
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { labels: { color: tickColor, font: { size: 11 } } } },
                        scales: {
                            x: { ticks: { color: tickColor }, grid: { display: false } },
                            y: { position: 'left', beginAtZero: true, ticks: { color: tickColor }, grid: { color: gridColor } },
                            y1: { position: 'right', min: 0, max: 100, ticks: { color: tickColor, callback: (v) => v + '%' }, grid: { display: false } }
                        }
                    }
                });
            }
        };

        const carregarHistoricoPreparacoes = async () => {
            carregandoHistoricoPreparacoes.value = true;
            try {
                const resp = await fetch('/api/dashboard/historico-preparacoes', { cache: 'no-store' });
                if (!resp.ok) throw new Error('Falha ao carregar histórico global de preparações');
                historicoPreparacoesData.value = await resp.json();
                nextTick(() => setTimeout(renderGraficosHistoricoPreparacoes, 80));
            } catch (err) {
                console.error(err);
                mostrarAlerta('Erro ao carregar o Histórico de Preparações.', 'erro');
            } finally {
                carregandoHistoricoPreparacoes.value = false;
            }
        };

        const abrirHistoricoPreparacoes = async () => {
            abaAtiva.value = 'historico_preparacoes';
            await carregarHistoricoPreparacoes();
        };

        function scrollToHojeHeatmap() {
            nextTick(() => {
                const container = document.getElementById('heatmap-container');
                const labelHoje = document.getElementById('heatmap-hoje-label');
                if (container && labelHoje) {
                    const scrollPos = labelHoje.offsetLeft - container.offsetLeft - (container.clientWidth / 2) + (labelHoje.clientWidth / 2);
                    container.scrollTo({ left: scrollPos, behavior: 'smooth' });
                }
            });
        }

        function scrollToCurrentBlock() {
            nextTick(() => {
                if (!cicloAtivo.value && !editandoCiclo.value) return;
                const idx = cicloAtivo.value.bloco_atual_index;
                const container = document.getElementById('esteira-container');
                const card = document.getElementById('bloco-' + idx);
                if (container && card) {
                    const scrollPos = card.offsetLeft - container.offsetLeft - (container.clientWidth / 2) + (card.clientWidth / 2);
                    container.scrollTo({ left: scrollPos, behavior: 'smooth' });
                }
            });
        }

        // ==========================================
        // 14. WATCHERS E LIFECYCLE
        // ==========================================
        watch(abaRaizResultados, (newVal) => {
            if (newVal === 'historico') {
                setTimeout(() => {
                    if (abaHistorico.value === 'avulsos') renderGraficosAvulsos();
                    if (abaHistorico.value === 'encerrados') renderizarGraficosResultados();
                }, 100);
            }
        });

        watch(abaHistorico, (newVal) => {
            if (newVal === 'avulsos') {
                renderGraficosAvulsos();
            }
        });

        watch(abaAtiva, (newVal) => {
            if (newVal === 'resultados' && abaRaizResultados.value === 'historico' && abaHistorico.value === 'avulsos') {
                renderGraficosAvulsos();
            }
            if (newVal === 'ciclo') {
                renderDonut();
                scrollToCurrentBlock();
            } else if (newVal === 'dashboard') {
                if (!historicoPreparacoesData.value) {
                    carregarHistoricoPreparacoes().catch(() => {});
                }
                if (abaDashboardModo.value === 'todas') {
                    setTimeout(renderChartDashboardGlobal, 100);
                } else {
                    setTimeout(renderCharts, 100);
                }
            } else if (newVal === 'heatmap') {
                if (!calendarioAnualData.value) {
                    carregarCalendarioAnual().catch(() => {});
                }
                setTimeout(renderCalendarioAnalytics, 100);
                setTimeout(scrollToHojeHeatmap, 300);
            }
        });

        watch(() => cicloAtivo.value?.bloco_atual_index, () => {
            if (abaAtiva.value === 'ciclo') {
                scrollToCurrentBlock();
                renderDonut();
            }
        });

        watch(cicloAtivo, (newCiclo) => {
            if (newCiclo && abaAtiva.value === 'ciclo') {
                renderDonut();
                scrollToCurrentBlock();
            }
            if (newCiclo && newCiclo.nome && !localStorage.getItem('orbis_painel_prova')) {
                const nomeLower = newCiclo.nome.toLowerCase();
                if (nomeLower.includes('inss')) {
                    dadosProva.value.concurso = 'INSS';
                    dadosProva.value.cargo = 'Técnico do Seguro Social';
                    dadosProva.value.especialidade = 'Geral / Previdenciário';
                    dadosProva.value.banca = 'Cebraspe';
                    dadosProva.value.estilo_banca = 'Certo / Errado (1 anula 1)';
                    dadosProva.value.nota_corte = 82.0;
                    dadosProva.value.total_vagas = '1.000 vagas';
                    dadosProva.value.local_prova = 'Nacional';
                } else if (nomeLower.includes('sefaz')) {
                    dadosProva.value.concurso = 'SEFAZ ALAGOAS';
                    dadosProva.value.cargo = 'Auditor Fiscal da Receita Estadual';
                    dadosProva.value.especialidade = 'Tecnologia da Informação';
                    dadosProva.value.banca = 'Cebraspe';
                    dadosProva.value.estilo_banca = 'Certo / Errado (1 anula 1)';
                    dadosProva.value.nota_corte = 78.5;
                    dadosProva.value.total_vagas = '35 vagas';
                    dadosProva.value.local_prova = 'Maceió - AL';
                } else {
                    dadosProva.value.concurso = newCiclo.nome;
                }
            }
        });

        onMounted(async () => {
            // Fechar modais com tecla ESC para melhor acessibilidade
            window.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    if (modalCheckinAberto.value) modalCheckinAberto.value = false;
                    if (modalResumoAberto.value) modalResumoAberto.value = false;
                    if (avulsoSelecionado.value) avulsoSelecionado.value = null;
                    if (modalConfigProvaAberto.value) modalConfigProvaAberto.value = false;
                    if (modalAlertaMarcoAberto.value) modalAlertaMarcoAberto.value = false;
                    if (modalInsightsIAAberto.value) modalInsightsIAAberto.value = false;
                }
            });

            await loadAllData();
            if (abaAtiva.value === 'ciclo') {
                renderDonut();
                scrollToCurrentBlock();
            }

            // Exibir alerta do marco (90d, 60d, 30d) automaticamente APENAS UMA VEZ por marco para a data da prova
            try {
                if (marcoAlerta.value) {
                    const marco = marcoAlerta.value.diasMarco;
                    const dataProva = dadosProva.value?.data_prova;
                    if (!marcoJaAlertado(marco, dataProva)) {
                        registrarMarcoAlertado(marco, dataProva);
                        setTimeout(() => {
                            modalAlertaMarcoAberto.value = true;
                        }, 700);
                    }
                }
            } catch (e) {
                console.warn('Erro ao verificar alerta de marco:', e);
            }
        });


        // ==========================================
        // 14.5 INTEGRAÇÃO TEC CONCURSOS (DE-PARA & LINKS DIRETOS)
        // ==========================================
        const modalVinculoTecAberto = ref(false);
        const carregandoModalTec = ref(false);
        const sincronizandoTec = ref(false);
        const topicoEmVinculacaoTec = ref(null);
        const vinculoTecAtualModal = ref(null);
        const sugestoesTecModal = ref([]);
        const sugestoesSelecionadasTec = ref([]);
        const resultadosArvoreTecModal = ref([]);
        const materiasTecLista = ref([]);
        const buscaArvoreTecQuery = ref('');
        const filtroMateriaTecId = ref('');
        const statusSessaoTec = ref({ autenticado: false, email_configurado: 'fbasantos10@gmail.com', pasta_padrao: 'Sefaz Alagoas Auditor TI' });
        const gerandoCadernoTec = ref(false);
        const autenticandoTec = ref(false);
        const inputCadernoManual = ref('');
        const salvandoCadernoManual = ref(false);
        const inputTeoriaCustom = ref('');
        const salvandoTeoriaCustom = ref(false);

        const limparNumeracaoTituloFront = (titulo) => {
            if (!titulo) return '';
            return String(titulo).replace(/^(?:\d+(?:\.\d+)*|[IVXLCDM]+)[\.\-\)\s]+/i, '').trim();
        };

        const obterUrlTecTopico = (topico) => {
            if (!topico) return 'https://www.tecconcursos.com.br/questoes/cadernos/novo/';
            if (topico.tec_vinculo) {
                if (topico.tec_vinculo.url_caderno) return topico.tec_vinculo.url_caderno;
                if (topico.tec_vinculo.url_tec) return topico.tec_vinculo.url_tec;
            }
            const limpo = limparNumeracaoTituloFront(topico.titulo || '');
            const curto = limpo.split(/[,:;()\-\/]/)[0].trim().slice(0, 45) || limpo.slice(0, 45);
            return `https://www.tecconcursos.com.br/materias/?filtro=${encodeURIComponent(curto)}&incluirAssuntos=true`;
        };

        const obterUrlCadernoTecTopico = (topico) => {
            if (!topico) return 'https://www.tecconcursos.com.br/materias';
            if (topico.tec_vinculo && topico.tec_vinculo.url_caderno) {
                return topico.tec_vinculo.url_caderno;
            }
            return obterUrlTecTopico(topico);
        };

        const obterLabelTipoVinculoTec = (vinculo) => {
            if (!vinculo || !vinculo.vinculado) return 'Busca Fallback';
            const t = vinculo.tipo_vinculo;
            if (t === 'MANUAL') return 'Fixado Manual';
            if (t === 'AUTOMATICO_EXATO') return 'Match Exato';
            if (t === 'AUTOMATICO_IA') return 'IA Semântico';
            return 'Match Fuzzy';
        };

        const atualizarVinculoTopicoLocal = (topicoId, novoVinculo) => {
            const numId = Number(topicoId);
            if (editalVerticalizadoData.value) {
                for (const chave of ['BASICOS', 'ESPECIFICOS', 'TRILHA_COMPLETA']) {
                    const lista = editalVerticalizadoData.value[chave] || [];
                    for (const d of lista) {
                        if (d.topicos) {
                            const t = d.topicos.find(x => Number(x.id) === numId);
                            if (t) t.tec_vinculo = novoVinculo;
                        }
                        if (d.proximo_topico && Number(d.proximo_topico.id) === numId) {
                            d.proximo_topico.tec_vinculo = novoVinculo;
                        }
                    }
                }
            }
            if (editais.value) {
                for (const ed of editais.value) {
                    for (const d of (ed.disciplinas || [])) {
                        const t = (d.topicos || []).find(x => Number(x.id) === numId);
                        if (t) t.tec_vinculo = novoVinculo;
                    }
                }
            }
            if (cicloAtivo.value && cicloAtivo.value.blocos) {
                for (const b of cicloAtivo.value.blocos) {
                    if (b.proximo_topico && Number(b.proximo_topico.id) === numId) {
                        b.proximo_topico.tec_vinculo = novoVinculo;
                    }
                }
            }
        };

        const carregarMateriasTec = async () => {
            if (materiasTecLista.value.length > 0) return;
            try {
                const res = await fetch('/api/tec/materias');
                if (res.ok) {
                    materiasTecLista.value = await res.json();
                }
            } catch (e) {
                console.warn('Erro ao carregar matérias TEC:', e);
            }
        };

        const buscarNaArvoreTecModal = async () => {
            if (!topicoEmVinculacaoTec.value) return;
            carregandoModalTec.value = true;
            try {
                const params = new URLSearchParams();
                if (buscaArvoreTecQuery.value && buscaArvoreTecQuery.value.trim()) {
                    params.set('q', buscaArvoreTecQuery.value.trim());
                }
                if (filtroMateriaTecId.value) {
                    params.set('materia_tec_id', String(filtroMateriaTecId.value));
                } else if (topicoEmVinculacaoTec.value.disciplina_nome) {
                    params.set('disciplina_nome', topicoEmVinculacaoTec.value.disciplina_nome);
                }
                params.set('apenas_assuntos', 'true');
                params.set('limite', '80');

                const res = await fetch(`/api/tec/arvore?${params.toString()}`);
                if (res.ok) {
                    resultadosArvoreTecModal.value = await res.json();
                }
            } catch (e) {
                console.error('Erro na busca da árvore TEC:', e);
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const abrirModalVinculoTec = async (topico, disciplinaNome = '') => {
            if (!topico || !topico.id) return;
            const nomeDisc = disciplinaNome || getNomeDisciplina(topico.disciplina_id) || '';
            topicoEmVinculacaoTec.value = {
                id: topico.id,
                titulo: topico.titulo,
                disciplina_id: topico.disciplina_id,
                disciplina_nome: nomeDisc
            };
            vinculoTecAtualModal.value = topico.tec_vinculo ? { ...topico.tec_vinculo } : { vinculado: false };
            sugestoesTecModal.value = [];
            sugestoesSelecionadasTec.value = [];
            resultadosArvoreTecModal.value = [];
            buscaArvoreTecQuery.value = '';
            filtroMateriaTecId.value = '';
            inputCadernoManual.value = '';
            inputTeoriaCustom.value = (topico.tec_vinculo && topico.tec_vinculo.url_teoria_custom) || '';
            modalVinculoTecAberto.value = true;
            carregandoModalTec.value = true;

            try {
                await carregarMateriasTec();
                const [resLink] = await Promise.all([
                    fetch(`/api/tec/topico/${topico.id}/link?incluir_sugestoes=true`),
                    buscarNaArvoreTecModal()
                ]);
                if (resLink && resLink.ok) {
                    const data = await resLink.json();
                    vinculoTecAtualModal.value = data.vinculo || { vinculado: false };
                    inputTeoriaCustom.value = (data.vinculo && data.vinculo.url_teoria_custom) || '';
                    sugestoesTecModal.value = data.sugestoes || [];
                    if (data.topico && data.topico.disciplina_nome && !topicoEmVinculacaoTec.value.disciplina_nome) {
                        topicoEmVinculacaoTec.value.disciplina_nome = data.topico.disciplina_nome;
                    }
                    atualizarVinculoTopicoLocal(topico.id, data.vinculo);
                }
            } catch (e) {
                console.error('Erro ao abrir modal vínculo TEC:', e);
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const fecharModalVinculoTec = () => {
            modalVinculoTecAberto.value = false;
        };

        const fixarVinculoManualTec = async (tecTaxonomiaDbId) => {
            if (!topicoEmVinculacaoTec.value || !tecTaxonomiaDbId) return;
            carregandoModalTec.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/vincular`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tec_taxonomia_id: Number(tecTaxonomiaDbId) })
                });
                if (res.ok) {
                    const novoVinculo = await res.json();
                    vinculoTecAtualModal.value = novoVinculo;
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, novoVinculo);
                    mostrarAlerta('Vínculo com o TEC Concursos fixado com sucesso!', 'sucesso');
                } else {
                    mostrarAlerta('Erro ao fixar vínculo com o TEC Concursos.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao salvar vínculo TEC.', 'erro');
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const removerVinculoManualTec = async () => {
            if (!topicoEmVinculacaoTec.value) return;
            carregandoModalTec.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/vincular`, {
                    method: 'DELETE'
                });
                if (res.ok) {
                    const data = await res.json();
                    vinculoTecAtualModal.value = data.vinculo;
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    mostrarAlerta('Vínculo removido. Usando busca fallback.', 'sucesso');
                }
            } catch (e) {
                mostrarAlerta('Erro ao remover vínculo TEC.', 'erro');
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const desvincularCadernoManualTec = async () => {
            if (!topicoEmVinculacaoTec.value) return;
            carregandoModalTec.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/caderno`, {
                    method: 'DELETE'
                });
                const data = await res.json();
                if (res.ok && data.sucesso) {
                    mostrarAlerta('Caderno manual removido. O tópico agora abrirá o link direto da matéria e banca no TEC!', 'sucesso');
                    vinculoTecAtualModal.value = data.vinculo;
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    inputCadernoManual.value = '';
                } else {
                    mostrarAlerta(data.detail || data.mensagem || 'Erro ao desvincular caderno.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro ao desvincular caderno: ' + e.message, 'erro');
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const associarCadernoManualTec = async () => {
            if (!topicoEmVinculacaoTec.value || !inputCadernoManual.value.trim()) {
                mostrarAlerta('Informe o número ou a URL do caderno (ex: 107798461).', 'alerta');
                return;
            }
            salvandoCadernoManual.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/associar-caderno`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        caderno_url_ou_id: inputCadernoManual.value.trim(),
                        pasta_nome: 'Sefaz Alagoas Auditor TI'
                    })
                });
                const data = await res.json();
                if (res.ok && data.sucesso) {
                    mostrarAlerta(data.mensagem || 'Caderno associado com sucesso!', 'sucesso');
                    vinculoTecAtualModal.value = data.vinculo || { vinculado: true, caderno_id: data.caderno_id };
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    inputCadernoManual.value = '';
                } else {
                    mostrarAlerta(data.detail || data.mensagem || 'Erro ao associar caderno.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro ao associar caderno: ' + e.message, 'erro');
            } finally {
                salvandoCadernoManual.value = false;
            }
        };

        const salvarLinkTeoriaCustom = async () => {
            if (!topicoEmVinculacaoTec.value || !inputTeoriaCustom.value.trim()) {
                mostrarAlerta('Informe a URL da parte teórica.', 'alerta');
                return;
            }
            salvandoTeoriaCustom.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/teoria`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url_teoria: inputTeoriaCustom.value.trim() })
                });
                const data = await res.json();
                if (res.ok && data.sucesso) {
                    vinculoTecAtualModal.value = data.vinculo;
                    inputTeoriaCustom.value = data.url_teoria_custom || inputTeoriaCustom.value.trim();
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    mostrarAlerta('Link de teoria vinculado com sucesso!', 'sucesso');
                } else {
                    mostrarAlerta(data.detail || 'Erro ao salvar link de teoria.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro ao salvar link de teoria: ' + e.message, 'erro');
            } finally {
                salvandoTeoriaCustom.value = false;
            }
        };

        const removerLinkTeoriaCustom = async () => {
            if (!topicoEmVinculacaoTec.value) return;
            salvandoTeoriaCustom.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/teoria`, {
                    method: 'DELETE'
                });
                const data = await res.json();
                if (res.ok && data.sucesso) {
                    vinculoTecAtualModal.value = data.vinculo;
                    inputTeoriaCustom.value = '';
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    mostrarAlerta('Link personalizado removido. Voltando a usar o TEC Concursos.', 'sucesso');
                } else {
                    mostrarAlerta(data.detail || 'Erro ao remover link de teoria.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro ao remover link de teoria: ' + e.message, 'erro');
            } finally {
                salvandoTeoriaCustom.value = false;
            }
        };

        const copiarTextoTec = (txt) => {
            if (!txt) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt);
                mostrarAlerta(`Termo '${txt}' copiado! Cole no filtro do TEC em 'Pesquisar por nome'.`, 'sucesso');
            } else {
                mostrarAlerta(`Copie o termo: ${txt}`, 'info');
            }
        };

        const estaSelecionadoTec = (id) => {
            return sugestoesSelecionadasTec.value.includes(Number(id));
        };

        const toggleSelecaoSugestaoTec = (id) => {
            const numId = Number(id);
            const idx = sugestoesSelecionadasTec.value.indexOf(numId);
            if (idx >= 0) {
                sugestoesSelecionadasTec.value.splice(idx, 1);
            } else {
                sugestoesSelecionadasTec.value.push(numId);
            }
        };

        const vincularSelecionadosTec = async () => {
            if (!topicoEmVinculacaoTec.value || sugestoesSelecionadasTec.value.length === 0) return;
            carregandoModalTec.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/vincular-multiplos`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tec_taxonomia_ids: sugestoesSelecionadasTec.value })
                });
                const data = await res.json();
                if (res.ok) {
                    const qtd = sugestoesSelecionadasTec.value.length;
                    vinculoTecAtualModal.value = data;
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data);
                    sugestoesSelecionadasTec.value = [];
                    mostrarAlerta(`${qtd} assunto(s) vinculado(s) com sucesso! Use "Abrir Filtro no TEC" para criar o caderno.`, 'sucesso');
                } else {
                    mostrarAlerta(data.detail || 'Erro ao vincular assuntos selecionados.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao vincular assuntos.', 'erro');
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const gerarUrlFiltroOrbisTec = (vinculo, topico) => {
            const base = 'https://www.tecconcursos.com.br/questoes/filtrar';
            if (!vinculo || !Array.isArray(vinculo.assuntos_vinculados) || vinculo.assuntos_vinculados.length === 0) {
                return (vinculo && vinculo.url_filtro_multiplos) || base;
            }
            const editalIdAtivo = cicloAtivo.value?.edital_id || (editais.value && editais.value[0]?.id);
            const editalAtivoObj = (editais.value || []).find(e => Number(e.id) === Number(editalIdAtivo));
            const nomePreparacaoAtiva = (editalAtivoObj && editalAtivoObj.nome) || (cicloAtivo.value && cicloAtivo.value.nome) || '';
            const payload = {
                nome_caderno: (topico && topico.titulo) ? topico.titulo : (vinculo.nome_assunto_tec || 'Caderno ORBIS'),
                pasta_destino: (topico && topico.disciplina_nome) ? topico.disciplina_nome : '',
                pasta_fallback: nomePreparacaoAtiva,
                banca: vinculo.banca_nome || 'Cebraspe',
                assuntos: vinculo.assuntos_vinculados.map((a) => ({
                    tec_id: a.tec_id,
                    is_materia: Boolean(a.is_materia),
                    nome: a.nome
                }))
            };
            try {
                const json = JSON.stringify(payload);
                const bytes = new TextEncoder().encode(json);
                let binary = '';
                for (let i = 0; i < bytes.length; i++) {
                    binary += String.fromCharCode(bytes[i]);
                }
                const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
                return `${base}#orbis=${b64}`;
            } catch (e) {
                return vinculo.url_filtro_multiplos || base;
            }
        };

        const removerAssuntoEspecificoTec = async (tecTaxonomiaId) => {
            if (!topicoEmVinculacaoTec.value || !tecTaxonomiaId) return;
            carregandoModalTec.value = true;
            try {
                const res = await fetch(`/api/tec/topico/${topicoEmVinculacaoTec.value.id}/vincular/${tecTaxonomiaId}`, {
                    method: 'DELETE'
                });
                const data = await res.json();
                if (res.ok) {
                    vinculoTecAtualModal.value = data.vinculo;
                    atualizarVinculoTopicoLocal(topicoEmVinculacaoTec.value.id, data.vinculo);
                    mostrarAlerta('Assunto removido do tópico.', 'sucesso');
                } else {
                    mostrarAlerta(data.detail || 'Erro ao remover assunto.', 'erro');
                }
            } catch (e) {
                mostrarAlerta('Erro de conexão ao remover assunto.', 'erro');
            } finally {
                carregandoModalTec.value = false;
            }
        };

        const sincronizarEMapearTec = async (forcarScraping = false) => {
            const edId = cicloAtivo.value?.edital_id || editais.value[0]?.id || 1;
            sincronizandoTec.value = true;
            try {
                let res;
                if (forcarScraping) {
                    res = await fetch('/api/tec/sincronizar', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            edital_id: edId,
                            executar_matching: true,
                            usar_ia_se_necessario: true
                        })
                    });
                } else {
                    res = await fetch(`/api/tec/reconciliar/${edId}?usar_ia=true`, {
                        method: 'POST'
                    });
                }
                if (res.ok) {
                    const data = await res.json();
                    await carregarEditalVerticalizado(edId);
                    const resCiclo = await fetch('/api/ciclos/ativo');
                    if (resCiclo.ok) {
                        cicloAtivo.value = await resCiclo.json();
                    }
                    const m = data.matching && Array.isArray(data.matching) ? data.matching[0] : data.matching;
                    if (m) {
                        mostrarAlerta(
                            `Mapeamento TEC concluído! ${m.total_topicos} tópicos vinculados (${m.alta_confianca_85} com alta confiança >= 85%).`,
                            'sucesso'
                        );
                    } else {
                        mostrarAlerta('Sincronização com o TEC Concursos concluída!', 'sucesso');
                    }
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao reconciliar tópicos com o TEC Concursos.', 'erro');
                }
            } catch (e) {
                console.error(e);
                mostrarAlerta('Falha de comunicação ao sincronizar TEC Concursos.', 'erro');
            } finally {
                sincronizandoTec.value = false;
            }
        };

        // ==========================================
        // 14.8 MAPA DA APROVAÇÃO (PREDIÇÃO ESTATÍSTICA & GESTÃO TEMPORAL)
        // ==========================================
        const mapaAprovacaoData = ref(null);
        const carregandoMapaAprovacao = ref(false);
        const analisandoMapaIA = ref(false);
        const salvandoMapaConfig = ref(false);
        const mostrarPainelIAMapa = ref(true);
        const subAbaMapa = ref('preditivo'); // 'preditivo' | 'configuracao'
        const subAbaTemporal = ref('projeto'); // 'projeto' | 'configuracao'
        const disciplinaSelecionadaMapaId = ref(null);
        const filtroTopicosMapa = ref('nao_estudado'); // 'nao_estudado' | 'todos' | 'em_andamento' | 'concluido'
        const disciplinaPrioridadeSelecionadaId = ref(null);
        const filtroClassificacaoPrioridade = ref('TODAS'); // 'TODAS' | 'CRÍTICA' | 'ALTA' | 'MODERADA' | 'BAIXA' | 'MANUTENÇÃO'
        const abaSimuladorProb = ref('cenarios'); // 'cenarios' | 'recuperacao' | 'sensibilidade' | 'evolucao'
        const cenarioSimuladorOverrides = ref({});
        const cenarioSimuladoResultado = ref(null);
        const simulandoCenarioMC = ref(false);
        const abaPlanoAdaptativo = ref('hoje'); // 'hoje' | 'semana' | 'revisoes' | 'disponibilidade' | 'historico'
        const filtroDiaSemanaPlano = ref('TODOS');
        const processandoPlanoAdaptativo = ref(false);
        const tarefaEmRegistroExecucao = ref(null);
        const formExecucaoTarefa = ref({
            questoes_realizadas: 15,
            acertos_obtidos: 12,
            tempo_executado_min: 45
        });
        const formDisponibilidadeAdaptativa = ref({
            horas_estudo_dia: 4.0,
            horas_fim_de_semana: 5.0,
            dias_semana_ativos: ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'],
            tempo_maximo_sessao_min: 50,
            horario_preferencial: 'Noite (19h às 23h)',
            limite_max_concentracao_disciplina_perc: 35.0
        });

        let chartMapaCurvaInstance = null;
        let chartMapaEvolucaoInstance = null;

        const formMapaConfig = ref({
            concurso: '',
            area_concurso: 'Fiscal',
            cargo: '',
            especialidade: '',
            banca: '',
            estilo_banca: '',
            data_prova: '',
            tipo_data_prova: 'Confirmada',
            nota_corte: 78.5,
            nota_minima_geral: 60.0,
            nota_minima_basicos: 50.0,
            nota_minima_especificos: 60.0,
            nota_minima_disciplina: 0.0,
            nao_zerar_disciplina: true,
            fator_penalidade_erro: 0.0,
            meta_conclusao_edital: 85.0,
            dias_disponiveis_semana: 6,
            horas_estudo_dia: 4.0,
            horas_por_topico: 1.5,
            dias_antecedencia_revisao: 21,
            horas_simulado_semana: 4.0,
            disciplinas: []
        });

        const disciplinaSelecionadaMapa = computed(() => {
            const lista = mapaAprovacaoData.value?.gestao_temporal?.progresso_disciplinas || [];
            if (lista.length === 0) return null;
            if (disciplinaSelecionadaMapaId.value) {
                const enc = lista.find(d => d.id === disciplinaSelecionadaMapaId.value);
                if (enc) return enc;
            }
            return lista[0];
        });

        const topicosFiltradosDisciplinaMapa = computed(() => {
            const disc = disciplinaSelecionadaMapa.value;
            if (!disc || !disc.topicos_lista) return [];
            const f = filtroTopicosMapa.value;
            if (f === 'todos') return disc.topicos_lista;
            return disc.topicos_lista.filter(t => t.status === f);
        });

        const rankingPrioridadesFiltrado = computed(() => {
            const lista = mapaAprovacaoData.value?.inteligencia_prioridades?.ranking_disciplinas || [];
            const f = filtroClassificacaoPrioridade.value;
            if (!f || f === 'TODAS') return lista;
            return lista.filter(d => d.classificacao === f);
        });

        const disciplinaPrioridadeSelecionada = computed(() => {
            const lista = mapaAprovacaoData.value?.inteligencia_prioridades?.ranking_disciplinas || [];
            if (lista.length === 0) return null;
            if (disciplinaPrioridadeSelecionadaId.value) {
                const enc = lista.find(d => d.disciplina_id === disciplinaPrioridadeSelecionadaId.value);
                if (enc) return enc;
            }
            return lista[0];
        });

        const selecionarDisciplinaPrioridade = (discId) => {
            disciplinaPrioridadeSelecionadaId.value = discId;
        };

        const simuladorAtivo = computed(() => {
            const base = mapaAprovacaoData.value?.simulador_probabilistico || null;
            if (!base) return null;
            if (!cenarioSimuladoResultado.value) return base;
            return {
                ...base,
                ...cenarioSimuladoResultado.value,
                analise_sensibilidade: base.analise_sensibilidade,
                simulacao_recuperacao_prioridades: base.simulacao_recuperacao_prioridades,
                evolucao_temporal_probabilidade: base.evolucao_temporal_probabilidade,
            };
        });

        const inicializarOverridesSimulador = (data) => {
            const modelos = data?.simulador_probabilistico?.modelos_disciplinas || [];
            const mapa = {};
            for (const m of modelos) {
                mapa[m.disciplina_id] = m.taxa_base_atual_perc;
            }
            cenarioSimuladorOverrides.value = mapa;
            cenarioSimuladoResultado.value = null;
        };

        const executarSimulacaoCenario = async () => {
            if (!mapaAprovacaoData.value?.simulador_probabilistico) return;
            simulandoCenarioMC.value = true;
            try {
                const modelosReais = mapaAprovacaoData.value.simulador_probabilistico.modelos_disciplinas || [];
                const overridesAlterados = {};
                for (const m of modelosReais) {
                    const valNovo = Number(cenarioSimuladorOverrides.value[m.disciplina_id]);
                    if (!isNaN(valNovo) && Math.abs(valNovo - Number(m.taxa_base_atual_perc)) >= 0.2) {
                        overridesAlterados[m.disciplina_id] = valNovo;
                    }
                }
                if (Object.keys(overridesAlterados).length === 0) {
                    cenarioSimuladoResultado.value = null;
                    return;
                }
                const res = await fetch('/api/mapa-aprovacao/simular-cenario', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: mapaAprovacaoData.value.parametros_prova?.edital_id || null,
                        overrides_desempenho: overridesAlterados,
                        n_simulacoes: 10000,
                        seed: 42
                    })
                });
                if (res.ok) {
                    cenarioSimuladoResultado.value = await res.json();
                } else {
                    mostrarAlerta('Falha ao recalcular cenário simulado.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao simular cenário:', e);
                mostrarAlerta('Erro de comunicação ao simular cenário.', 'erro');
            } finally {
                simulandoCenarioMC.value = false;
            }
        };

        const restaurarDadosReaisSimulador = () => {
            if (mapaAprovacaoData.value) {
                inicializarOverridesSimulador(mapaAprovacaoData.value);
            } else {
                cenarioSimuladoResultado.value = null;
            }
        };

        const aplicarCenarioRecuperacaoPrioridades = async (cenarioItem) => {
            if (!mapaAprovacaoData.value) return;
            inicializarOverridesSimulador(mapaAprovacaoData.value);
            if (cenarioItem && cenarioItem.disciplina_id) {
                cenarioSimuladorOverrides.value[cenarioItem.disciplina_id] = cenarioItem.desempenho_simulado_perc;
            } else if (cenarioItem === 'conjunto') {
                const listaRec = mapaAprovacaoData.value?.simulador_probabilistico?.simulacao_recuperacao_prioridades?.cenarios_recuperacao || [];
                for (const c of listaRec) {
                    cenarioSimuladorOverrides.value[c.disciplina_id] = c.desempenho_simulado_perc;
                }
            }
            abaSimuladorProb.value = 'cenarios';
            await executarSimulacaoCenario();
        };

        const tarefasSemanaFiltradas = computed(() => {
            const lista = mapaAprovacaoData.value?.plano_acao_adaptativo?.tarefas_semana || [];
            const f = filtroDiaSemanaPlano.value;
            if (!f || f === 'TODOS') return lista;
            return lista.filter(t => t.dia_semana_sigla === f);
        });

        const sincronizarFormDisponibilidadeAdaptativa = (data) => {
            const disp = data?.plano_acao_adaptativo?.configuracao_disponibilidade;
            if (!disp) return;
            formDisponibilidadeAdaptativa.value = {
                horas_estudo_dia: disp.horas_estudo_dia ?? 4.0,
                horas_fim_de_semana: disp.horas_fim_de_semana ?? 5.0,
                dias_semana_ativos: Array.isArray(disp.dias_semana_ativos) ? [...disp.dias_semana_ativos] : ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'],
                tempo_maximo_sessao_min: disp.tempo_maximo_sessao_min ?? 50,
                horario_preferencial: disp.horario_preferencial || 'Noite (19h às 23h)',
                limite_max_concentracao_disciplina_perc: disp.limite_max_concentracao_disciplina_perc ?? 35.0
            };
        };

        const alternarStatusTarefaAdaptativa = async (tarefa, novoStatus = null) => {
            if (!tarefa || processandoPlanoAdaptativo.value) return;
            const statusAlvo = novoStatus || (tarefa.status === 'concluida' ? 'pendente' : 'concluida');
            processandoPlanoAdaptativo.value = true;
            try {
                const res = await fetch('/api/mapa-aprovacao/plano-adaptativo/execucao', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: mapaAprovacaoData.value?.parametros_prova?.edital_id || null,
                        tarefa_id: tarefa.id,
                        status: statusAlvo,
                        tempo_executado_min: statusAlvo === 'concluida' ? tarefa.tempo_estimado_min : null
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.plano_acao_adaptativo && mapaAprovacaoData.value) {
                        mapaAprovacaoData.value.plano_acao_adaptativo = data.plano_acao_adaptativo;
                    }
                    mostrarAlerta(
                        statusAlvo === 'concluida'
                            ? 'Tarefa concluída! Indicadores de execução atualizados.'
                            : `Status da tarefa atualizado para ${statusAlvo}.`,
                        'sucesso'
                    );
                } else {
                    mostrarAlerta('Falha ao atualizar status da tarefa.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao atualizar tarefa:', e);
                mostrarAlerta('Erro de comunicação ao atualizar tarefa.', 'erro');
            } finally {
                processandoPlanoAdaptativo.value = false;
            }
        };

        const abrirRegistroDesempenhoTarefa = (tarefa) => {
            tarefaEmRegistroExecucao.value = tarefa;
            formExecucaoTarefa.value = {
                questoes_realizadas: tarefa.questoes_realizadas || 15,
                acertos_obtidos: tarefa.acertos_obtidos || 12,
                tempo_executado_min: tarefa.tempo_estimado_min || 45
            };
        };

        const confirmarRegistroDesempenhoTarefa = async () => {
            const tarefa = tarefaEmRegistroExecucao.value;
            if (!tarefa || processandoPlanoAdaptativo.value) return;
            processandoPlanoAdaptativo.value = true;
            try {
                const q = Math.max(1, Number(formExecucaoTarefa.value.questoes_realizadas) || 1);
                const ac = Math.min(q, Math.max(0, Number(formExecucaoTarefa.value.acertos_obtidos) || 0));
                const tMin = Math.max(5, Number(formExecucaoTarefa.value.tempo_executado_min) || tarefa.tempo_estimado_min);
                const res = await fetch('/api/mapa-aprovacao/plano-adaptativo/execucao', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: mapaAprovacaoData.value?.parametros_prova?.edital_id || null,
                        tarefa_id: tarefa.id,
                        status: 'concluida',
                        questoes_realizadas: q,
                        acertos_obtidos: ac,
                        tempo_executado_min: tMin
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.plano_acao_adaptativo && mapaAprovacaoData.value) {
                        mapaAprovacaoData.value.plano_acao_adaptativo = data.plano_acao_adaptativo;
                    }
                    tarefaEmRegistroExecucao.value = null;
                    mostrarAlerta('Execução e adaptação de desempenho registradas com sucesso!', 'sucesso');
                } else {
                    mostrarAlerta('Não foi possível registrar o desempenho da atividade.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao registrar desempenho:', e);
                mostrarAlerta('Erro de comunicação ao registrar desempenho.', 'erro');
            } finally {
                processandoPlanoAdaptativo.value = false;
            }
        };

        const executarReplanejamentoAutomatico = async () => {
            if (processandoPlanoAdaptativo.value) return;
            processandoPlanoAdaptativo.value = true;
            try {
                const res = await fetch('/api/mapa-aprovacao/plano-adaptativo/replanejar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: mapaAprovacaoData.value?.parametros_prova?.edital_id || null
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.plano_acao_adaptativo && mapaAprovacaoData.value) {
                        mapaAprovacaoData.value.plano_acao_adaptativo = data.plano_acao_adaptativo;
                    }
                    mostrarAlerta(data.replanejamento?.resumo_replanejamento || 'Semana replanejada sem sobrecarga diária.', 'sucesso');
                } else {
                    mostrarAlerta('Falha ao executar replanejamento.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao replanejar:', e);
                mostrarAlerta('Erro de comunicação ao replanejar semana.', 'erro');
            } finally {
                processandoPlanoAdaptativo.value = false;
            }
        };

        const alternarDiaDisponivelAdaptativo = (sigla) => {
            const lista = formDisponibilidadeAdaptativa.value.dias_semana_ativos || [];
            const idx = lista.indexOf(sigla);
            if (idx >= 0) {
                if (lista.length > 1) {
                    lista.splice(idx, 1);
                }
            } else {
                lista.push(sigla);
            }
        };

        const salvarDisponibilidadeAdaptativa = async () => {
            if (processandoPlanoAdaptativo.value) return;
            processandoPlanoAdaptativo.value = true;
            try {
                const res = await fetch('/api/mapa-aprovacao/plano-adaptativo/disponibilidade', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: mapaAprovacaoData.value?.parametros_prova?.edital_id || null,
                        ...formDisponibilidadeAdaptativa.value
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.plano_acao_adaptativo && mapaAprovacaoData.value) {
                        mapaAprovacaoData.value.plano_acao_adaptativo = data.plano_acao_adaptativo;
                        sincronizarFormDisponibilidadeAdaptativa(mapaAprovacaoData.value);
                    }
                    mostrarAlerta('Disponibilidade atualizada! Planejamento semanal recalculado preservando o histórico.', 'sucesso');
                } else {
                    mostrarAlerta('Falha ao atualizar disponibilidade.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao salvar disponibilidade:', e);
                mostrarAlerta('Erro de comunicação ao salvar disponibilidade.', 'erro');
            } finally {
                processandoPlanoAdaptativo.value = false;
            }
        };

        const sincronizarFormMapaConfig = (data) => {
            const p = data?.parametros_prova;
            if (!p) return;
            const discs = data.disciplinas || [];
            formMapaConfig.value = {
                concurso: p.concurso || '',
                area_concurso: p.area_concurso || 'Fiscal',
                cargo: p.cargo || '',
                especialidade: p.especialidade || '',
                banca: p.banca || '',
                estilo_banca: p.estilo_banca || '',
                data_prova: p.data_prova || '',
                tipo_data_prova: p.tipo_data_prova || 'Confirmada',
                nota_corte: p.nota_corte ?? 78.5,
                nota_minima_geral: p.nota_minima_geral ?? 60.0,
                nota_minima_basicos: p.nota_minima_basicos ?? 50.0,
                nota_minima_especificos: p.nota_minima_especificos ?? 60.0,
                nota_minima_disciplina: p.nota_minima_disciplina ?? 0.0,
                nao_zerar_disciplina: p.nao_zerar_disciplina !== undefined ? Boolean(p.nao_zerar_disciplina) : true,
                fator_penalidade_erro: (data.estimativa_nota?.fator_penalidade_efetivo !== undefined) ? data.estimativa_nota.fator_penalidade_efetivo : (p.fator_penalidade_erro ?? 0.0),
                meta_conclusao_edital: p.meta_conclusao_edital ?? 85.0,
                dias_disponiveis_semana: p.dias_disponiveis_semana ?? 6,
                horas_estudo_dia: p.horas_estudo_dia ?? 4.0,
                horas_por_topico: p.horas_por_topico ?? 1.5,
                dias_antecedencia_revisao: p.dias_antecedencia_revisao ?? 21,
                horas_simulado_semana: p.horas_simulado_semana ?? 4.0,
                disciplinas: discs.map(d => ({
                    id: d.id,
                    nome: d.nome,
                    grupo_conhecimento: d.grupo_conhecimento,
                    qtd_questoes_prova: d.qtd_questoes_prova,
                    peso_prova: d.peso_prova
                }))
            };
        };

        const calcularRepresentatividadePreview = (dConf) => {
            const lista = formMapaConfig.value.disciplinas || [];
            const totalMax = lista.reduce((acc, x) => {
                const q = Math.max(1, Number(x.qtd_questoes_prova) || 0);
                const p = Math.max(0.1, Number(x.peso_prova) || 1);
                return acc + (q * p);
            }, 0);
            if (totalMax <= 0) return '0.0';
            const pts = Math.max(1, Number(dConf.qtd_questoes_prova) || 0) * Math.max(0.1, Number(dConf.peso_prova) || 1);
            return ((pts / totalMax) * 100).toFixed(1);
        };

        const carregarMapaAprovacao = async (editalId = null) => {
            carregandoMapaAprovacao.value = true;
            try {
                const url = editalId ? `/api/mapa-aprovacao?edital_id=${editalId}` : '/api/mapa-aprovacao';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    mapaAprovacaoData.value = data;
                    sincronizarFormMapaConfig(data);
                    inicializarOverridesSimulador(data);
                    sincronizarFormDisponibilidadeAdaptativa(data);
                    const progDiscs = data.gestao_temporal?.progresso_disciplinas || [];
                    if (progDiscs.length > 0 && !disciplinaSelecionadaMapaId.value) {
                        disciplinaSelecionadaMapaId.value = progDiscs[0].id;
                    }
                    const rankPrio = data.inteligencia_prioridades?.ranking_disciplinas || [];
                    if (rankPrio.length > 0) {
                        const existe = rankPrio.some(r => r.disciplina_id === disciplinaPrioridadeSelecionadaId.value);
                        if (!existe) {
                            disciplinaPrioridadeSelecionadaId.value = rankPrio[0].disciplina_id;
                        }
                    }
                    if (abaAtiva.value === 'mapa_aprovacao' && subAbaMapa.value === 'preditivo') {
                        nextTick(() => {
                            setTimeout(renderGraficosMapaAprovacao, 100);
                        });
                    }
                } else {
                    mostrarAlerta('Erro ao carregar o Mapa da Aprovação.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao carregar Mapa da Aprovação:', e);
                mostrarAlerta('Falha de comunicação ao carregar Mapa da Aprovação.', 'erro');
            } finally {
                carregandoMapaAprovacao.value = false;
            }
        };

        const abrirMapaAprovacao = async () => {
            abaAtiva.value = 'mapa_aprovacao';
            await carregarMapaAprovacao();
        };

        const abrirGestaoTemporal = async () => {
            abaAtiva.value = 'gestao_temporal';
            await carregarMapaAprovacao();
        };

        const mudarSubAbaMapa = (novaSubAba) => {
            subAbaMapa.value = novaSubAba;
            if (novaSubAba === 'preditivo') {
                nextTick(() => {
                    setTimeout(renderGraficosMapaAprovacao, 100);
                });
            }
        };
        const MudarSubAbaMapa = mudarSubAbaMapa;

        const selecionarDisciplinaProjeto = (discId) => {
            disciplinaSelecionadaMapaId.value = discId;
        };

        const alternarConcluidoTopicoNoMapa = async (topico) => {
            if (!topico || !topico.id) return;
            const novoValor = !topico.concluido;
            topico.concluido = novoValor;
            topico.status = novoValor ? 'concluido' : (topico.questoes > 0 ? 'em_andamento' : 'nao_estudado');
            try {
                const res = await fetch(`/api/editais/topicos/${topico.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ concluido: novoValor })
                });
                if (res.ok) {
                    mostrarAlerta(
                        novoValor ? `Tópico concluído! Cronograma recalculado.` : `Tópico reaberto como pendente.`,
                        'sucesso'
                    );
                    await carregarMapaAprovacao();
                } else {
                    topico.concluido = !novoValor;
                    mostrarAlerta('Erro ao atualizar status do tópico.', 'erro');
                }
            } catch (e) {
                topico.concluido = !novoValor;
                mostrarAlerta('Erro de conexão ao atualizar tópico.', 'erro');
            }
        };

        const salvarConfiguracaoMapaAprovacao = async (destinoSubAba = null) => {
            if (salvandoMapaConfig.value) return;
            salvandoMapaConfig.value = true;
            try {
                const res = await fetch('/api/mapa-aprovacao/configurar', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(formMapaConfig.value)
                });
                if (res.ok) {
                    const data = await res.json();
                    mapaAprovacaoData.value = data;
                    sincronizarFormMapaConfig(data);
                    inicializarOverridesSimulador(data);
                    sincronizarFormDisponibilidadeAdaptativa(data);
                    await carregarDadosProvaServidor();
                    mostrarAlerta('Parâmetros da prova, pesos e metas temporais atualizados com sucesso!', 'sucesso');
                    if (abaAtiva.value === 'gestao_temporal') {
                        subAbaTemporal.value = destinoSubAba || 'projeto';
                    } else {
                        mudarSubAbaMapa(destinoSubAba || 'preditivo');
                    }
                } else {
                    const err = await res.json().catch(() => ({}));
                    mostrarAlerta(err.detail || 'Erro ao salvar configuração do Mapa da Aprovação.', 'erro');
                }
            } catch (e) {
                console.error(e);
                mostrarAlerta('Erro de conexão ao salvar configurações.', 'erro');
            } finally {
                salvandoMapaConfig.value = false;
            }
        };

        const aplicarBenchmarkCorteIA = async (novaMeta) => {
            if (!novaMeta) return;
            formMapaConfig.value.nota_corte = Number(novaMeta);
            await salvarConfiguracaoMapaAprovacao('preditivo');
        };

        const analisarMapaComIA = async () => {
            if (analisandoMapaIA.value) return;
            analisandoMapaIA.value = true;
            mostrarPainelIAMapa.value = true;
            try {
                const edId = mapaAprovacaoData.value?.parametros_prova?.edital_id || '';
                const url = edId ? `/api/mapa-aprovacao/analisar-ia?edital_id=${edId}` : '/api/mapa-aprovacao/analisar-ia';
                const res = await fetch(url, { method: 'POST' });
                if (res.ok) {
                    const data = await res.json();
                    if (mapaAprovacaoData.value) {
                        mapaAprovacaoData.value.analise_ia = data.analise_ia || data;
                    }
                    mostrarAlerta('Diagnóstico estratégico gerado com sucesso!', 'sucesso');
                } else {
                    mostrarAlerta('Erro ao gerar diagnóstico de IA.', 'erro');
                }
            } catch (e) {
                console.error(e);
                mostrarAlerta('Falha de rede ao consultar IA.', 'erro');
            } finally {
                analisandoMapaIA.value = false;
            }
        };

        const renderGraficosMapaAprovacao = () => {
            if (!mapaAprovacaoData.value || subAbaMapa.value !== 'preditivo') return;
            const isDark = tema.value === 'dark';

            // 1. Curva Preditiva de Densidade com Margem de Incerteza
            const canvasCurva = document.getElementById('chartMapaCurvaPreditiva');
            if (canvasCurva && mapaAprovacaoData.value.estimativa_nota?.curva_distribuicao) {
                if (chartMapaCurvaInstance) {
                    chartMapaCurvaInstance.destroy();
                    chartMapaCurvaInstance = null;
                }
                const est = mapaAprovacaoData.value.estimativa_nota;
                const paramProva = mapaAprovacaoData.value.parametros_prova;
                const pontos = est.curva_distribuicao || [];
                const ctxC = canvasCurva.getContext('2d');

                const gradBand = ctxC.createLinearGradient(0, 0, canvasCurva.width || 500, 0);
                gradBand.addColorStop(0, isDark ? 'rgba(244, 63, 94, 0.28)' : 'rgba(244, 63, 94, 0.2)');
                gradBand.addColorStop(0.5, isDark ? 'rgba(99, 102, 241, 0.38)' : 'rgba(99, 102, 241, 0.28)');
                gradBand.addColorStop(1, isDark ? 'rgba(16, 185, 129, 0.35)' : 'rgba(16, 185, 129, 0.25)');

                chartMapaCurvaInstance = new Chart(ctxC, {
                    type: 'line',
                    data: {
                        labels: pontos.map(p => `${p.perc}%`),
                        datasets: [
                            {
                                label: est.eh_nota_liquida ? 'Intervalo de Confiança Líquido (Margem ±)' : 'Intervalo de Confiança (Margem ±)',
                                data: pontos.map(p => p.dentro_incerteza ? p.densidade : null),
                                borderColor: isDark ? '#38BDF8' : '#2563EB',
                                backgroundColor: gradBand,
                                borderWidth: 3,
                                fill: true,
                                tension: 0.4,
                                pointRadius: pontos.map(p => Math.abs(p.perc - Math.round(est.nota_estimada_perc)) < 1 ? 6 : 0),
                                pointBackgroundColor: '#22D3EE',
                                pointBorderColor: '#ffffff',
                                pointBorderWidth: 2
                            },
                            {
                                label: est.eh_nota_liquida ? 'Onda Nota Líquida Estimada (IA)' : 'Onda Nota Estimada (IA)',
                                data: pontos.map(p => p.densidade),
                                borderColor: isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(100, 116, 139, 0.45)',
                                backgroundColor: isDark ? 'rgba(30, 41, 59, 0.3)' : 'rgba(226, 232, 240, 0.35)',
                                borderWidth: 1.5,
                                borderDash: [4, 4],
                                fill: true,
                                tension: 0.4,
                                pointRadius: 0
                            },
                            ...(est.eh_nota_liquida ? [
                                {
                                    label: 'Margem Provável Bruta (≥ -6%)',
                                    data: pontos.map(p => p.dentro_incerteza_bruta ? p.densidade_bruta : null),
                                    borderColor: isDark ? '#FBBF24' : '#D97706',
                                    backgroundColor: isDark ? 'rgba(251, 191, 36, 0.22)' : 'rgba(245, 158, 11, 0.22)',
                                    borderWidth: 2.5,
                                    fill: true,
                                    tension: 0.4,
                                    pointRadius: pontos.map(p => Math.abs(p.perc - Math.round(est.nota_bruta_estimada_perc)) < 1 ? 5 : 0),
                                    pointBackgroundColor: isDark ? '#FBBF24' : '#D97706',
                                    pointBorderColor: '#ffffff',
                                    pointBorderWidth: 2
                                },
                                {
                                    label: 'Onda Nota Bruta Estimada (IA)',
                                    data: pontos.map(p => p.densidade_bruta),
                                    borderColor: isDark ? 'rgba(251, 191, 36, 0.45)' : 'rgba(217, 119, 6, 0.45)',
                                    backgroundColor: isDark ? 'rgba(251, 191, 36, 0.06)' : 'rgba(245, 158, 11, 0.06)',
                                    borderWidth: 1.5,
                                    borderDash: [4, 4],
                                    fill: true,
                                    tension: 0.4,
                                    pointRadius: 0
                                }
                            ] : [])
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    title: (items) => `Nota Simulada: ${items[0]?.label || ''}`,
                                    label: (ctx) => {
                                        if (ctx.datasetIndex === 0 && ctx.parsed.y !== null) {
                                            return `Dentro da margem provável (≥ ${est.intervalo_confianca.min_perc}%)`;
                                        }
                                        if (ctx.datasetIndex === 2 && ctx.parsed.y !== null) {
                                            return `Dentro da margem provável bruta (≥ ${est.intervalo_confianca.bruta_min_perc}%)`;
                                        }
                                        return `${ctx.dataset.label}: ${ctx.parsed.y}%`;
                                    }
                                }
                            }
                        },
                        scales: {
                            x: {
                                ticks: {
                                    color: isDark ? '#94A3B8' : '#64748B',
                                    font: { size: 10, weight: 'bold' },
                                    maxTicksLimit: 9
                                },
                                grid: { display: false }
                            },
                            y: {
                                display: false,
                                beginAtZero: true,
                                suggestedMax: 135
                            }
                        }
                    },
                    plugins: [{
                        id: 'marcadoresNotaEMeta',
                        afterDraw(chart) {
                            const { ctx, chartArea, scales } = chart;
                            if (!chartArea || !scales.x) return;
                            const totalLabels = pontos.length;
                            if (totalLabels < 2) return;
                            const minNota = pontos[0].perc;
                            const maxNota = pontos[totalLabels - 1].perc;

                            const getXForPerc = (val) => {
                                const ratio = (val - minNota) / Math.max(1, maxNota - minNota);
                                return chartArea.left + ratio * (chartArea.right - chartArea.left);
                            };

                            const marcadores = (est.eh_nota_liquida ? [
                                {
                                    val: est.nota_estimada_perc,
                                    label: `Estimada Líq (IA): ${est.nota_estimada_perc}%`,
                                    color: isDark ? '#22D3EE' : '#0284C7',
                                    dash: [4, 3],
                                    yOffset: 10
                                },
                                {
                                    val: est.nota_liquida_observada_perc,
                                    label: `Sua Líq: ${est.nota_liquida_observada_perc}%`,
                                    color: isDark ? '#A78BFA' : '#7C3AED',
                                    dash: [2, 3],
                                    yOffset: 23
                                },
                                {
                                    val: paramProva?.nota_corte ?? 64.0,
                                    label: `Meta Líq: ${paramProva?.nota_corte ?? 64.0}%`,
                                    color: isDark ? '#34D399' : '#059669',
                                    dash: [3, 3],
                                    yOffset: 36
                                },
                                {
                                    val: est.nota_bruta_estimada_perc,
                                    label: `Estimada Bruta (IA): ${est.nota_bruta_estimada_perc}%`,
                                    color: isDark ? '#FBBF24' : '#D97706',
                                    dash: [5, 3],
                                    yOffset: 49
                                },
                                {
                                    val: est.taxa_bruta_simples_perc,
                                    label: `Sua Bruta: ${est.taxa_bruta_simples_perc}%`,
                                    color: isDark ? '#F472B6' : '#DB2777',
                                    dash: [2, 2],
                                    yOffset: 62
                                }
                            ] : [
                                {
                                    val: est.nota_estimada_perc,
                                    label: `Estimada (IA): ${est.nota_estimada_perc}%`,
                                    color: isDark ? '#22D3EE' : '#0284C7',
                                    dash: [4, 3],
                                    yOffset: 12
                                },
                                {
                                    val: est.taxa_bruta_simples_perc,
                                    label: `Sua Nota: ${est.taxa_bruta_simples_perc}%`,
                                    color: isDark ? '#A78BFA' : '#7C3AED',
                                    dash: [2, 3],
                                    yOffset: 26
                                },
                                {
                                    val: paramProva?.nota_corte ?? 78.5,
                                    label: `Meta (Corte): ${paramProva?.nota_corte ?? 78.5}%`,
                                    color: isDark ? '#34D399' : '#059669',
                                    dash: [3, 3],
                                    yOffset: 40
                                }
                            ]).filter(m => m.val !== null && m.val !== undefined && !Number.isNaN(Number(m.val)));

                            marcadores.forEach((m) => {
                                const xPos = getXForPerc(Number(m.val));
                                if (xPos < chartArea.left || xPos > chartArea.right) return;
                                ctx.save();
                                ctx.beginPath();
                                ctx.setLineDash(m.dash);
                                ctx.moveTo(xPos, chartArea.top + m.yOffset + 2);
                                ctx.lineTo(xPos, chartArea.bottom);
                                ctx.strokeStyle = m.color;
                                ctx.lineWidth = 1.8;
                                ctx.stroke();

                                ctx.setLineDash([]);
                                ctx.fillStyle = m.color;
                                ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
                                const textW = ctx.measureText(m.label).width;
                                const pad = 4;
                                const clampedX = Math.max(
                                    chartArea.left + textW / 2 + pad,
                                    Math.min(chartArea.right - textW / 2 - pad, xPos)
                                );
                                ctx.textAlign = 'center';
                                ctx.fillText(m.label, clampedX, chartArea.top + m.yOffset);
                                ctx.restore();
                            });
                        }
                    }]
                });
            }

            // 2. Gráfico de Evolução da Estimativa ao Longo do Tempo (com banda de incerteza)
            const canvasEvol = document.getElementById('chartMapaEvolucaoEstimativa');
            if (canvasEvol && mapaAprovacaoData.value.evolucao_estimativa) {
                if (chartMapaEvolucaoInstance) {
                    chartMapaEvolucaoInstance.destroy();
                    chartMapaEvolucaoInstance = null;
                }
                const ev = mapaAprovacaoData.value.evolucao_estimativa || [];
                const metaPerc = mapaAprovacaoData.value.parametros_prova?.nota_corte || 78.5;
                const ctxE = canvasEvol.getContext('2d');

                chartMapaEvolucaoInstance = new Chart(ctxE, {
                    type: 'line',
                    data: {
                        labels: ev.map(item => item.periodo),
                        datasets: [
                            {
                                label: 'Teto do Intervalo (+Incerteza)',
                                data: ev.map(item => item.ic_max_perc),
                                borderColor: 'transparent',
                                backgroundColor: isDark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(99, 102, 241, 0.12)',
                                pointRadius: 0,
                                fill: '+1',
                                tension: 0.35
                            },
                            {
                                label: 'Piso do Intervalo (-Incerteza)',
                                data: ev.map(item => item.ic_min_perc),
                                borderColor: 'transparent',
                                backgroundColor: 'transparent',
                                pointRadius: 0,
                                fill: false,
                                tension: 0.35
                            },
                            {
                                label: 'Nota Estimada Ponderada (%)',
                                data: ev.map(item => item.nota_estimada_perc),
                                borderColor: isDark ? '#818CF8' : '#4F46E5',
                                backgroundColor: isDark ? '#818CF8' : '#4F46E5',
                                borderWidth: 2.5,
                                tension: 0.35,
                                pointRadius: 4,
                                pointHoverRadius: 6,
                                fill: false
                            },
                            {
                                label: 'Meta Desejada (%)',
                                data: ev.map(() => metaPerc),
                                borderColor: isDark ? '#34D399' : '#10B981',
                                borderDash: [6, 4],
                                borderWidth: 2,
                                pointRadius: 0,
                                fill: false
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: (context) => {
                                        const idx = context.dataIndex;
                                        const item = ev[idx];
                                        if (context.datasetIndex === 2 && item) {
                                            return `Nota Estimada: ${item.nota_estimada_perc}% (±${item.incerteza_perc}% | IC: ${item.ic_min_perc}%-${item.ic_max_perc}%)`;
                                        }
                                        if (context.datasetIndex === 3) {
                                            return `Meta Desejada: ${metaPerc}%`;
                                        }
                                        return null;
                                    }
                                }
                            }
                        },
                        scales: {
                            x: {
                                ticks: { color: isDark ? '#94A3B8' : '#64748B', font: { size: 11 } },
                                grid: { display: false }
                            },
                            y: {
                                min: 0,
                                max: 100,
                                ticks: {
                                    color: isDark ? '#94A3B8' : '#64748B',
                                    font: { size: 11 },
                                    callback: (v) => `${v}%`
                                },
                                grid: { color: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }
                            }
                        }
                    }
                });
            }
        };

        // ==========================================
        // 14.9 ROTEIRO DE ESTUDO (AGENDA DO DIA, CALENDÁRIO E PROJEÇÃO ATÉ A PROVA)
        // ==========================================
        const roteiroEstudoData = ref(null);
        const carregandoRoteiroEstudo = ref(false);
        const salvandoParametrosRoteiro = ref(false);
        const simuladorRoteiroExpandido = ref(false);
        const subAbaRoteiro = ref('semana'); // 'semana' | 'calendario' | 'ate_prova' | 'disciplinas'
        const mesCalendarioRoteiroIdx = ref(0);
        const diaCalendarioSelecionado = ref(null);
        const disciplinaRoteiroExpandidaId = ref(null);

        // Gamificação & Medalhas
        const modalGaleriaMedalhasAberto = ref(false);
        const modalCelebracaoMedalhaAberto = ref(false);
        const filaMedalhasParaCelebrar = ref([]);
        const medalhaEmCelebracao = ref(null);
        const filtroCategoriaMedalhas = ref('TODAS');
        const resgatandoDesafioDiario = ref(false);

        const gamificacaoData = computed(() => roteiroEstudoData.value?.gamificacao || null);

        const medalhasFiltradasGaleria = computed(() => {
            const lista = gamificacaoData.value?.medalhas || [];
            const f = filtroCategoriaMedalhas.value;
            if (!f || f === 'TODAS') return lista;
            if (f === 'CONQUISTADAS') return lista.filter(m => m.conquistada);
            return lista.filter(m => m.categoria === f);
        });

        const dispararFogosEConfetesMedalha = () => {
            if (typeof confetti === 'undefined') return;
            const cores = ['#fbbf24', '#34d399', '#60a5fa', '#f43f5e', '#a855f7', '#22d3ee'];
            confetti({
                particleCount: 110,
                spread: 85,
                origin: { y: 0.55 },
                colors: cores,
                zIndex: 99999
            });
            setTimeout(() => {
                confetti({
                    particleCount: 70,
                    angle: 60,
                    spread: 60,
                    origin: { x: 0.15, y: 0.65 },
                    colors: cores,
                    zIndex: 99999
                });
                confetti({
                    particleCount: 70,
                    angle: 120,
                    spread: 60,
                    origin: { x: 0.85, y: 0.65 },
                    colors: cores,
                    zIndex: 99999
                });
            }, 320);
            setTimeout(() => {
                confetti({
                    particleCount: 90,
                    startVelocity: 35,
                    spread: 360,
                    ticks: 70,
                    origin: { x: 0.5, y: 0.35 },
                    colors: cores,
                    zIndex: 99999
                });
            }, 700);
        };

        const abrirCelebracaoDeMedalha = (medalha) => {
            if (!medalha) return;
            medalhaEmCelebracao.value = medalha;
            modalCelebracaoMedalhaAberto.value = true;
            setTimeout(() => {
                dispararFogosEConfetesMedalha();
            }, 120);
        };

        const verificarNovasMedalhasConquistadas = (gam) => {
            if (!gam) return;
            const novas = Array.isArray(gam.medalhas_recem_conquistadas) ? [...gam.medalhas_recem_conquistadas] : [];
            if (gam.nivel_recem_alcancado && gam.nivel_recem_alcancado.id) {
                novas.push(gam.nivel_recem_alcancado);
            }
            if (novas.length === 0) return;

            if (!modalCelebracaoMedalhaAberto.value) {
                filaMedalhasParaCelebrar.value = [...novas];
                abrirCelebracaoDeMedalha(filaMedalhasParaCelebrar.value[0]);
            } else {
                const idsNaFila = new Set(filaMedalhasParaCelebrar.value.map(x => x.id));
                for (const item of novas) {
                    if (item && item.id && !idsNaFila.has(item.id)) {
                        filaMedalhasParaCelebrar.value.push(item);
                        idsNaFila.add(item.id);
                    }
                }
            }
        };

        const fecharOuProximaMedalhaCelebracao = async () => {
            const atual = medalhaEmCelebracao.value;
            if (atual && atual.id) {
                try {
                    await fetch('/api/roteiro-estudo/gamificacao/marcar-vistas', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            medalha_ids: [atual.id],
                            edital_id: cicloAtivo.value?.edital_id || null
                        })
                    });
                    if (atual.tipo_celebracao === 'NIVEL' && gamificacaoData.value) {
                        gamificacaoData.value.nivel_recem_alcancado = null;
                    }
                    if (gamificacaoData.value && Array.isArray(gamificacaoData.value.medalhas)) {
                        const mObj = gamificacaoData.value.medalhas.find(x => x.id === atual.id);
                        if (mObj) mObj.eh_nova = false;
                    }
                    if (gamificacaoData.value?.resumo_conquistas) {
                        gamificacaoData.value.resumo_conquistas.novas_nao_vistas = Math.max(
                            0,
                            (gamificacaoData.value.resumo_conquistas.novas_nao_vistas || 1) - 1
                        );
                    }
                } catch (e) {
                    console.warn('Aviso ao marcar medalha como vista:', e);
                }
            }

            filaMedalhasParaCelebrar.value = filaMedalhasParaCelebrar.value.filter(m => m.id !== (atual?.id));
            if (filaMedalhasParaCelebrar.value.length > 0) {
                abrirCelebracaoDeMedalha(filaMedalhasParaCelebrar.value[0]);
            } else {
                modalCelebracaoMedalhaAberto.value = false;
                medalhaEmCelebracao.value = null;
            }
        };

        const celebrarMedalhaManual = (medalha) => {
            if (!medalha || !medalha.conquistada) return;
            filaMedalhasParaCelebrar.value = [medalha];
            abrirCelebracaoDeMedalha(medalha);
        };

        const abrirGaleriaMedalhas = async () => {
            modalGaleriaMedalhasAberto.value = true;
            if (!roteiroEstudoData.value) {
                await carregarRoteiroEstudo(true);
            }
        };

        const resgatarDesafioDiarioXP = async () => {
            if (resgatandoDesafioDiario.value) return;
            resgatandoDesafioDiario.value = true;
            try {
                const edId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
                const urlDesafio = edId
                    ? `/api/roteiro-estudo/gamificacao/resgatar-desafio?edital_id=${edId}`
                    : '/api/roteiro-estudo/gamificacao/resgatar-desafio';
                const res = await fetch(urlDesafio, { method: 'POST' });
                if (res.ok) {
                    const novoGam = await res.json();
                    if (roteiroEstudoData.value) {
                        roteiroEstudoData.value.gamificacao = novoGam;
                    }
                    dispararFogosEConfetesMedalha();
                    mostrarAlerta('🎉 +150 XP do Desafio Diário resgatados com sucesso!', 'sucesso');
                    verificarNovasMedalhasConquistadas(novoGam);
                }
            } catch (e) {
                console.error(e);
            } finally {
                resgatandoDesafioDiario.value = false;
            }
        };

        const formParametrosRoteiro = ref({
            horas_por_dia: 2.0,
            dias_por_semana: 6,
            questoes_por_hora: 18.0,
            data_prova: ''
        });

        const mesCalendarioRoteiroAtual = computed(() => {
            const lista = roteiroEstudoData.value?.calendario_mensal || [];
            if (lista.length === 0) return null;
            const idx = Math.max(0, Math.min(lista.length - 1, mesCalendarioRoteiroIdx.value));
            return lista[idx];
        });

        const sincronizarFormParametrosRoteiro = (data) => {
            const p = data?.parametros_roteiro;
            if (!p) return;
            formParametrosRoteiro.value = {
                horas_por_dia: p.horas_por_dia ?? 2.0,
                dias_por_semana: p.dias_por_semana ?? 6,
                questoes_por_hora: p.questoes_por_hora ?? 18.0,
                data_prova: p.data_prova_iso || ''
            };
        };

        async function carregarRoteiroEstudo(silencioso = false) {
            if (!silencioso) carregandoRoteiroEstudo.value = true;
            try {
                const edId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
                const url = edId ? `/api/roteiro-estudo?edital_id=${edId}` : '/api/roteiro-estudo';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    roteiroEstudoData.value = data;
                    sincronizarFormParametrosRoteiro(data);
                    if (data.roteiro_semana && data.roteiro_semana.length > 0 && !diaCalendarioSelecionado.value) {
                        diaCalendarioSelecionado.value = data.roteiro_semana[0];
                    } else if (diaCalendarioSelecionado.value && data.calendario_mensal) {
                        for (const m of data.calendario_mensal) {
                            const achou = (m.celulas || []).find(c => !c.vazio && c.data_iso === diaCalendarioSelecionado.value.data_iso);
                            if (achou) {
                                diaCalendarioSelecionado.value = achou;
                                break;
                            }
                        }
                    }
                    if (data.roteiro_por_disciplina && data.roteiro_por_disciplina.length > 0 && !disciplinaRoteiroExpandidaId.value) {
                        disciplinaRoteiroExpandidaId.value = data.roteiro_por_disciplina[0].disciplina_id;
                    }
                    if (data.gamificacao) {
                        verificarNovasMedalhasConquistadas(data.gamificacao);
                    }
                }
            } catch (e) {
                console.error('Erro ao carregar Roteiro de Estudo:', e);
            } finally {
                if (!silencioso) carregandoRoteiroEstudo.value = false;
            }
        }

        const abrirRoteiroEstudo = async () => {
            abaAtiva.value = 'roteiro_estudo';
            await carregarRoteiroEstudo();
        };

        const recalcularRoteiroEstudo = async () => {
            if (salvandoParametrosRoteiro.value) return;
            salvandoParametrosRoteiro.value = true;
            try {
                const edId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
                const res = await fetch('/api/roteiro-estudo/parametros', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        edital_id: edId,
                        horas_por_dia: Number(formParametrosRoteiro.value.horas_por_dia) || 2.0,
                        dias_por_semana: Number(formParametrosRoteiro.value.dias_por_semana) || 6,
                        questoes_por_hora: Number(formParametrosRoteiro.value.questoes_por_hora) || 18.0,
                        data_prova: formParametrosRoteiro.value.data_prova || null
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    roteiroEstudoData.value = data;
                    sincronizarFormParametrosRoteiro(data);
                    if (data.roteiro_semana && data.roteiro_semana.length > 0) {
                        diaCalendarioSelecionado.value = data.roteiro_semana[0];
                    }
                    mostrarAlerta(
                        `Roteiro recalculado para ${data.parametros_roteiro.horas_por_dia}h/dia (${data.parametros_roteiro.missoes_por_dia} missões/dia)!`,
                        'sucesso'
                    );
                } else {
                    mostrarAlerta('Falha ao recalcular o Roteiro de Estudo.', 'erro');
                }
            } catch (e) {
                console.error('Erro ao recalcular roteiro:', e);
                mostrarAlerta('Erro de conexão ao recalcular roteiro.', 'erro');
            } finally {
                salvandoParametrosRoteiro.value = false;
            }
        };

        const aplicarHorasRapidasRoteiro = async (horas) => {
            formParametrosRoteiro.value.horas_por_dia = Number(horas);
            await recalcularRoteiroEstudo();
        };

        const selecionarDiaCalendarioRoteiro = (celula) => {
            if (!celula || celula.vazio) return;
            diaCalendarioSelecionado.value = celula;
        };

        const iniciarMissaoRoteiroNoCiclo = (missao) => {
            if (!missao) return;
            const missoesHoje = roteiroEstudoData.value?.agenda_hoje?.missoes_hoje || [];
            const idxM = missoesHoje.findIndex(m => m.id === missao.id);
            if (idxM > 0 && missoesHoje.slice(0, idxM).some(m => !m.concluida)) {
                mostrarAlerta('Finalize a missão anterior antes de avançar para a próxima matéria do ciclo.', 'erro');
                return;
            }
            const dId = missao.disciplina_id || (todasDisciplinas.value[0]?.id || '');
            const tId = missao.topico_id || '';
            const bId = missao.bloco_ciclo_id || (blocoAtual.value ? blocoAtual.value.id : null);
            const qEst = Number(missao.questoes_estimadas) || 18;
            const acEst = Math.round(qEst * 0.8);
            const erEst = Math.max(0, qEst - acEst);

            const ehAnkiMissao = Boolean(missao.is_revisao_anki);
            if (ehAnkiMissao && ankiConfig.value?.auto_abrir) {
                abrirBaralhoNoAnki(missao, true);
            }
            formSessao.value = {
                id: null,
                is_revisao_anki: ehAnkiMissao,
                disciplina_id: dId,
                bloco_ciclo_id: bId,
                topico_id: tId,
                tempo_estudado_minutos: missao.duracao_minutos || 60,
                qtd_questoes_total: ehAnkiMissao ? 0 : qEst,
                qtd_acertos: ehAnkiMissao ? 0 : acEst,
                qtd_erros: ehAnkiMissao ? 0 : erEst,
                avancar_ciclo: true,
                observacoes: '',
                retomar_topico_no_ciclo: true,
                data: getDataHojeLocal()
            };
            observacaoSessaoExpandida.value = false;
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        };

        // ==========================================
        // 14.10 CENTRAL DE REVISÕES & MEMORIZAÇÃO ESPAÇADA (ANKI / EBBINGHAUS / SM-2 + ANKICONNECT)
        // ==========================================
        const revisoesData = ref(null);
        const carregandoRevisoes = ref(false);
        const subAbaRevisoes = ref('sequencia_anki'); // 'sequencia_anki' | 'pior_rendimento' | 'historico' | 'tecnicas' | 'integracao_anki'
        const filtroStatusRevisao = ref('TODAS'); // 'TODAS' | 'ATRASADA_CRITICA' | 'PARA_HOJE' | 'PROGRAMADA' | 'CONSOLIDADA'
        const mostrarAjudaEbbinghaus = ref(false);

        // Estado da Integração AnkiConnect (http://127.0.0.1:8765)
        const ankiConectado = ref(false);
        const ankiCarregando = ref(false);
        const ankiBaralhos = ref([]);
        const ankiFiltroBuscaBaralho = ref('');
        const modalEstudoAnkiAberto = ref(false);
        const estudoAnkiContexto = ref(null);
        const modalVinculoAnkiAberto = ref(false);
        const itemEmVinculacaoAnki = ref(null);
        const buscaBaralhoModalAnki = ref('');
        const ramoFiltroModalAnki = ref('TODOS');
        const ankiStatsPorBaralho = ref({});
        const ankiStatsResumo = ref({
            total_baralhos_vinculados: 0,
            total_cards: 0,
            pendentes: 0,
            em_dia: 0,
            revisados_hoje_global: 0,
            revisados_hoje_vinculados: 0,
            perc_em_dia: 0,
            carregando: false
        });
        const ankiConfig = ref({
            auto_abrir: true,
            url: 'http://127.0.0.1:8765',
            mapa_disciplinas: {},
            mapa_topicos: {}
        });

        try {
            const salvoLocal = localStorage.getItem('orbis_anki_config');
            if (salvoLocal) {
                const parsed = JSON.parse(salvoLocal);
                if (parsed && typeof parsed === 'object') {
                    ankiConfig.value = {
                        auto_abrir: parsed.auto_abrir !== false,
                        url: parsed.url || 'http://127.0.0.1:8765',
                        mapa_disciplinas: parsed.mapa_disciplinas || {},
                        mapa_topicos: parsed.mapa_topicos || {}
                    };
                }
            }
        } catch (e) { /* ignore */ }

        const _normAnkiTexto = (str) => {
            return String(str || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
        };

        const baralhosAnkiFiltradosSelect = computed(() => {
            const q = _normAnkiTexto(ankiFiltroBuscaBaralho.value);
            if (!q) return ankiBaralhos.value;
            return ankiBaralhos.value.filter(b => _normAnkiTexto(b).includes(q));
        });

        const ramosRaizAnki = computed(() => {
            const setRamos = new Set();
            for (const b of ankiBaralhos.value || []) {
                const raiz = String(b || '').split('::')[0].trim();
                if (raiz) setRamos.add(raiz);
            }
            return Array.from(setRamos).sort((a, b) => a.localeCompare(b));
        });

        const sugerirBaralhosAnkiPorSimilaridade = (item, limite = 6) => {
            if (!item || !ankiBaralhos.value.length) return [];
            const discRaw = String(item.disciplina_nome || '').replace(/^REVISÃO ANKI\s*•\s*/i, '').trim();
            const topRaw = String(item.topico_titulo || item.titulo || '').trim();
            const discNorm = _normAnkiTexto(discRaw);
            const topNorm = _normAnkiTexto(topRaw);

            const stopwords = new Set([
                'de', 'da', 'do', 'das', 'dos', 'em', 'para', 'com', 'por',
                'uma', 'sobre', 'entre', 'lei', 'conceitos', 'nocoes', 'aplicadas',
                'setor', 'publico', 'geral', 'basicos', 'especificos'
            ]);
            const tokensTop = topNorm.split(' ').filter(w => w.length >= 3 && !stopwords.has(w));
            const tokensDisc = discNorm.split(' ').filter(w => w.length >= 3 && !stopwords.has(w));

            const melhorAuto = resolverBaralhoAnki({ ...item, topico_id: null }).deck;
            const resultados = [];

            for (const d of ankiBaralhos.value) {
                const partes = d.split('::');
                const folha = partes[partes.length - 1];
                const folhaNorm = _normAnkiTexto(folha);
                const fullNorm = _normAnkiTexto(d);

                let pts = 0;
                if (d === melhorAuto) pts += 40;
                for (const tk of tokensTop) {
                    if (folhaNorm.includes(tk)) pts += 18;
                    else if (fullNorm.includes(tk)) pts += 8;
                }
                for (const td of tokensDisc) {
                    if (fullNorm.includes(td)) pts += 6;
                }
                if (pts > 0) {
                    const scorePerc = Math.min(99, Math.max(42, Math.round(40 + Math.min(59, pts * 0.9))));
                    resultados.push({
                        deck: d,
                        folha,
                        caminho: partes.join(' › '),
                        score_perc: d === melhorAuto ? Math.max(88, scorePerc) : scorePerc,
                        pts
                    });
                }
            }

            resultados.sort((a, b) => b.pts - a.pts || a.deck.length - b.deck.length);
            return resultados.slice(0, limite);
        };

        const sugestoesBaralhoModalAnki = computed(() => {
            return sugerirBaralhosAnkiPorSimilaridade(itemEmVinculacaoAnki.value, 6);
        });

        const baralhosBuscaModalAnki = computed(() => {
            const ramo = ramoFiltroModalAnki.value;
            const q = _normAnkiTexto(buscaBaralhoModalAnki.value);
            const tokensQ = q ? q.split(' ').filter(Boolean) : [];

            let lista = ankiBaralhos.value || [];
            if (ramo && ramo !== 'TODOS') {
                lista = lista.filter(d => d === ramo || d.startsWith(ramo + '::'));
            }
            if (tokensQ.length > 0) {
                lista = lista.filter(d => {
                    const dn = _normAnkiTexto(d);
                    return tokensQ.every(tk => dn.includes(tk));
                });
            }
            return lista.slice(0, 60).map(d => {
                const partes = d.split('::');
                return {
                    deck: d,
                    folha: partes[partes.length - 1],
                    caminho: partes.join(' › ')
                };
            });
        });

        const abrirModalVinculoAnki = async (item) => {
            if (!item) return;
            itemEmVinculacaoAnki.value = item;
            buscaBaralhoModalAnki.value = '';
            ramoFiltroModalAnki.value = 'TODOS';
            modalVinculoAnkiAberto.value = true;
            if (!ankiConectado.value || ankiBaralhos.value.length === 0) {
                await conectarAnkiDesktop(true);
            }
        };

        const fixarVinculoManualBaralhoAnki = async (deckName) => {
            if (!itemEmVinculacaoAnki.value || !deckName) return;
            const tId = itemEmVinculacaoAnki.value.topico_id || itemEmVinculacaoAnki.value.id;
            await salvarVinculoBaralhoAnki('topico', tId, deckName);
        };

        const desvincularBaralhoManualAnki = async () => {
            if (!itemEmVinculacaoAnki.value) return;
            const tId = itemEmVinculacaoAnki.value.topico_id || itemEmVinculacaoAnki.value.id;
            await salvarVinculoBaralhoAnki('topico', tId, '');
        };

        const conectarAnkiDesktop = async (silencioso = false) => {
            ankiCarregando.value = true;
            const urlAnki = ankiConfig.value?.url || 'http://127.0.0.1:8765';
            const ctrl = new AbortController();
            const tid = setTimeout(() => ctrl.abort(), 3500);
            try {
                const res = await fetch(urlAnki, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'deckNames', version: 6 }),
                    signal: ctrl.signal
                });
                const data = await res.json();
                if (data && Array.isArray(data.result)) {
                    ankiBaralhos.value = data.result.slice().sort((a, b) => a.localeCompare(b));
                    ankiConectado.value = true;
                    carregarEstatisticasBaralhosAnki();
                    if (!silencioso) {
                        mostrarAlerta(`🟢 Anki Desktop conectado (${ankiBaralhos.value.length} baralhos sincronizados)!`, 'sucesso');
                    }
                    return true;
                }
                throw new Error(data?.error || 'Resposta inesperada do AnkiConnect');
            } catch (e) {
                ankiConectado.value = false;
                if (!silencioso) {
                    mostrarAlerta('🔴 Não foi possível conectar ao Anki Desktop (127.0.0.1:8765). Verifique se o Anki está aberto no PC.', 'aviso');
                }
                return false;
            } finally {
                clearTimeout(tid);
                ankiCarregando.value = false;
            }
        };

        const persistirAnkiConfig = async () => {
            try {
                localStorage.setItem('orbis_anki_config', JSON.stringify(ankiConfig.value));
                await fetch('/api/revisoes/anki-config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(ankiConfig.value)
                });
            } catch (e) {
                console.warn('Aviso ao salvar anki_config:', e);
            }
        };

        const salvarVinculoBaralhoAnki = async (tipo, idChave, deckName) => {
            if (!idChave) return;
            const chave = String(idChave);
            if (tipo === 'topico') {
                if (!deckName) {
                    delete ankiConfig.value.mapa_topicos[chave];
                } else {
                    ankiConfig.value.mapa_topicos[chave] = deckName;
                }
            } else if (tipo === 'disciplina') {
                if (!deckName) {
                    delete ankiConfig.value.mapa_disciplinas[chave];
                } else {
                    ankiConfig.value.mapa_disciplinas[chave] = deckName;
                }
            }
            await persistirAnkiConfig();
            carregarEstatisticasBaralhosAnki();
            mostrarAlerta(deckName ? `🔗 Baralho vinculado: ${deckName}` : 'Vínculo restaurado para correlação automática.', 'sucesso');
        };

        const alternarAutoAbrirAnki = async () => {
            ankiConfig.value.auto_abrir = !ankiConfig.value.auto_abrir;
            await persistirAnkiConfig();
        };

        // Motor de Correlação (De-Para Automático + Manual) entre Disciplina/Tópico do Orbis e os Baralhos do Anki
        const resolverBaralhoAnki = (item) => {
            if (!item) return { deck: '', origem: 'nenhum' };
            const tId = item.topico_id || item.id || '';
            const dId = item.disciplina_id || '';
            const discRaw = String(item.disciplina_nome || '').replace(/^REVISÃO ANKI\s*•\s*/i, '').trim();
            const topRaw = String(item.topico_titulo || item.titulo || '').trim();

            // 1. Vínculo manual explícito por tópico
            if (tId && ankiConfig.value?.mapa_topicos?.[String(tId)]) {
                return { deck: ankiConfig.value.mapa_topicos[String(tId)], origem: 'manual_topico' };
            }

            const decks = ankiBaralhos.value || [];
            if (!decks.length) {
                if (dId && ankiConfig.value?.mapa_disciplinas?.[String(dId)]) {
                    return { deck: ankiConfig.value.mapa_disciplinas[String(dId)], origem: 'manual_disciplina' };
                }
                return { deck: '', origem: 'offline' };
            }

            const discNorm = _normAnkiTexto(discRaw);
            const topNorm = _normAnkiTexto(topRaw);

            // Regras diretas de alta precisão para padrões clássicos dos baralhos do aluno
            const findDeck = (pred) => decks.find(d => pred(_normAnkiTexto(d), d));

            // Reforma Tributária (EC 132 / LC 214)
            if (discNorm.includes('reforma tributaria') || topNorm.includes('132 2023') || topNorm.includes('214 2025')) {
                if (topNorm.includes('214')) {
                    const d214 = findDeck((dn) => dn.includes('reforma tributaria') && dn.includes('214'));
                    if (d214) return { deck: d214, origem: 'auto_topico' };
                }
                if (topNorm.includes('132')) {
                    const d132 = findDeck((dn) => dn.includes('reforma tributaria') && dn.includes('132'));
                    if (d132) return { deck: d132, origem: 'auto_topico' };
                }
            }

            // Mapa de ramos-raiz no Anki por disciplina do edital
            const ramosPorDisciplina = [
                { match: 'reforma tributaria', ramos: ['dir tributario 2 reforma tributaria', 'reforma tributaria'] },
                { match: 'auditoria', ramos: ['sefaz conhecimento especifico auditoria', 'auditoria governamental', 'auditoria'] },
                { match: 'financas publicas', ramos: ['sefaz conhecimento especifico financas publicas', 'sefaz conhecimento especifico dir financeiro', 'financas publicas'] },
                { match: 'contabilidade publica', ramos: ['sefaz conhecimento gerais contabilidade', 'sefaz conhecimento especifico contabilidade avancada', 'contabilidade'] },
                { match: 'contabilidade geral', ramos: ['sefaz conhecimento gerais contabilidade', 'sefaz conhecimento especifico contabilidade avancada', 'contabilidade'] },
                { match: 'direito tributario', ramos: ['sefaz conhecimento especifico dir tributario'] },
                { match: 'legislacao tributaria', ramos: ['sefaz conhecimento especifico legislacao tributaria'] },
                { match: 'economia', ramos: ['sefaz conhecimento especifico economia', 'sefaz conhecimento gerais economia', 'economia'] },
                { match: 'estatistica', ramos: ['conhecimentos gerais estatistica', 'estatistica'] },
                { match: 'direito administrativo', ramos: ['conhecimentos gerais direito administrativo'] },
                { match: 'direito constitucional', ramos: ['conhecimentos gerais direito constitucional'] },
                { match: 'ciencia de dados', ramos: ['ciencias de dados', 'banco de dados'] },
                { match: 'inteligencia artificial', ramos: ['inteligencia artificial e aprendizado de maquina', 'inteligencia artificial'] },
                { match: 'desenvolvimento de sistemas', ramos: ['desenvolvimento', 'engenharia de software', 'webservices', 'testes de software', 'mensageria'] },
                { match: 'infraestrutura de tic', ramos: ['computacao em nuvem', 'seguranca da informacao', 'redes de computadores', 'containers', 'virtualizacao', 'infraestrutura como codigo', 'ferramentas monitoramento', 'governanca de ti', 'resiliencia de aplicacoes', 'arquitetura computacional'] },
                { match: 'matematica financeira', ramos: ['matematica financeira', 'estatistica', 'sefaz conhecimento gerais'] }
            ];

            let ramosAlvo = [];
            for (const r of ramosPorDisciplina) {
                if (discNorm.includes(r.match)) {
                    ramosAlvo = r.ramos;
                    break;
                }
            }

            // Atalhos semânticos por palavras-chave do tópico dentro de TI / Fiscal
            const atalhosTopico = [
                { kw: ['serverless', 'migracao', 'nuvem', 'cloud', 'iaas', 'paas', 'saas', 'responsabilidade compartilhada'], deckSub: 'computacao em nuvem' },
                { kw: ['aws', 'vmware', 'hyper v', 'virtualizacao'], deckSub: 'virtualizacao' },
                { kw: ['docker', 'kubernetes', 'container', 'containers', 'orquestracao'], deckSub: 'containers' },
                { kw: ['terraform', 'ansible', 'iac', 'infraestrutura como codigo'], deckSub: 'infraestrutura como codigo' },
                { kw: ['firewall', 'waf', 'ids', 'ips', 'siem', 'edr', 'vpn', 'proxy', 'wpa', '802 1x'], deckSub: 'seguranca de redes de computadores' },
                { kw: ['owasp', 'mitre', 'iso 27001', '27002', '27005', 'nist', 'cis controls', 'csirt', 'soc', 'oauth', 'fido2', 'keycloak', 'sso', 'criptografia', 'certificado digital'], deckSub: 'seguranca da informacao' },
                { kw: ['devops', 'devsecops', 'scrum', 'xp', 'kanban', 'ageis'], deckSub: 'engenharia de software' },
                { kw: ['rest', 'soap', 'graphql', 'api gateway', 'swagger', 'webservice'], deckSub: 'webservices' },
                { kw: ['tdd', 'bdd', 'junit', 'teste'], deckSub: 'testes de software' },
                { kw: ['sped', 'escrituracao fiscal digital', 'efd'], deckSub: '1 sistema publico de escrituracao digital sped' },
                { kw: ['fluxo de caixa', 'recomposicao'], deckSub: '10 recomposicao contabil do fluxo de caixa' },
                { kw: ['ocultacao de ativos', 'saldo credor', 'suprimento', 'irregularidades'], deckSub: '12 irregularidades frequentemente apuradas' },
                { kw: ['ppa', 'ldo', 'loa', 'orcamento'], deckSub: 'leis orcamentarias ppa ldo e loa' },
                { kw: ['patrimonio'], deckSub: '2 patrimonio' },
                { kw: ['demanda', 'oferta', 'microeconomia'], deckSub: '1 1teoria da demanda' }
            ];

            for (const at of atalhosTopico) {
                if (at.kw.some(k => topNorm.includes(k))) {
                    const achouAtalho = findDeck((dn) => dn.includes(at.deckSub));
                    if (achouAtalho) {
                        // Verifica se há um sub-baralho ainda mais específico dentro dele
                        const stopwords = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'para', 'com', 'por', 'uma', 'sobre', 'entre', 'lei', 'conceitos', 'nocoes']);
                        const tokensTop = topNorm.split(' ').filter(w => w.length >= 3 && !stopwords.has(w));
                        let melhorSub = achouAtalho;
                        let maiorHits = 0;
                        for (const d of decks) {
                            if (d.startsWith(achouAtalho + '::')) {
                                const dn = _normAnkiTexto(d.slice(achouAtalho.length));
                                const hits = tokensTop.filter(tk => dn.includes(tk)).length;
                                if (hits > maiorHits) {
                                    maiorHits = hits;
                                    melhorSub = d;
                                }
                            }
                        }
                        return { deck: melhorSub, origem: 'auto_topico' };
                    }
                }
            }

            // 2. Vínculo manual explícito por disciplina (se o usuário definiu um baralho padrão para a matéria)
            const deckManualDisc = (dId && ankiConfig.value?.mapa_disciplinas?.[String(dId)]) || '';

            // 3. Busca por sobreposição de tokens entre o tópico e os sub-baralhos dos ramos da disciplina
            const stopwords = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'para', 'com', 'por', 'uma', 'sobre', 'entre', 'lei', 'conceitos', 'nocoes', 'aplicadas', 'setor', 'publico']);
            const tokensTop = topNorm.split(' ').filter(w => w.length >= 3 && !stopwords.has(w));

            const candidatosRamo = decks.filter(d => {
                if (deckManualDisc && (d === deckManualDisc || d.startsWith(deckManualDisc + '::'))) return true;
                const dn = _normAnkiTexto(d);
                return ramosAlvo.some(r => dn.includes(r));
            });

            const poolBusca = candidatosRamo.length > 0 ? candidatosRamo : decks;
            let melhorDeck = '';
            let melhorScore = -1;

            for (const d of poolBusca) {
                const partes = d.split('::');
                const folhaNorm = _normAnkiTexto(partes[partes.length - 1]);
                const fullNorm = _normAnkiTexto(d);
                let score = 0;

                if (ramosAlvo.length > 0 && ramosAlvo.some(r => fullNorm.includes(r))) {
                    score += 10;
                }
                for (const tk of tokensTop) {
                    if (folhaNorm.includes(tk)) score += 8;
                    else if (fullNorm.includes(tk)) score += 3;
                }
                // Prefere o baralho-pai do ramo quando nenhum token do tópico bateu especificamente em sub-baralhos
                if (score === 10) {
                    score += Math.max(0, 5 - partes.length);
                }
                if (score > melhorScore) {
                    melhorScore = score;
                    melhorDeck = d;
                }
            }

            if (melhorScore >= 13 && melhorDeck) {
                return { deck: melhorDeck, origem: 'auto_topico' };
            }
            if (deckManualDisc) {
                return { deck: deckManualDisc, origem: 'manual_disciplina' };
            }
            if (melhorDeck && melhorScore >= 10) {
                return { deck: melhorDeck, origem: 'auto_disciplina' };
            }
            return { deck: decks[0] || '', origem: 'fallback' };
        };

        const abrirBaralhoNoAnki = async (itemOuDeck, silencioso = false) => {
            let deckName = '';
            if (typeof itemOuDeck === 'string') {
                deckName = itemOuDeck;
            } else if (itemOuDeck && typeof itemOuDeck === 'object') {
                if (!ankiConectado.value) {
                    await conectarAnkiDesktop(true);
                }
                deckName = resolverBaralhoAnki(itemOuDeck).deck;
            }
            if (!deckName) {
                if (!silencioso) {
                    mostrarAlerta('Nenhum baralho correlacionado encontrado. Conecte o Anki Desktop na aba Revisões.', 'aviso');
                }
                return false;
            }

            const urlAnki = ankiConfig.value?.url || 'http://127.0.0.1:8765';
            try {
                // 1º tenta abrir diretamente a revisão de cards do baralho (guiDeckReview)
                const resRev = await fetch(urlAnki, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'guiDeckReview',
                        version: 6,
                        params: { name: deckName }
                    })
                });
                const dataRev = await resRev.json();
                // Se não houver cards vencidos agora (result === false), abre o painel do baralho (guiDeckOverview)
                if (!dataRev || dataRev.result === false || dataRev.error) {
                    await fetch(urlAnki, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'guiDeckOverview',
                            version: 6,
                            params: { name: deckName }
                        })
                    });
                }
                ankiConectado.value = true;
                // Tenta restaurar/focar ou piscar o ícone do Anki na barra de tarefas (quando rodando localmente no Windows)
                let focadoWin = false;
                try {
                    const rFoco = await fetch('/api/revisoes/anki-focar-janela', { method: 'POST' });
                    if (rFoco.ok) {
                        const dFoco = await rFoco.json();
                        focadoWin = Boolean(dFoco?.sucesso);
                    }
                } catch (_) { /* silencioso em servidor remoto */ }
                if (!silencioso) {
                    mostrarAlerta(`🧠 Anki aberto no baralho: ${deckName}`, 'sucesso');
                }
                return { ok: true, deck: deckName, focadoWindows: focadoWin };
            } catch (e) {
                ankiConectado.value = false;
                if (!silencioso) {
                    mostrarAlerta('🔴 Não foi possível abrir o baralho no Anki. Verifique se o Anki Desktop está aberto.', 'erro');
                }
                return { ok: false, deck: deckName, focadoWindows: false };
            }
        };

        const obterStatsBaralhoAnki = (item) => {
            if (!item) return null;
            const deck = typeof item === 'string' ? item : resolverBaralhoAnki(item).deck;
            if (!deck) return null;
            return ankiStatsPorBaralho.value?.[deck] || null;
        };

        const carregarEstatisticasBaralhosAnki = async () => {
            if (!ankiConectado.value || !ankiBaralhos.value.length) return;
            const itensFila = [
                ...(revisoesData.value?.fila_sequencial_anki || []),
                ...(revisoesData.value?.mapeamento_esteira_anki || [])
            ];
            if (revisoesData.value?.destaque_pior_rendimento) {
                itensFila.push(revisoesData.value.destaque_pior_rendimento);
            }
            const decksUnicos = Array.from(new Set(
                itensFila
                    .map(it => resolverBaralhoAnki(it).deck)
                    .filter(d => Boolean(d))
            ));
            if (decksUnicos.length === 0) return;

            ankiStatsResumo.value.carregando = true;
            const urlAnki = ankiConfig.value?.url || 'http://127.0.0.1:8765';
            const actions = [{ action: 'getNumCardsReviewedToday', version: 6 }];
            for (const dk of decksUnicos) {
                const dkEsc = dk.replace(/"/g, '\\"');
                actions.push({ action: 'findCards', version: 6, params: { query: `deck:"${dkEsc}"` } });
                actions.push({ action: 'findCards', version: 6, params: { query: `deck:"${dkEsc}" (is:due OR is:learn OR is:new)` } });
                actions.push({ action: 'findCards', version: 6, params: { query: `deck:"${dkEsc}" rated:1` } });
            }

            try {
                const res = await fetch(urlAnki, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'multi', version: 6, params: { actions } })
                });
                const data = await res.json();
                const listaRes = Array.isArray(data?.result) ? data.result : [];
                if (!listaRes.length) return;

                const extrairRes = (entry) => (entry && typeof entry === 'object' && 'result' in entry) ? entry.result : entry;
                const revHojeGlobal = Number(extrairRes(listaRes[0]) || 0);

                const novoMapa = {};
                const setTotalIds = new Set();
                const setPendIds = new Set();
                const setHojeIds = new Set();

                for (let i = 0; i < decksUnicos.length; i++) {
                    const dk = decksUnicos[i];
                    const base = 1 + i * 3;
                    const idsTotal = Array.isArray(extrairRes(listaRes[base])) ? extrairRes(listaRes[base]) : [];
                    const idsPend = Array.isArray(extrairRes(listaRes[base + 1])) ? extrairRes(listaRes[base + 1]) : [];
                    const idsHoje = Array.isArray(extrairRes(listaRes[base + 2])) ? extrairRes(listaRes[base + 2]) : [];

                    idsTotal.forEach(id => setTotalIds.add(id));
                    idsPend.forEach(id => setPendIds.add(id));
                    idsHoje.forEach(id => setHojeIds.add(id));

                    const total = idsTotal.length;
                    const pendentes = idsPend.length;
                    const em_dia = Math.max(0, total - pendentes);
                    const perc_em_dia = total > 0 ? Math.round((em_dia / total) * 100) : 0;

                    novoMapa[dk] = {
                        total,
                        pendentes,
                        em_dia,
                        revisados_hoje: idsHoje.length,
                        perc_em_dia
                    };
                }

                const totGeral = setTotalIds.size;
                const pendGeral = setPendIds.size;
                const emDiaGeral = Math.max(0, totGeral - pendGeral);

                ankiStatsPorBaralho.value = novoMapa;
                ankiStatsResumo.value = {
                    total_baralhos_vinculados: decksUnicos.length,
                    total_cards: totGeral,
                    pendentes: pendGeral,
                    em_dia: emDiaGeral,
                    revisados_hoje_global: revHojeGlobal,
                    revisados_hoje_vinculados: setHojeIds.size,
                    perc_em_dia: totGeral > 0 ? Math.round((emDiaGeral / totGeral) * 100) : 0,
                    carregando: false
                };
            } catch (e) {
                console.warn('Aviso ao consultar estatísticas dos baralhos Anki:', e);
                ankiStatsResumo.value.carregando = false;
            }
        };

        const abrirModalEstudoAnki = async (topicoAnki) => {
            if (!topicoAnki) return;
            const itemNorm = {
                topico_id: topicoAnki.topico_id || topicoAnki.id || null,
                topico_titulo: topicoAnki.topico_titulo || topicoAnki.titulo || 'Revisão Espaçada Anki',
                disciplina_id: topicoAnki.disciplina_id || blocoAtual.value?.disciplina_id || null,
                disciplina_nome: topicoAnki.disciplina_nome || blocoAtual.value?.disciplina?.nome || 'REVISÃO ANKI',
                motivo_ia: topicoAnki.motivo_ia || '',
                taxa_acerto_perc: topicoAnki.taxa_acerto_perc,
                retencao_estimada_perc: topicoAnki.retencao_estimada_perc
            };

            estudoAnkiContexto.value = {
                item: itemNorm,
                deck: '',
                status: 'conectando', // 'conectando' | 'aberto' | 'offline'
                focadoWindows: false
            };
            modalEstudoAnkiAberto.value = true;

            if (!ankiConectado.value || ankiBaralhos.value.length === 0) {
                await conectarAnkiDesktop(true);
            }
            const resolvido = resolverBaralhoAnki(itemNorm);
            estudoAnkiContexto.value.deck = resolvido.deck || '';

            if (!ankiConectado.value || !resolvido.deck) {
                estudoAnkiContexto.value.status = 'offline';
                return;
            }

            const resAbrir = await abrirBaralhoNoAnki(resolvido.deck, true);
            if (resAbrir && resAbrir.ok) {
                estudoAnkiContexto.value.status = 'aberto';
                estudoAnkiContexto.value.focadoWindows = Boolean(resAbrir.focadoWindows);
            } else {
                estudoAnkiContexto.value.status = 'offline';
            }
        };

        const irParaMapeamentoAnkiDoModal = async () => {
            modalEstudoAnkiAberto.value = false;
            subAbaRevisoes.value = 'integracao_anki';
            if (abaAtiva.value !== 'revisoes') {
                await abrirCentralRevisoes();
            }
            subAbaRevisoes.value = 'integracao_anki';
            nextTick(() => {
                setTimeout(() => {
                    const el = document.getElementById('card-mapeamento-de-para-anki');
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        el.classList.add('ring-2', 'ring-blue-500', 'ring-offset-4', 'dark:ring-offset-[#141D2E]');
                        setTimeout(() => {
                            el.classList.remove('ring-2', 'ring-blue-500', 'ring-offset-4', 'dark:ring-offset-[#141D2E]');
                        }, 2200);
                    }
                }, 180);
            });
        };

        const concluirDoModalEstudoAnki = () => {
            const item = estudoAnkiContexto.value?.item;
            modalEstudoAnkiAberto.value = false;
            if (item) {
                iniciarRevisaoAnkiDoTopico(item);
            }
        };

        let chartRevEbbinghausInstance = null;
        let chartRevConstanciaInstance = null;
        let chartRevVulnerabilidadeInstance = null;

        const filaSequencialAnkiFiltrada = computed(() => {
            const lista = revisoesData.value?.fila_sequencial_anki || [];
            const f = filtroStatusRevisao.value;
            if (!f || f === 'TODAS') return lista;
            return lista.filter(item => item.status_revisao === f);
        });

        async function carregarCentralRevisoes(silencioso = false) {
            if (!silencioso) carregandoRevisoes.value = true;
            try {
                const edId = cicloAtivo.value?.edital_id || (editais.value.length > 0 ? editais.value[0].id : null);
                const url = edId ? `/api/revisoes?edital_id=${edId}` : '/api/revisoes';
                const res = await fetch(url);
                if (res.ok) {
                    revisoesData.value = await res.json();
                    if (revisoesData.value?.anki_config && typeof revisoesData.value.anki_config === 'object') {
                        const cfgSrv = revisoesData.value.anki_config;
                        ankiConfig.value = {
                            auto_abrir: cfgSrv.auto_abrir !== undefined ? Boolean(cfgSrv.auto_abrir) : ankiConfig.value.auto_abrir,
                            url: cfgSrv.url || ankiConfig.value.url || 'http://127.0.0.1:8765',
                            mapa_disciplinas: { ...(ankiConfig.value.mapa_disciplinas || {}), ...(cfgSrv.mapa_disciplinas || {}) },
                            mapa_topicos: { ...(ankiConfig.value.mapa_topicos || {}), ...(cfgSrv.mapa_topicos || {}) }
                        };
                    }
                    if (!ankiConectado.value) {
                        conectarAnkiDesktop(true);
                    } else {
                        carregarEstatisticasBaralhosAnki();
                    }
                    if (abaAtiva.value === 'revisoes') {
                        nextTick(() => setTimeout(renderGraficosRevisoes, 100));
                    }
                }
            } catch (e) {
                console.error('Erro ao carregar Central de Revisões:', e);
            } finally {
                if (!silencioso) carregandoRevisoes.value = false;
            }
        }

        const abrirCentralRevisoes = async () => {
            abaAtiva.value = 'revisoes';
            await carregarCentralRevisoes();
            nextTick(() => setTimeout(renderGraficosRevisoes, 120));
        };

        const iniciarRevisaoAnkiDoTopico = (item) => {
            if (!item) return;
            if (ankiConfig.value?.auto_abrir) {
                abrirBaralhoNoAnki(item, true);
            }
            const dId = item.disciplina_id || (todasDisciplinas.value[0]?.id || '');
            const tId = item.topico_id || '';
            const blocoAnkiAtual = (blocoAtual.value && blocoAtual.value.disciplina?.categoria === 'REVISAO_ANKI')
                ? blocoAtual.value
                : null;

            formSessao.value = {
                id: null,
                is_revisao_anki: true,
                disciplina_id: dId,
                bloco_ciclo_id: blocoAnkiAtual ? blocoAnkiAtual.id : (blocoAtual.value ? blocoAtual.value.id : null),
                topico_id: tId,
                tempo_estudado_minutos: 30,
                qtd_questoes_total: 0,
                qtd_acertos: 0,
                qtd_erros: 0,
                avancar_ciclo: !!blocoAnkiAtual,
                observacoes: '',
                retomar_topico_no_ciclo: true,
                data: getDataHojeLocal()
            };
            observacaoSessaoExpandida.value = false;
            mostrarHistoricoObsModal.value = false;
            modalCheckinAberto.value = true;
        };

        const renderGraficosRevisoes = () => {
            if (!revisoesData.value?.graficos || typeof Chart === 'undefined') return;
            const isDark = tema.value === 'dark';
            const textColor = isDark ? '#94A3B8' : '#64748B';
            const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';

            // 1. Gráfico Curva de Esquecimento de Ebbinghaus vs Retenção Anki
            const elEbb = document.getElementById('chartRevisoesEbbinghaus');
            if (elEbb && revisoesData.value.graficos.curva_ebbinghaus) {
                if (chartRevEbbinghausInstance) {
                    chartRevEbbinghausInstance.destroy();
                    chartRevEbbinghausInstance = null;
                }
                const ebb = revisoesData.value.graficos.curva_ebbinghaus;
                const posUsr = ebb.posicao_usuario;
                const datasetsEbb = [
                    {
                        label: 'Com Revisão Espaçada Anki (1d • 7d • 15d • 30d)',
                        data: ebb.com_revisao_anki || [],
                        borderColor: '#10B981',
                        backgroundColor: 'rgba(16, 185, 129, 0.16)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.35,
                        pointRadius: 4,
                        pointBackgroundColor: '#10B981'
                    },
                    {
                        label: 'Sem Revisão (Queda Natural de Ebbinghaus)',
                        data: ebb.sem_revisao || [],
                        borderColor: '#F43F5E',
                        backgroundColor: 'rgba(244, 63, 94, 0.08)',
                        borderWidth: 2,
                        borderDash: [5, 5],
                        fill: true,
                        tension: 0.35,
                        pointRadius: 3,
                        pointBackgroundColor: '#F43F5E'
                    }
                ];
                if (Array.isArray(ebb.ponto_usuario) && posUsr) {
                    datasetsEbb.unshift({
                        label: `Você Hoje (${posUsr.dia_estimado_label} • ${posUsr.retencao_atual_perc}%)`,
                        data: ebb.ponto_usuario,
                        borderColor: '#2563EB',
                        backgroundColor: '#2563EB',
                        pointRadius: 9,
                        pointHoverRadius: 11,
                        pointBackgroundColor: '#2563EB',
                        pointBorderColor: '#FFFFFF',
                        pointBorderWidth: 3,
                        showLine: false
                    });
                }
                chartRevEbbinghausInstance = new Chart(elEbb.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: ebb.labels || [],
                        datasets: datasetsEbb
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { labels: { color: textColor, font: { size: 11, weight: 'bold' } } }
                        },
                        scales: {
                            x: { ticks: { color: textColor, font: { size: 10 } }, grid: { display: false } },
                            y: {
                                min: 0,
                                max: 100,
                                ticks: { color: textColor, font: { size: 10 }, callback: (v) => `${v}%` },
                                grid: { color: gridColor }
                            }
                        }
                    }
                });
            }

            // 2. Gráfico Constância de Revisões (Últimos 14 dias)
            const elConst = document.getElementById('chartRevisoesConstancia');
            if (elConst && revisoesData.value.graficos.constancia_14d) {
                if (chartRevConstanciaInstance) {
                    chartRevConstanciaInstance.destroy();
                    chartRevConstanciaInstance = null;
                }
                const c14 = revisoesData.value.graficos.constancia_14d;
                chartRevConstanciaInstance = new Chart(elConst.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: c14.map(x => x.data_fmt),
                        datasets: [
                            {
                                label: 'Minutos Revisados',
                                data: c14.map(x => x.minutos),
                                backgroundColor: isDark ? '#818CF8' : '#4F46E5',
                                borderRadius: 6
                            },
                            {
                                label: 'Questões de Revisão',
                                data: c14.map(x => x.questoes),
                                backgroundColor: isDark ? '#34D399' : '#10B981',
                                borderRadius: 6
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { labels: { color: textColor, font: { size: 11, weight: 'bold' } } }
                        },
                        scales: {
                            x: { ticks: { color: textColor, font: { size: 10 } }, grid: { display: false } },
                            y: { beginAtZero: true, ticks: { color: textColor, font: { size: 10 } }, grid: { color: gridColor } }
                        }
                    }
                });
            }

            // 3. Gráfico Vulnerabilidade por Disciplina (Acerto nos Ciclos vs Retenção Estimada)
            const elVuln = document.getElementById('chartRevisoesVulnerabilidade');
            if (elVuln && revisoesData.value.graficos.vulnerabilidade_disciplinas) {
                if (chartRevVulnerabilidadeInstance) {
                    chartRevVulnerabilidadeInstance.destroy();
                    chartRevVulnerabilidadeInstance = null;
                }
                const vd = revisoesData.value.graficos.vulnerabilidade_disciplinas;
                chartRevVulnerabilidadeInstance = new Chart(elVuln.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: vd.map(x => x.disciplina_nome.length > 18 ? x.disciplina_nome.substring(0, 18) + '…' : x.disciplina_nome),
                        datasets: [
                            {
                                label: '% Acerto nos Ciclos',
                                data: vd.map(x => x.taxa_acerto_media_perc),
                                backgroundColor: isDark ? '#38BDF8' : '#2563EB',
                                borderRadius: 6
                            },
                            {
                                label: '% Retenção de Memória (Ebbinghaus)',
                                data: vd.map(x => x.retencao_media_perc),
                                backgroundColor: isDark ? '#F59E0B' : '#D97706',
                                borderRadius: 6
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { labels: { color: textColor, font: { size: 11, weight: 'bold' } } }
                        },
                        scales: {
                            x: { ticks: { color: textColor, font: { size: 10 } }, grid: { display: false } },
                            y: {
                                min: 0,
                                max: 100,
                                ticks: { color: textColor, font: { size: 10 }, callback: (v) => `${v}%` },
                                grid: { color: gridColor }
                            }
                        }
                    }
                });
            }
        };

        // ==========================================
        // 14B. CONFIGURAÇÃO VISUAL DO CICLO (ORDEM, ANKI, ALTERNÂNCIA)
        // ==========================================
        const modalConfigCicloAberto = ref(false);
        const salvandoConfigCiclo = ref(false);
        const configCicloForm = ref({
            itens: [],
            qtd_revisoes_anki: 1,
            duracao_revisao_anki: 30,
            posicoes_anki: [],
            alternancias: [],
            novaDiscAId: null,
            novaDiscBId: null
        });

        const calcularPosicoesAnkiPadrao = (qtdAnki, totalRegulares) => {
            const q = Math.max(0, Math.min(10, Number(qtdAnki || 0)));
            const n = Math.max(0, Number(totalRegulares || 0));
            if (q === 0) return [];
            if (q === 1) return [Math.floor(n / 2)];
            const pontos = new Set();
            for (let i = 0; i < q; i++) {
                let pos = Math.max(1, Math.min(n, Math.round(((i + 1) * n) / q)));
                while (pontos.has(pos) && pos < n) pos += 1;
                pontos.add(pos);
            }
            const out = Array.from(pontos).sort((a, b) => a - b);
            while (out.length < q) out.push(n);
            return out;
        };

        const ajustarQtdRevisoesAnkiConfig = (delta) => {
            const atual = Number(configCicloForm.value.qtd_revisoes_anki || 0);
            const novaQtd = Math.max(0, Math.min(10, atual + delta));
            const n = (configCicloForm.value.itens || []).length;
            let pos = Array.isArray(configCicloForm.value.posicoes_anki)
                ? [...configCicloForm.value.posicoes_anki]
                : [];
            pos = pos.map(p => Math.max(0, Math.min(n, Number(p) || 0)));
            while (pos.length < novaQtd) pos.push(n);
            if (pos.length > novaQtd) pos = pos.slice(0, novaQtd);
            configCicloForm.value.qtd_revisoes_anki = novaQtd;
            configCicloForm.value.posicoes_anki = pos;
        };

        const moverPosicaoAnkiConfig = (ankiIdx, delta) => {
            const n = (configCicloForm.value.itens || []).length;
            const pos = [...(configCicloForm.value.posicoes_anki || [])];
            if (ankiIdx < 0 || ankiIdx >= pos.length) return;
            pos[ankiIdx] = Math.max(0, Math.min(n, Number(pos[ankiIdx] || 0) + delta));
            configCicloForm.value.posicoes_anki = pos;
        };

        const colocarAnkiNoFinalConfig = (ankiIdx) => {
            const n = (configCicloForm.value.itens || []).length;
            const pos = [...(configCicloForm.value.posicoes_anki || [])];
            if (ankiIdx < 0 || ankiIdx >= pos.length) return;
            pos[ankiIdx] = n;
            configCicloForm.value.posicoes_anki = pos;
        };

        const disciplinasDisponiveisEditalAtual = computed(() => {
            const editalId = cicloAtivo.value?.edital_id;
            const ed = (editais.value || []).find(e => Number(e.id) === Number(editalId));
            if (!ed || !Array.isArray(ed.disciplinas)) return [];
            return ed.disciplinas.filter(d => d.categoria !== 'REVISAO_ANKI' && d.nome !== 'REVISÃO ANKI');
        });

        const obterNomeDisciplinaPorId = (discId) => {
            const found = disciplinasDisponiveisEditalAtual.value.find(d => Number(d.id) === Number(discId));
            return found ? found.nome : `Disciplina #${discId}`;
        };

        const obterParAlternanciaItem = (discId) => {
            const idNum = Number(discId);
            const regra = (configCicloForm.value.alternancias || []).find(
                r => Number(r.disc_a_id) === idNum || Number(r.disc_b_id) === idNum
            );
            if (!regra) return null;
            const aId = Number(regra.disc_a_id);
            const bId = Number(regra.disc_b_id);
            const outraId = idNum === aId ? bId : aId;
            return {
                disc_a_id: aId,
                disc_b_id: bId,
                nomeA: obterNomeDisciplinaPorId(aId),
                nomeB: obterNomeDisciplinaPorId(bId),
                parceiraNome: obterNomeDisciplinaPorId(outraId)
            };
        };

        const previewEsteiraConfigCiclo = computed(() => {
            const regulares = (configCicloForm.value.itens || []).map(it => {
                const par = obterParAlternanciaItem(it.disciplina_id);
                return {
                    nome: par ? `${par.nomeA} ⇄ ${par.nomeB}` : it.nome,
                    duracao_minutos: it.duracao_minutos,
                    isAnki: false,
                    isAlternada: Boolean(par)
                };
            });
            const qtdAnki = Math.max(0, Math.min(10, Number(configCicloForm.value.qtd_revisoes_anki || 0)));
            const durAnki = Math.max(10, Math.min(180, Number(configCicloForm.value.duracao_revisao_anki || 30)));
            if (qtdAnki === 0 || regulares.length === 0) return regulares;

            const ankiItem = { nome: 'REVISÃO ANKI', duracao_minutos: durAnki, isAnki: true, isAlternada: false };
            const n = regulares.length;
            let posicoes = Array.isArray(configCicloForm.value.posicoes_anki)
                ? configCicloForm.value.posicoes_anki.slice(0, qtdAnki).map(p => Math.max(0, Math.min(n, Number(p) || 0)))
                : [];
            if (posicoes.length !== qtdAnki) {
                posicoes = calcularPosicoesAnkiPadrao(qtdAnki, n);
            }

            const contagemPorPos = {};
            posicoes.forEach(p => {
                contagemPorPos[p] = (contagemPorPos[p] || 0) + 1;
            });

            const out = [];
            for (let idx = 0; idx <= n; idx++) {
                const c = contagemPorPos[idx] || 0;
                for (let k = 0; k < c; k++) out.push(ankiItem);
                if (idx < n) out.push(regulares[idx]);
            }
            return out;
        });

        const abrirModalConfigCiclo = () => {
            if (!cicloAtivo.value) return;
            const blocos = Array.isArray(cicloAtivo.value.blocos) ? cicloAtivo.value.blocos : [];
            const ankiBlocos = blocos.filter(b => b.disciplina?.categoria === 'REVISAO_ANKI' || b.disciplina?.nome === 'REVISÃO ANKI');
            const regulares = blocos
                .filter(b => b.disciplina?.categoria !== 'REVISAO_ANKI' && b.disciplina?.nome !== 'REVISÃO ANKI')
                .map(b => ({
                    disciplina_id: Number(b.disciplina_id),
                    nome: b.disciplina?.nome || obterNomeDisciplinaPorId(b.disciplina_id),
                    duracao_minutos: Number(b.duracao_minutos || 60)
                }));

            let alternancias = [];
            let durAnki = ankiBlocos.length > 0 ? Number(ankiBlocos[0].duracao_minutos || 30) : 30;
            let qtdAnki = ankiBlocos.length;
            let posicoesAnkiSalvas = null;
            if (cicloAtivo.value.config_ciclo_json) {
                try {
                    const parsed = JSON.parse(cicloAtivo.value.config_ciclo_json);
                    if (Array.isArray(parsed.alternancias)) {
                        alternancias = parsed.alternancias.map(r => ({
                            disc_a_id: Number(r.disc_a_id),
                            disc_b_id: Number(r.disc_b_id)
                        }));
                    }
                    if (parsed.duracao_revisao_anki) durAnki = Number(parsed.duracao_revisao_anki);
                    if (parsed.qtd_revisoes_anki !== undefined && parsed.qtd_revisoes_anki !== null) {
                        qtdAnki = Number(parsed.qtd_revisoes_anki);
                    }
                    if (Array.isArray(parsed.posicoes_anki)) {
                        posicoesAnkiSalvas = parsed.posicoes_anki.map(p => Math.max(0, Math.min(regulares.length, Number(p) || 0)));
                    }
                } catch (e) { /* ignore malformed */ }
            }

            // Se ainda não houver posicoes_anki salvas, infere a posição exata atual dos blocos Anki na esteira
            if (!posicoesAnkiSalvas || posicoesAnkiSalvas.length !== qtdAnki) {
                const inferidas = [];
                let regVistos = 0;
                blocos.forEach(b => {
                    const isAnki = b.disciplina?.categoria === 'REVISAO_ANKI' || b.disciplina?.nome === 'REVISÃO ANKI';
                    if (isAnki) {
                        inferidas.push(regVistos);
                    } else {
                        regVistos += 1;
                    }
                });
                if (inferidas.length === qtdAnki) {
                    posicoesAnkiSalvas = inferidas;
                } else {
                    posicoesAnkiSalvas = calcularPosicoesAnkiPadrao(qtdAnki, regulares.length);
                }
            }

            const disp = disciplinasDisponiveisEditalAtual.value;
            configCicloForm.value = {
                itens: regulares,
                qtd_revisoes_anki: qtdAnki,
                duracao_revisao_anki: durAnki,
                posicoes_anki: posicoesAnkiSalvas,
                alternancias,
                novaDiscAId: disp[0] ? Number(disp[0].id) : null,
                novaDiscBId: disp[1] ? Number(disp[1].id) : null
            };
            modalConfigCicloAberto.value = true;
        };

        const moverDisciplinaConfigCiclo = (idx, delta) => {
            const lista = [...configCicloForm.value.itens];
            const novoIdx = idx + delta;
            if (novoIdx < 0 || novoIdx >= lista.length) return;
            const [removido] = lista.splice(idx, 1);
            lista.splice(novoIdx, 0, removido);
            configCicloForm.value.itens = lista;
        };

        const disciplinasForaDoCicloConfig = computed(() => {
            const idsNoCiclo = new Set((configCicloForm.value.itens || []).map(it => Number(it.disciplina_id)));
            (configCicloForm.value.alternancias || []).forEach(r => {
                const aId = Number(r.disc_a_id);
                const bId = Number(r.disc_b_id);
                if (idsNoCiclo.has(aId) || idsNoCiclo.has(bId)) {
                    idsNoCiclo.add(aId);
                    idsNoCiclo.add(bId);
                }
            });
            return disciplinasDisponiveisEditalAtual.value.filter(d => !idsNoCiclo.has(Number(d.id)));
        });

        const incluirDisciplinaConfigCiclo = (disc) => {
            if (!disc) return;
            const dId = Number(disc.id);
            if (configCicloForm.value.itens.some(it => Number(it.disciplina_id) === dId)) return;
            configCicloForm.value.itens = [
                ...configCicloForm.value.itens,
                {
                    disciplina_id: dId,
                    nome: disc.nome,
                    duracao_minutos: Number(cicloAtivo.value?.duracao_bloco_minutos || 60)
                }
            ];
        };

        const removerDisciplinaConfigCiclo = (idx) => {
            if (configCicloForm.value.itens.length <= 1) {
                mostrarAlerta('O ciclo precisa ter pelo menos 1 disciplina.', 'erro');
                return;
            }
            const lista = [...configCicloForm.value.itens];
            const [removido] = lista.splice(idx, 1);
            configCicloForm.value.itens = lista;
            if (removido) {
                const remId = Number(removido.disciplina_id);
                configCicloForm.value.alternancias = (configCicloForm.value.alternancias || []).filter(
                    r => Number(r.disc_a_id) !== remId && Number(r.disc_b_id) !== remId
                );
            }
        };

        const ajustarQuantidadeDisciplinasConfigCiclo = (novaQtd) => {
            const atualLen = configCicloForm.value.itens.length;
            const maxDisponivel = atualLen + disciplinasForaDoCicloConfig.value.length;
            const alvo = Math.max(1, Math.min(maxDisponivel, Number(novaQtd || 1)));
            if (alvo === atualLen) return;

            if (alvo < atualLen) {
                const mantidos = configCicloForm.value.itens.slice(0, alvo);
                const idsMantidos = new Set(mantidos.map(it => Number(it.disciplina_id)));
                configCicloForm.value.itens = mantidos;
                configCicloForm.value.alternancias = (configCicloForm.value.alternancias || []).filter(
                    r => idsMantidos.has(Number(r.disc_a_id)) || idsMantidos.has(Number(r.disc_b_id))
                );
            } else {
                const faltam = alvo - atualLen;
                const paraAdicionar = disciplinasForaDoCicloConfig.value.slice(0, faltam).map(d => ({
                    disciplina_id: Number(d.id),
                    nome: d.nome,
                    duracao_minutos: Number(cicloAtivo.value?.duracao_bloco_minutos || 60)
                }));
                configCicloForm.value.itens = [...configCicloForm.value.itens, ...paraAdicionar];
            }
        };

        const adicionarAlternanciaConfigCiclo = () => {
            const aId = Number(configCicloForm.value.novaDiscAId);
            const bId = Number(configCicloForm.value.novaDiscBId);
            if (!aId || !bId || aId === bId) {
                mostrarAlerta('Selecione duas disciplinas diferentes para alternar.', 'erro');
                return;
            }
            const jaUsa = (configCicloForm.value.alternancias || []).some(
                r => [Number(r.disc_a_id), Number(r.disc_b_id)].includes(aId) || [Number(r.disc_a_id), Number(r.disc_b_id)].includes(bId)
            );
            if (jaUsa) {
                mostrarAlerta('Uma dessas disciplinas já está em uma regra de alternância.', 'erro');
                return;
            }
            configCicloForm.value.alternancias.push({ disc_a_id: aId, disc_b_id: bId });

            // Consolida em 1 slot na lista se ambas estiverem presentes
            const lista = [...configCicloForm.value.itens];
            const idxA = lista.findIndex(it => Number(it.disciplina_id) === aId);
            const idxB = lista.findIndex(it => Number(it.disciplina_id) === bId);
            if (idxA !== -1 && idxB !== -1) {
                lista.splice(idxB, 1);
            } else if (idxA === -1 && idxB === -1) {
                lista.push({
                    disciplina_id: aId,
                    nome: obterNomeDisciplinaPorId(aId),
                    duracao_minutos: 60
                });
            }
            configCicloForm.value.itens = lista;
        };

        const removerAlternanciaConfigCiclo = (idx) => {
            const removida = configCicloForm.value.alternancias[idx];
            configCicloForm.value.alternancias.splice(idx, 1);
            if (removida) {
                const aId = Number(removida.disc_a_id);
                const bId = Number(removida.disc_b_id);
                const lista = [...configCicloForm.value.itens];
                const temA = lista.some(it => Number(it.disciplina_id) === aId);
                const temB = lista.some(it => Number(it.disciplina_id) === bId);
                if (temA && !temB) {
                    const posA = lista.findIndex(it => Number(it.disciplina_id) === aId);
                    lista.splice(posA + 1, 0, {
                        disciplina_id: bId,
                        nome: obterNomeDisciplinaPorId(bId),
                        duracao_minutos: lista[posA]?.duracao_minutos || 60
                    });
                } else if (temB && !temA) {
                    const posB = lista.findIndex(it => Number(it.disciplina_id) === bId);
                    lista.splice(posB + 1, 0, {
                        disciplina_id: aId,
                        nome: obterNomeDisciplinaPorId(aId),
                        duracao_minutos: lista[posB]?.duracao_minutos || 60
                    });
                }
                configCicloForm.value.itens = lista;
            }
        };

        const salvarConfiguracaoCiclo = async () => {
            if (!cicloAtivo.value) return;
            if (!configCicloForm.value.itens.length) {
                mostrarAlerta('Adicione pelo menos uma disciplina à esteira.', 'erro');
                return;
            }
            salvandoConfigCiclo.value = true;
            try {
                const payload = {
                    itens: configCicloForm.value.itens.map(it => ({
                        disciplina_id: Number(it.disciplina_id),
                        duracao_minutos: Number(it.duracao_minutos || 60)
                    })),
                    qtd_revisoes_anki: Number(configCicloForm.value.qtd_revisoes_anki || 0),
                    posicoes_anki: Array.isArray(configCicloForm.value.posicoes_anki)
                        ? configCicloForm.value.posicoes_anki.slice(0, Number(configCicloForm.value.qtd_revisoes_anki || 0)).map(p => Math.max(0, Math.min(configCicloForm.value.itens.length, Number(p) || 0)))
                        : null,
                    duracao_revisao_anki: Number(configCicloForm.value.duracao_revisao_anki || 30),
                    alternancias: (configCicloForm.value.alternancias || []).map(r => ({
                        disc_a_id: Number(r.disc_a_id),
                        disc_b_id: Number(r.disc_b_id)
                    }))
                };
                const resp = await fetch(`/api/ciclos/${cicloAtivo.value.id}/configuracao`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!resp.ok) {
                    const errData = await resp.json().catch(() => ({}));
                    throw new Error(errData.detail || `Erro HTTP ${resp.status}`);
                }
                const atualizado = await resp.json();
                cicloAtivo.value = atualizado;
                modalConfigCicloAberto.value = false;
                mostrarAlerta('Configuração do ciclo atualizada com sucesso!', 'sucesso');
                await nextTick();
                renderDonut();
                if (typeof carregarRoteiroEstudo === 'function') {
                    carregarRoteiroEstudo(true);
                }
            } catch (e) {
                console.error('Erro ao salvar configuração do ciclo:', e);
                mostrarAlerta(e.message || 'Erro ao salvar configuração do ciclo.', 'erro');
            } finally {
                salvandoConfigCiclo.value = false;
            }
        };

        // ==========================================
        // 15. EXPOSIÇÃO DE PROPRIEDADES PARA O TEMPLATE
        // ==========================================
        return {
            // Estado Geral e Navegação
            estadoAplicacao,
            abaAtiva,
            abaVerticalizado,
            abaRaizResultados,
            abaRegistrar,
            abaHistorico,
            carregandoDados,
            carregandoResultados,
            processandoEdital,
            salvandoSessao,
            salvandoAvulso,
            salvandoEncerramento,

            // Alertas
            mensagemAlerta,
            tipoAlerta,
            mostrarAlerta,

            // Dados Principais
            editais,
            cicloAtivo,
            sessoes,
            dashboardData,
            matrizSemanalData,
            calendarioData,
            editalVerticalizadoData,

            // Wizard
            wizardPasso,
            wizardDados,
            wizardEditalGerado,
            cicloForm,
            wizardDisciplinas,
            wizardNovaDisc,
            wizardModoSeparacao,
            previewTopicosWizard,
            wizardDisciplinasBasicas,
            wizardDisciplinasEspecificas,
            adicionarDisciplinaWizard,
            removerDisciplinaWizard,
            editarDisciplinaWizard,
            removerTopicoWizard,
            preencherExemploWizard,
            processarEditalWizard,
            salvarPesoDisciplina,
            finalizarWizard,
            voltarAoWizard,
            iniciarApp,

            // Timer e Ciclo
            timerSegundos,
            timerRodando,
            toggleTimer,
            resetTimer,
            blocoAtual,
            todasDisciplinas,
            topicosDaDisciplina,
            estatisticasEditalAtivo,
            percentualGlobalEdital,
            aproveitamentoUltimoMes,
            avancarBloco,
            selecionarBlocoManual,
            cicloOrbitalData,
            blocoOrbitalHover,
            gerarCicloNovoComEdital,
            excluirEdital,
            editaisExpandidosMap,
            editalEstaEmPreparacao,
            isEditalExpandido,
            toggleEditalExpandido,
            modalEditarEditalAberto,
            editalEmEdicao,
            salvandoEditalEditor,
            discExpandidaEditorId,
            novoTopicoPorDiscEditor,
            formNovaDiscEdital,
            previewTopicosNovaDiscEdital,
            abrirModalEditarEdital,
            fecharModalEditarEdital,
            adicionarDisciplinaNoEditor,
            excluirDisciplinaNoEditor,
            adicionarTopicoNoEditor,
            excluirTopicoNoEditor,

            // Sessões e Modais
            modalCheckinAberto,
            modalResumoAberto,
            resumoSessaoAtual,
            modalPreviewBlocoAberto,
            previewBlocoFuturo,
            formSessao,
            observacaoSessaoExpandida,
            mostrarHistoricoObsModal,
            seletorTopicoCicloAberto,
            obsDiarioExpandida,
            toggleObsDiario,
            topicoSelecionadoManualPorDisciplina,
            mapaObservacoesPorTopico,
            mapaUltimaObservacaoPorDisciplina,
            getObservacaoTopico,
            getUltimaObservacaoDisciplina,
            observacaoTopicoSelecionadoNoModal,
            observacaoBlocoAtualCiclo,
            topicosDaDisciplinaBlocoAtual,
            selecionarTopicoNoCiclo,
            concluirPendenciaTopicoNoCiclo,
            toggleExpandirObservacaoSessao,
            inserirTagObservacaoSessao,
            usarObservacaoAnteriorNoFormulario,
            abrirModalCheckin,
            abrirModalCheckinComBloco,
            salvarSessaoEstudo,
            editarSessao,
            excluirSessao,
            excluirTodasSessoes,

            // Verticalizado e Trilha de Estudos
            verticalizadoAberto,
            toggleVerticalizado,
            filtroVerticalizado,
            ordenacaoVerticalizado,
            setFiltroVerticalizado,
            setOrdenacaoVerticalizado,
            getTopicosFiltradosEOrdenados,
            toggleMaisCobrado,
            alterarPrioridadeTopico,
            toggleConcluidoTopico,
            iniciarEstudoDoTopico,
            onDisciplinaSessaoChange,
            getTopicoRowClass,
            badgePrioridadeSelectClass,
            getProximoTopicoTrilha,
            proximoTopicoBlocoAtual,
            abrirDashboard,
            abaDashboardModo,
            mudarAbaDashboardModo,
            buscaDiscDashboardGlobal,
            ordemDiscDashboardGlobal,
            disciplinasTotalizadorGlobal,
            totaisDisciplinasGlobal,
            calendarioAnualData,
            carregandoCalendarioAnual,
            filtroPrepCalendarioAnual,
            diaHoverCalendarioAnual,
            carregarCalendarioAnual,
            diaTemEstudoFiltrado,
            estiloCelulaDiaAnual,
            tooltipDiaAnual,
            carregarEditalVerticalizado,
            analisandoTrilhaIA,
            modalProgressoTrilhaAberto,
            progressoTrilhaIA,
            etapaTrilhaIA,
            tempoDecorridoTrilhaIA,
            mostrarResumoTrilhaIA,
            toggleResumoTrilhaIA,
            analisarTrilhaVerticalizadoIA,

            // Formatadores e Estatísticas
            formatarTempoTimer,
            formatarHorasDecimais,
            formatarData,
            formatarDataCurta,
            formatarTituloTopico,
            formatarPercentualBR,
            badgeTaxaAcertoBg,
            badgeSaudeAcerto,
            badgeProgressoVisto,
            badgeTextTaxa,
            getAproveitamentoClasses,
            getNomeDisciplina,
            getNomeTopico,
            getEstatisticasDisciplina,
            getEstatisticasEdital,
            getTempoEstudadoCicloAtual,
            getTempoTotalCicloAtual,
            saudeCicloGeral,
            sequenciaDiasEstudados,
            estimativaConclusaoVolta,
            custoOportunidadeBlocoAtual,
            getTotaisMatrizSemanal,
            getRankingDisciplinas,
            getDataHojeLocal,

            // Resultados, Provas Avulsas e Raio-X
            resultadoAtual,
            formResultado,
            resultadosAvulsos,
            formAvulso,
            avulsoSelecionado,
            idEmEdicaoAvulso,
            editandoCiclo,
            disciplinasEncerramento,
            totaisEncerramento,
            insightsRaioX,
            rankingRevisoes,
            rankingNotasProva,
            resumoRendimentoBruto,
            simuladorModoPenalidade,
            simulacaoAjustes,
            simuladorRaioX,
            aplicarPlanoSimulacao,
            ajustarErroSimulacao,
            resetarSimulacao,
            corFaixaRendimento,
            quadrantesRaioX,
            resumoProvasAvulsas,
            resultadosEncerrados,
            abrirResultados,
            carregarResultados,
            salvarResultado,
            salvarResultadoAvulso,
            editarResultadoAvulso,
            cancelarEdicaoAvulso,
            deletarResultadoAvulso,
            abrirModalDetalhesAvulso,
            fecharModalDetalhesAvulso,
            mudarAbaHistorico,
            prepararFormEncerramento,
            encerrarPreparacaoAvulsa,
            encerrarCicloOficial,
            visualizarDashboardEncerrado,
            carregarResultadosEncerrados,
            deletarCicloEncerrado,
            editarCicloEncerrado,
            renderGraficosAvulsos,
            renderizarGraficosResultados,
            exportarPDF,
            calcularPercentualTotal,
            calcularPercentualRendimento,
            calcularPercentualCorte,
            calcularRendimentoRaioX,
            calcularCorteRaioX,
            calcularComparativoInfo,

            // Tema e Navegação Moderna
            tema,
            alternarTema,
            sidebarMobileAberta,
            navegarPara,

            // Painel da Prova Alvo (Teste Local)
            dadosProva,
            modalConfigProvaAberto,
            modalAlertaMarcoAberto,
            formConfigProva,
            abrirModalConfigProva,
            salvarDadosProva,
            restaurarDadosProvaPadrao,
            abrirAlertaMarco,
            fecharAlertaMarco,
            definirDataProvaAtalho,
            resetarMarcosAlertados,
            diasAteProva,
            dataProvaFormatada,
            comparativoCorte,
            zonaProva,
            marcoAlerta,

            // Insights de IA (Coach de Concursos)
            modalInsightsIAAberto,
            carregandoInsightsIA,
            insightsIA,
            abrirModalInsightsIA,
            carregarInsightsIA,
            statusChaveGemini,
            mostrarConfigChaveIA,
            chaveGeminiInput,
            salvandoChaveIA,
            salvarChaveGemini,
            verificarStatusChaveIA,
            formatarTextoIA,

            // Integração TEC Concursos
            modalVinculoTecAberto,
            carregandoModalTec,
            sincronizandoTec,
            topicoEmVinculacaoTec,
            vinculoTecAtualModal,
            sugestoesTecModal,
            sugestoesSelecionadasTec,
            estaSelecionadoTec,
            toggleSelecaoSugestaoTec,
            vincularSelecionadosTec,
            removerAssuntoEspecificoTec,
            gerarUrlFiltroOrbisTec,
            resultadosArvoreTecModal,
            materiasTecLista,
            buscaArvoreTecQuery,
            filtroMateriaTecId,
            obterUrlTecTopico,
            obterUrlCadernoTecTopico,
            obterLabelTipoVinculoTec,
            abrirModalVinculoTec,
            fecharModalVinculoTec,
            statusSessaoTec,
            gerandoCadernoTec,
            autenticandoTec,
            inputCadernoManual,
            salvandoCadernoManual,
            inputTeoriaCustom,
            salvandoTeoriaCustom,
            salvarLinkTeoriaCustom,
            removerLinkTeoriaCustom,
            associarCadernoManualTec,
            desvincularCadernoManualTec,
            copiarTextoTec,
            buscarNaArvoreTecModal,
            fixarVinculoManualTec,
            removerVinculoManualTec,
            sincronizarEMapearTec,

            // Mapa da Aprovação (Predição Estatística & Gestão Temporal)
            mapaAprovacaoData,
            carregandoMapaAprovacao,
            analisandoMapaIA,
            salvandoMapaConfig,
            mostrarPainelIAMapa,
            subAbaMapa,
            subAbaTemporal,
            disciplinaSelecionadaMapaId,
            filtroTopicosMapa,
            disciplinaPrioridadeSelecionadaId,
            filtroClassificacaoPrioridade,
            formMapaConfig,
            disciplinaSelecionadaMapa,
            topicosFiltradosDisciplinaMapa,
            rankingPrioridadesFiltrado,
            disciplinaPrioridadeSelecionada,
            selecionarDisciplinaPrioridade,
            abaSimuladorProb,
            cenarioSimuladorOverrides,
            cenarioSimuladoResultado,
            simulandoCenarioMC,
            simuladorAtivo,
            executarSimulacaoCenario,
            restaurarDadosReaisSimulador,
            aplicarCenarioRecuperacaoPrioridades,
            abaPlanoAdaptativo,
            filtroDiaSemanaPlano,
            processandoPlanoAdaptativo,
            tarefaEmRegistroExecucao,
            formExecucaoTarefa,
            formDisponibilidadeAdaptativa,
            tarefasSemanaFiltradas,
            alternarStatusTarefaAdaptativa,
            abrirRegistroDesempenhoTarefa,
            confirmarRegistroDesempenhoTarefa,
            executarReplanejamentoAutomatico,
            alternarDiaDisponivelAdaptativo,
            salvarDisponibilidadeAdaptativa,
            calcularRepresentatividadePreview,
            carregarMapaAprovacao,
            abrirMapaAprovacao,
            abrirGestaoTemporal,
            mudarSubAbaMapa,
            MudarSubAbaMapa,
            selecionarDisciplinaProjeto,
            alternarConcluidoTopicoNoMapa,
            salvarConfiguracaoMapaAprovacao,
            aplicarBenchmarkCorteIA,
            analisarMapaComIA,
            renderGraficosMapaAprovacao,

            // Roteiro de Estudo (Agenda do Dia, Semana, Mês, Até a Prova & Projeções)
            roteiroEstudoData,
            carregandoRoteiroEstudo,
            salvandoParametrosRoteiro,
            simuladorRoteiroExpandido,
            subAbaRoteiro,
            mesCalendarioRoteiroIdx,
            diaCalendarioSelecionado,
            disciplinaRoteiroExpandidaId,
            formParametrosRoteiro,
            mesCalendarioRoteiroAtual,
            carregarRoteiroEstudo,
            abrirRoteiroEstudo,
            recalcularRoteiroEstudo,
            aplicarHorasRapidasRoteiro,
            selecionarDiaCalendarioRoteiro,
            iniciarMissaoRoteiroNoCiclo,

            // Gamificação, Ranks & Medalhas
            gamificacaoData,
            modalGaleriaMedalhasAberto,
            modalCelebracaoMedalhaAberto,
            filaMedalhasParaCelebrar,
            medalhaEmCelebracao,
            filtroCategoriaMedalhas,
            resgatandoDesafioDiario,
            medalhasFiltradasGaleria,
            dispararFogosEConfetesMedalha,
            abrirCelebracaoDeMedalha,
            fecharOuProximaMedalhaCelebracao,
            celebrarMedalhaManual,
            abrirGaleriaMedalhas,
            resgatarDesafioDiarioXP,

            // Central de Revisões & Anki (SM-2 / Ebbinghaus + AnkiConnect)
            revisoesData,
            carregandoRevisoes,
            subAbaRevisoes,
            filtroStatusRevisao,
            mostrarAjudaEbbinghaus,
            filaSequencialAnkiFiltrada,
            carregarCentralRevisoes,
            abrirCentralRevisoes,
            iniciarRevisaoAnkiDoTopico,
            renderGraficosRevisoes,
            ankiConectado,
            ankiCarregando,
            ankiBaralhos,
            ankiFiltroBuscaBaralho,
            baralhosAnkiFiltradosSelect,
            ankiConfig,
            ankiStatsPorBaralho,
            ankiStatsResumo,
            modalEstudoAnkiAberto,
            estudoAnkiContexto,
            modalVinculoAnkiAberto,
            itemEmVinculacaoAnki,
            buscaBaralhoModalAnki,
            ramoFiltroModalAnki,
            ramosRaizAnki,
            sugestoesBaralhoModalAnki,
            baralhosBuscaModalAnki,
            conectarAnkiDesktop,
            carregarEstatisticasBaralhosAnki,
            obterStatsBaralhoAnki,
            salvarVinculoBaralhoAnki,
            abrirModalVinculoAnki,
            fixarVinculoManualBaralhoAnki,
            desvincularBaralhoManualAnki,
            alternarAutoAbrirAnki,
            resolverBaralhoAnki,
            abrirBaralhoNoAnki,
            abrirModalEstudoAnki,
            irParaMapeamentoAnkiDoModal,
            concluirDoModalEstudoAnki,
            modalConfigCicloAberto,
            salvandoConfigCiclo,
            configCicloForm,
            disciplinasDisponiveisEditalAtual,
            previewEsteiraConfigCiclo,
            ajustarQtdRevisoesAnkiConfig,
            moverPosicaoAnkiConfig,
            colocarAnkiNoFinalConfig,
            obterNomeDisciplinaPorId,
            obterParAlternanciaItem,
            abrirModalConfigCiclo,
            moverDisciplinaConfigCiclo,
            disciplinasForaDoCicloConfig,
            incluirDisciplinaConfigCiclo,
            removerDisciplinaConfigCiclo,
            ajustarQuantidadeDisciplinasConfigCiclo,
            adicionarAlternanciaConfigCiclo,
            removerAlternanciaConfigCiclo,
            salvarConfiguracaoCiclo,

            // Histórico de Preparações (Global)
            historicoPreparacoesData,
            carregandoHistoricoPreparacoes,
            filtroStatusHistoricoPrep,
            ordenacaoHistoricoPrep,
            buscaDisciplinaHistorico,
            filtroDesempenhoDiscHistorico,
            preparacoesHistoricoFiltradas,
            disciplinasHistoricoFiltradas,
            formatarDataBR,
            carregarHistoricoPreparacoes,
            abrirHistoricoPreparacoes,
            renderGraficosHistoricoPreparacoes
        };
    }
});

app.config.errorHandler = (err, instance, info) => {
    console.error('Vue Error:', err, info);
};

app.mount('#app');

const ajustarPosicaoKpiHelp = (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.kpi-help') : null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.classList.toggle('kpi-help-bottom', rect.top < 240);
};
document.addEventListener('pointerenter', ajustarPosicaoKpiHelp, true);
document.addEventListener('focusin', ajustarPosicaoKpiHelp, true);