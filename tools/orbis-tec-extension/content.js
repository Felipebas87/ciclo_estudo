(() => {
  function decodeBase64Utf8(b64) {
    try {
      const normalized = b64.replace(/-/g, "+").replace(/_/g, "/");
      const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
      const binary = atob(normalized + pad);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8").decode(bytes);
    } catch (e) {
      console.error("[ORBIS-TEC] Erro ao decodificar payload base64:", e);
      return null;
    }
  }

  function lerPayloadDaUrl() {
    const hash = window.location.hash || "";
    const match = hash.match(/#\/?orbis=([^&#]+)/);
    if (!match || !match[1]) {
      return null;
    }
    const raw = match[1];
    const jsonStr = decodeBase64Utf8(decodeURIComponent(raw));
    if (!jsonStr) return null;
    try {
      const data = JSON.parse(jsonStr);
      if (data && Array.isArray(data.assuntos) && data.assuntos.length > 0) {
        console.log("[ORBIS-TEC] Payload carregado:", data);
        return data;
      }
      return null;
    } catch (e) {
      console.error("[ORBIS-TEC] JSON inválido no hash:", e);
      return null;
    }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function normalizar(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function termoBuscaCurto(nome) {
    const semPar = (nome || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    if (semPar.length >= 6) return semPar;
    return (nome || "").trim();
  }

  function setNativeInputValue(input, value) {
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a" }));
    input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "a" }));
    // Tenta também acionar AngularJS scope se existir na página
    try {
      if (window.angular) {
        const ngEl = window.angular.element(input);
        ngEl.triggerHandler("input");
        ngEl.triggerHandler("change");
      }
    } catch (_) {}
  }

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  }

  function findDeepestByText(targetText, exact = false, onlyOutsidePanel = true) {
    const target = normalizar(targetText);
    const all = Array.from(document.querySelectorAll("a, button, span, label, li, div, p")).filter((el) => {
      if (!isVisible(el)) return false;
      if (onlyOutsidePanel && el.closest("#orbis-tec-panel")) return false;
      const txt = normalizar(el.innerText || el.textContent);
      if (!txt) return false;
      return exact ? txt === target : txt.includes(target);
    });
    if (all.length === 0) return null;
    // Prefere o elemento com menor texto (mais específico / mais interno)
    all.sort((a, b) => {
      const lenA = (a.innerText || a.textContent || "").length;
      const lenB = (b.innerText || b.textContent || "").length;
      if (lenA !== lenB) return lenA - lenB;
      return b.querySelectorAll("*").length === 0 ? -1 : 1;
    });
    // Se o mais específico estiver dentro de um <a> ou <button>, prioriza o clicável
    const chosen = all[0];
    return chosen.closest("a, button") || chosen;
  }

  function descartarCookies() {
    try {
      if (typeof window.tecCookieAceitar === "function") {
        window.tecCookieAceitar(true, true);
      }
    } catch (_) {}
    const btn = findDeepestByText("aceitar todos") || findDeepestByText("somente essenciais");
    if (btn) btn.click();
  }

  function localizarInputNomeCaderno() {
    const candidates = Array.from(document.querySelectorAll("input[type='text'], input:not([type])")).filter(
      (el) => isVisible(el) && !el.closest("#orbis-tec-panel")
    );
    for (const el of candidates) {
      const ph = normalizar(el.getAttribute("placeholder") || "");
      const name = normalizar(el.getAttribute("name") || "");
      const id = normalizar(el.getAttribute("id") || "");
      const val = normalizar(el.value || "");
      if (name === "nome" || id === "nome" || ph.includes("nome do caderno") || val === "caderno de estudo") {
        return el;
      }
    }
    return null;
  }

  function localizarInputBusca() {
    const inputNome = localizarInputNomeCaderno();
    const nomeTop = inputNome ? inputNome.getBoundingClientRect().top : Infinity;

    const candidates = Array.from(
      document.querySelectorAll("input[type='text'], input[type='search'], input:not([type])")
    ).filter((el) => {
      if (!isVisible(el)) return false;
      if (el.closest("#orbis-tec-panel")) return false;
      if (el === inputNome) return false;
      const ph = normalizar(el.getAttribute("placeholder") || "");
      const name = normalizar(el.getAttribute("name") || "");
      const id = normalizar(el.getAttribute("id") || "");
      if (ph.includes("nome do caderno") || name.includes("caderno") || id.includes("caderno")) return false;
      // Ignora inputs do header no topo da página
      const rect = el.getBoundingClientRect();
      if (rect.top < 80) return false;
      // Ignora inputs abaixo do campo "Nome do caderno"
      if (rect.top >= nomeTop - 10) return false;
      return true;
    });

    if (candidates.length > 0) {
      // Prefere o que tem placeholder de busca/pesquisa
      const comPh = candidates.find((el) => {
        const ph = normalizar(el.getAttribute("placeholder") || "");
        return ph.includes("pesquisar") || ph.includes("buscar") || ph.includes("filtrar") || ph.includes("digite") || ph.includes("assunto") || ph.includes("banca");
      });
      return comPh || candidates[0];
    }
    return null;
  }

  async function garantirAba(nomeAba) {
    const tab = findDeepestByText(nomeAba, true);
    if (tab) {
      tab.click();
      await sleep(500);
      return true;
    }
    return false;
  }

  async function garantirModoPesquisarPorNome() {
    let input = localizarInputBusca();
    if (input) {
      console.log("[ORBIS-TEC] Campo de busca já visível:", input);
      return input;
    }

    const toggleEl = findDeepestByText("pesquisar por nome", false);
    console.log("[ORBIS-TEC] Botão 'Pesquisar por nome' encontrado:", toggleEl);

    if (toggleEl) {
      // Clica no elemento, no pai e em possível ícone irmão
      toggleEl.click();
      await sleep(400);
      input = localizarInputBusca();
      if (input) return input;

      // Tenta também o <span>/<a>/<i> dentro ou no pai direto
      if (toggleEl.parentElement) {
        const clickables = Array.from(toggleEl.parentElement.querySelectorAll("a, button, i, span")).filter(isVisible);
        for (const c of clickables) {
          c.click();
          await sleep(300);
          input = localizarInputBusca();
          if (input) return input;
        }
      }
    }

    // Espera mais um pouco caso exista animação/requisição
    for (let t = 0; t < 6; t++) {
      await sleep(250);
      input = localizarInputBusca();
      if (input) return input;
    }
    console.warn("[ORBIS-TEC] Não encontrou input de busca após clicar em 'Pesquisar por nome'.");
    return null;
  }

  function lerContadorFiltrosAtivos() {
    const els = Array.from(document.querySelectorAll("div, span, p, h3, h4, label")).filter(
      (el) => !el.closest("#orbis-tec-panel") && isVisible(el)
    );
    for (const el of els) {
      const txt = (el.innerText || el.textContent || "").trim();
      const m = txt.match(/Filtros\s+ativos\s*:\s*(\d+)/i);
      if (m) return parseInt(m[1], 10);
    }
    return null;
  }

  function dispararCliqueReal(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (_) {}
    // IMPORTANTE: apenas UM clique! Disparar dispatchEvent('click') + el.click()
    // fazia toggle: o 1º clique adicionava e o 2º clique removia de volta!
    if (typeof el.click === "function") {
      el.click();
    } else {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    }
  }

  async function clicarElementoDeAdicao(itemEl) {
    const li = itemEl.closest("li.arvore-item") || itemEl;
    const antes = lerContadorFiltrosAtivos();
    console.log("[ORBIS-TEC] Tentando adicionar item:", li.getAttribute("title") || li.innerText, "| Filtros ativos antes:", antes);

    // Se já está selecionado na árvore do TEC, não clica para não desmarcar!
    if (li.classList && li.classList.contains("arvore-item-selecionado")) {
      console.log("[ORBIS-TEC] Item já estava selecionado!");
      return true;
    }

    // No componente árvore do TEC (AngularJS), o clique deve ir em UM alvo limpo:
    // 1. span.arvore-item-nome (nome do assunto/banca)
    // 2. span.arvore-item-icone (seta verde / ícone)
    // 3. li.arvore-item
    const alvos = [
      li.querySelector("span.arvore-item-nome"),
      li.querySelector("span.arvore-item-icone-nome-wrap"),
      li.querySelector("span.arvore-item-icone"),
      li,
    ].filter((el) => el && isVisible(el));

    const vistos = [];
    for (const alvo of alvos) {
      if (vistos.includes(alvo)) continue;
      vistos.push(alvo);

      dispararCliqueReal(alvo);
      await sleep(450);

      const depois = lerContadorFiltrosAtivos();
      const marcado = li.classList && li.classList.contains("arvore-item-selecionado");
      console.log("[ORBIS-TEC] Após clique único em", alvo.tagName, alvo.className, "| Filtros ativos:", depois, "| selecionado:", marcado);

      if (marcado || (antes !== null && depois !== null && depois > antes)) {
        return true;
      }
    }

    return false;
  }

  async function selecionarItemResultado(termoAlvo) {
    const normAlvo = normalizar(termoAlvo);
    const normCurto = normalizar(termoBuscaCurto(termoAlvo));
    const inputNome = localizarInputNomeCaderno();
    const nomeTop = inputNome ? inputNome.getBoundingClientRect().top : Infinity;

    // 1. Prioriza diretamente as linhas oficiais da árvore do TEC: li.arvore-item
    const arvoreItems = Array.from(document.querySelectorAll("li.arvore-item")).filter((el) => {
      if (!isVisible(el)) return false;
      const rect = el.getBoundingClientRect();
      if (rect.top < 120 || rect.top > nomeTop) return false;
      if (rect.left > window.innerWidth * 0.55) return false;
      return true;
    });

    const candidatos = [];
    for (const el of arvoreItems) {
      const nomeSpan = el.querySelector("span.arvore-item-nome");
      const txt = normalizar(nomeSpan ? (nomeSpan.innerText || nomeSpan.textContent) : (el.innerText || el.textContent));
      if (!txt) continue;
      if (txt === normAlvo) {
        candidatos.push({ el, score: 3, len: txt.length });
      } else if (normAlvo.length >= 6 && txt.includes(normAlvo)) {
        candidatos.push({ el, score: 2, len: txt.length });
      } else if (normCurto.length >= 5 && txt.includes(normCurto)) {
        candidatos.push({ el, score: 1, len: txt.length });
      }
    }

    if (candidatos.length === 0) {
      console.warn("[ORBIS-TEC] Nenhum li.arvore-item encontrado para:", termoAlvo, "| Total visíveis:", arvoreItems.length);
      return false;
    }

    candidatos.sort((a, b) => b.score - a.score || a.len - b.len);
    const alvo = candidatos[0].el;
    console.log("[ORBIS-TEC] Selecionando li.arvore-item:", alvo.getAttribute("title") || alvo.innerText, alvo);
    return await clicarElementoDeAdicao(alvo);
  }

  function criarPainel() {
    const antigo = document.getElementById("orbis-tec-panel");
    if (antigo) antigo.remove();

    const panel = document.createElement("div");
    panel.id = "orbis-tec-panel";
    panel.style.cssText = [
      "position: fixed",
      "right: 18px",
      "bottom: 18px",
      "width: 340px",
      "max-height: 70vh",
      "overflow-y: auto",
      "z-index: 2147483647",
      "background: #0f172a",
      "color: #f8fafc",
      "border: 1px solid #334155",
      "border-radius: 14px",
      "box-shadow: 0 20px 45px rgba(0,0,0,0.45)",
      "font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      "font-size: 12px",
      "padding: 12px 14px"
    ].join(";");

    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <div style="font-weight:800;font-size:13px;color:#60a5fa;">ORBIS → Auto-Filtro TEC</div>
        <button id="orbis-tec-close" style="background:#1e293b;color:#cbd5e1;border:none;border-radius:6px;padding:2px 8px;cursor:pointer;font-weight:700;">✕</button>
      </div>
      <div id="orbis-tec-status" style="color:#cbd5e1;margin-bottom:8px;">Preparando filtros...</div>
      <div id="orbis-tec-list" style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;"></div>
      <div style="display:flex;gap:6px;">
        <button id="orbis-tec-run" style="flex:1;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:7px 10px;font-weight:700;cursor:pointer;">Aplicar novamente</button>
      </div>
    `;

    document.body.appendChild(panel);
    panel.querySelector("#orbis-tec-close").addEventListener("click", () => panel.remove());
    return panel;
  }

  function renderLista(panel, itensStatus) {
    const list = panel.querySelector("#orbis-tec-list");
    list.innerHTML = "";
    for (const item of itensStatus) {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;background:#1e293b;padding:5px 8px;border-radius:7px;";
      const icon = item.ok === true ? "✅" : item.ok === false ? "⚠️" : "⏳";
      const label = document.createElement("span");
      label.textContent = `${icon} ${item.nome}`;
      label.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;";
      row.appendChild(label);

      const copyBtn = document.createElement("button");
      copyBtn.textContent = "Copiar";
      copyBtn.style.cssText = "background:#334155;color:#e2e8f0;border:none;border-radius:5px;padding:2px 6px;font-size:10px;cursor:pointer;flex-shrink:0;";
      copyBtn.addEventListener("click", () => {
        navigator.clipboard?.writeText(item.nome);
        copyBtn.textContent = "OK!";
        setTimeout(() => (copyBtn.textContent = "Copiar"), 1200);
      });
      row.appendChild(copyBtn);
      list.appendChild(row);
    }
  }

  function localizarSelectPastaDestino() {
    const selects = Array.from(document.querySelectorAll("select")).filter(
      (el) => isVisible(el) && !el.closest("#orbis-tec-panel")
    );
    if (selects.length === 0) return null;
    const inputNome = localizarInputNomeCaderno();
    if (inputNome) {
      const nomeTop = inputNome.getBoundingClientRect().top;
      const perto = selects.find((s) => Math.abs(s.getBoundingClientRect().top - nomeTop) < 80);
      if (perto) return perto;
    }
    return selects[0];
  }

  function normalizarPasta(str) {
    return normalizar(str).replace(/[-–—_/]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function selecionarOpcaoPorNome(select, nomePasta) {
    const alvoNorm = normalizarPasta(nomePasta);
    if (!alvoNorm) return null;
    const options = Array.from(select.options || []);

    // 1. Match exato
    let escolhida = options.find((opt) => normalizarPasta(opt.text) === alvoNorm);
    // 2. Opção contém o nome
    if (!escolhida) {
      escolhida = options.find((opt) => normalizarPasta(opt.text).includes(alvoNorm));
    }
    // 3. Nome contém a opção
    if (!escolhida) {
      escolhida = options.find((opt) => {
        const t = normalizarPasta(opt.text);
        return t.length >= 4 && alvoNorm.includes(t);
      });
    }
    // 4. Todas as palavras significativas (len >= 2) do alvo aparecem na opção
    if (!escolhida) {
      const palavras = alvoNorm.split(" ").filter((p) => p.length >= 2);
      if (palavras.length >= 2) {
        escolhida = options.find((opt) => {
          const t = normalizarPasta(opt.text);
          return palavras.every((p) => t.includes(p));
        });
      }
    }
    return escolhida || null;
  }

  function selecionarPastaDestino(nomeDisciplina, nomePreparacao) {
    const select = localizarSelectPastaDestino();
    if (!select) return { ok: false, motivo: "Campo 'Pasta de destino' não encontrado." };
    const options = Array.from(select.options || []);
    if (options.length === 0) return { ok: false, motivo: "Nenhuma pasta disponível no TEC." };

    let escolhida = null;
    // Prioridade 1: pasta com o nome da disciplina (ex.: Microeconomia / ECONOMIA)
    if (nomeDisciplina) {
      escolhida = selecionarOpcaoPorNome(select, nomeDisciplina);
    }
    // Prioridade 2: pasta padrão com o nome da preparação ativa (ex.: Pré-edital SEFAZ BA)
    if (!escolhida && nomePreparacao) {
      escolhida = selecionarOpcaoPorNome(select, nomePreparacao);
    }

    if (!escolhida) {
      const tentados = [nomeDisciplina, nomePreparacao].filter(Boolean).join('" ou "');
      return { ok: false, motivo: `Pasta "${tentados}" não encontrada no TEC.` };
    }

    select.value = escolhida.value;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    try {
      if (window.angular) {
        const ngEl = window.angular.element(select);
        ngEl.triggerHandler("change");
      }
    } catch (_) {}

    console.log("[ORBIS-TEC] Pasta de destino selecionada:", escolhida.text);
    return { ok: true, texto: escolhida.text };
  }

  function localizarBotaoGerarCaderno() {
    const btns = Array.from(document.querySelectorAll("button, input[type='submit'], input[type='button'], a")).filter(
      (el) => isVisible(el) && !el.closest("#orbis-tec-panel")
    );
    for (const el of btns) {
      const txt = normalizar(el.innerText || el.value || el.textContent || "");
      if (txt === "gerar caderno" || txt.includes("gerar caderno")) {
        return el;
      }
    }
    return null;
  }

  async function executarAutoFiltro(payload, panel) {
    const statusEl = panel.querySelector("#orbis-tec-status");
    const itensStatus = payload.assuntos.map((a) => ({ nome: a.nome, ok: null }));
    renderLista(panel, itensStatus);

    descartarCookies();
    await sleep(300);

    // 1. Preenche nome do caderno (título do tópico)
    if (payload.nome_caderno) {
      const inputNome = localizarInputNomeCaderno();
      if (inputNome) {
        setNativeInputValue(inputNome, payload.nome_caderno.slice(0, 100));
      }
    }

    // 2. Seleciona pasta de destino (disciplina -> fallback: preparação ativa)
    let pastaResult = { ok: false, motivo: "Sem pasta informada." };
    if (payload.pasta_destino || payload.pasta_fallback) {
      const alvoTxt = payload.pasta_destino || payload.pasta_fallback;
      statusEl.textContent = `Procurando pasta "${alvoTxt}"...`;
      pastaResult = selecionarPastaDestino(payload.pasta_destino, payload.pasta_fallback);
    }

    // 3. Vai para Matéria e assunto -> Pesquisar por nome
    statusEl.textContent = "Abrindo busca de assuntos...";
    await garantirAba("materia e assunto");
    const inputBuscaAssunto = await garantirModoPesquisarPorNome();

    let marcados = 0;
    if (!inputBuscaAssunto) {
      statusEl.textContent = "Não consegui abrir o campo 'Pesquisar por nome'. Clique manualmente em 'Pesquisar por nome' e depois em 'Aplicar novamente'.";
      for (let i = 0; i < itensStatus.length; i++) itensStatus[i].ok = false;
      renderLista(panel, itensStatus);
      return;
    }

    for (let i = 0; i < payload.assuntos.length; i++) {
      const ass = payload.assuntos[i];
      statusEl.textContent = `Marcando assunto ${i + 1}/${payload.assuntos.length}...`;

      const inputBusca = localizarInputBusca() || inputBuscaAssunto;
      const termo = termoBuscaCurto(ass.nome);
      setNativeInputValue(inputBusca, termo);
      await sleep(1200);

      let ok = await selecionarItemResultado(ass.nome);
      if (!ok && termo.split(" ").length > 3) {
        const curto3 = termo.split(" ").slice(0, 3).join(" ");
        setNativeInputValue(inputBusca, curto3);
        await sleep(1200);
        ok = await selecionarItemResultado(ass.nome);
      }

      itensStatus[i].ok = ok;
      if (ok) marcados++;
      renderLista(panel, itensStatus);
      await sleep(400);
    }

    // 4. Seleciona banca
    let bancaOk = !payload.banca;
    if (payload.banca) {
      statusEl.textContent = `Selecionando banca (${payload.banca})...`;
      await garantirAba("banca");
      const inputBanca = await garantirModoPesquisarPorNome();
      if (inputBanca) {
        setNativeInputValue(inputBanca, payload.banca);
        await sleep(1000);
        bancaOk = await selecionarItemResultado(payload.banca);
      }
    }

    // 5. Reconfirma pasta de destino antes de gerar (caso AngularJS tenha recriado o select)
    if ((payload.pasta_destino || payload.pasta_fallback) && !pastaResult.ok) {
      pastaResult = selecionarPastaDestino(payload.pasta_destino, payload.pasta_fallback);
    }

    // 6. Se todos os assuntos + banca + pasta destino foram selecionados, clica em GERAR CADERNO automaticamente
    if (marcados === payload.assuntos.length && bancaOk && pastaResult.ok) {
      const btnGerar = localizarBotaoGerarCaderno();
      if (btnGerar) {
        statusEl.textContent = `Tudo pronto (${marcados}/${payload.assuntos.length} + ${payload.banca} + pasta "${pastaResult.texto}"). Gerando caderno...`;
        await sleep(800);
        dispararCliqueReal(btnGerar);
        return;
      }
    }

    const avisoPasta = (payload.pasta_destino || payload.pasta_fallback)
      ? (pastaResult.ok ? `Pasta "${pastaResult.texto}" selecionada.` : `⚠️ ${pastaResult.motivo} Selecione/crie a pasta e clique em GERAR CADERNO.`)
      : "Escolha a pasta de destino e clique em GERAR CADERNO.";
    const avisoBanca = payload.banca && !bancaOk ? ` ⚠️ Banca "${payload.banca}" não confirmada.` : "";

    statusEl.textContent = `Concluído: ${marcados}/${payload.assuntos.length} assunto(s). ${avisoPasta}${avisoBanca}`;
  }

  function obterIdCadernoDaUrl() {
    const m = (window.location.pathname || "").match(/\/questoes\/cadernos\/(\d+)/);
    return m ? m[1] : null;
  }

  function mostrarSucessoCaderno(cadernoId, panel) {
    const statusEl = panel.querySelector("#orbis-tec-status");
    const listEl = panel.querySelector("#orbis-tec-list");
    const runBtn = panel.querySelector("#orbis-tec-run");
    const urlLimpa = `${window.location.origin}/questoes/cadernos/${cadernoId}`;
    statusEl.innerHTML = `<span style="color:#4ade80;font-weight:700;">✅ Caderno #${cadernoId} criado com sucesso!</span>`;
    listEl.innerHTML = `
      <div style="background:#1e293b;padding:7px 9px;border-radius:8px;color:#e2e8f0;word-break:break-all;">
        ID: <strong>${cadernoId}</strong>
      </div>
    `;
    runBtn.textContent = "Copiar link do caderno";
    runBtn.style.background = "#16a34a";
    runBtn.onclick = () => {
      navigator.clipboard?.writeText(urlLimpa);
      runBtn.textContent = "Link copiado! ✓";
      setTimeout(() => (runBtn.textContent = "Copiar link do caderno"), 1800);
    };
  }

  async function init() {
    const payload = lerPayloadDaUrl();
    if (!payload) return;

    const panel = criarPainel();

    // Se o TEC já redirecionou para o caderno gerado, não executa o filtro novamente!
    const cadernoId = obterIdCadernoDaUrl();
    if (cadernoId) {
      mostrarSucessoCaderno(cadernoId, panel);
      return;
    }

    panel.querySelector("#orbis-tec-run").addEventListener("click", () => {
      executarAutoFiltro(payload, panel);
    });

    await sleep(1500);
    const cadernoIdApos = obterIdCadernoDaUrl();
    if (cadernoIdApos) {
      mostrarSucessoCaderno(cadernoIdApos, panel);
      return;
    }
    await executarAutoFiltro(payload, panel);
  }

  init();
})();
