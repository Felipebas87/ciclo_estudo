import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from app.config import hoje_br
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, selectinload

from app.models.disciplina import Disciplina
from app.models.edital import Edital
from app.models.resultado import ResultadoConcurso
from app.models.sessao import SessaoEstudo


MESES_PT = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez",
]
DIAS_SEMANA_PT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]


def _normalizar_nome_disciplina(nome: str) -> str:
    texto = " ".join((nome or "").strip().lower().split())
    sem_acento = "".join(
        ch for ch in unicodedata.normalize("NFKD", texto)
        if not unicodedata.combining(ch)
    )
    return sem_acento


def _classificar_desempenho(aproveitamento: float, total_questoes: int) -> str:
    if total_questoes <= 0:
        return "Sem Questões"
    if aproveitamento >= 80.0:
        return "Excelente"
    if aproveitamento >= 70.0:
        return "Bom"
    if aproveitamento >= 60.0:
        return "Atenção"
    return "Crítico"


def _calcular_streaks(datas_estudo: List[date], hoje: Optional[date] = None) -> Dict[str, int]:
    if not datas_estudo:
        return {"streak_atual": 0, "maior_streak": 0}

    datas_unicas = sorted(set(datas_estudo))
    hoje_ref = hoje or hoje_br()

    maior_streak = 1
    run = 1
    for idx in range(1, len(datas_unicas)):
        if (datas_unicas[idx] - datas_unicas[idx - 1]).days == 1:
            run += 1
            if run > maior_streak:
                maior_streak = run
        else:
            run = 1

    # Streak atual: conta para trás a partir de hoje (ou ontem, se ainda não estudou hoje)
    datas_set = set(datas_unicas)
    if hoje_ref in datas_set:
        cursor = hoje_ref
    elif (hoje_ref - timedelta(days=1)) in datas_set:
        cursor = hoje_ref - timedelta(days=1)
    else:
        cursor = None

    streak_atual = 0
    while cursor is not None and cursor in datas_set:
        streak_atual += 1
        cursor -= timedelta(days=1)

    return {
        "streak_atual": streak_atual,
        "maior_streak": maior_streak,
    }


def get_historico_preparacoes_global(
    db: Session,
    hoje: Optional[date] = None,
) -> Dict[str, Any]:
    """
    Consolida estatísticas globais de todas as preparações (editais ativos e encerrados):
    - KPIs globais (horas, dias estudados, sessões, questões, acertos, erros, aproveitamento, streaks, % editais)
    - Comparativo completo por preparação (incluindo % edital visto, melhor/pior disciplina e score)
    - Ranking de melhores preparações e recordes históricos
    - Análise global consolidada de melhores e piores disciplinas
    - Evolução mensal global e rendimento por dia da semana
    """
    editais = (
        db.query(Edital)
        .options(
            selectinload(Edital.disciplinas).selectinload(Disciplina.topicos),
            selectinload(Edital.resultado),
        )
        .order_by(Edital.data_criacao.desc(), Edital.id.desc())
        .all()
    )

    sessoes = db.query(SessaoEstudo).order_by(SessaoEstudo.data.asc()).all()

    # Mapear disciplina_id -> (edital, disciplina)
    disc_para_edital: Dict[int, Edital] = {}
    disc_por_id: Dict[int, Disciplina] = {}
    for ed in editais:
        for d in ed.disciplinas:
            disc_para_edital[d.id] = ed
            disc_por_id[d.id] = d

    # Agrupar sessões por edital e por disciplina
    sessoes_por_edital: Dict[int, List[SessaoEstudo]] = defaultdict(list)
    sessoes_por_disciplina: Dict[int, List[SessaoEstudo]] = defaultdict(list)
    for s in sessoes:
        sessoes_por_disciplina[s.disciplina_id].append(s)
        ed = disc_para_edital.get(s.disciplina_id)
        if ed is not None:
            sessoes_por_edital[ed.id].append(s)

    # ------------------------------------------------------------------
    # 1. Métricas Globais
    # ------------------------------------------------------------------
    minutos_totais = sum((s.tempo_estudado_minutos or 0) for s in sessoes)
    horas_totais = round(minutos_totais / 60.0, 1)
    total_sessoes = len(sessoes)
    total_questoes = sum((s.qtd_questoes_total or 0) for s in sessoes)
    total_acertos = sum((s.qtd_acertos or 0) for s in sessoes)
    total_erros = sum(
        (s.qtd_erros if s.qtd_erros is not None else max(0, (s.qtd_questoes_total or 0) - (s.qtd_acertos or 0)))
        for s in sessoes
    )
    aproveitamento_global = round((total_acertos / total_questoes * 100.0), 1) if total_questoes > 0 else 0.0

    datas_globais = [s.data for s in sessoes if s.data is not None]
    datas_unicas_globais = sorted(set(datas_globais))
    dias_estudados_unicos = len(datas_unicas_globais)
    streaks = _calcular_streaks(datas_globais, hoje=hoje)

    media_horas_dia = round(horas_totais / dias_estudados_unicos, 2) if dias_estudados_unicos > 0 else 0.0
    media_questoes_dia = round(total_questoes / dias_estudados_unicos, 1) if dias_estudados_unicos > 0 else 0.0
    media_min_sessao = round(minutos_totais / total_sessoes, 1) if total_sessoes > 0 else 0.0

    # ------------------------------------------------------------------
    # 2. Detalhamento por Preparação + Acumulação Global de Disciplinas
    # ------------------------------------------------------------------
    preparacoes_raw: List[Dict[str, Any]] = []
    disc_global_acc: Dict[str, Dict[str, Any]] = {}

    total_topicos_globais = 0
    topicos_concluidos_globais = 0
    percentuais_edital_com_topicos: List[float] = []
    total_aprovacoes = 0

    for ed in editais:
        s_ed = sessoes_por_edital.get(ed.id, [])
        ed_min = sum((s.tempo_estudado_minutos or 0) for s in s_ed)
        ed_horas = round(ed_min / 60.0, 1)
        ed_sessoes = len(s_ed)
        ed_questoes = sum((s.qtd_questoes_total or 0) for s in s_ed)
        ed_acertos = sum((s.qtd_acertos or 0) for s in s_ed)
        ed_erros = sum(
            (s.qtd_erros if s.qtd_erros is not None else max(0, (s.qtd_questoes_total or 0) - (s.qtd_acertos or 0)))
            for s in s_ed
        )
        ed_aprov = round((ed_acertos / ed_questoes * 100.0), 1) if ed_questoes > 0 else 0.0

        ed_datas = sorted({s.data for s in s_ed if s.data is not None})
        ed_dias = len(ed_datas)
        ed_media_horas_dia = round(ed_horas / ed_dias, 2) if ed_dias > 0 else 0.0

        # Disciplinas reais (exclui REVISAO_ANKI)
        discs_reais = [d for d in ed.disciplinas if d.categoria != "REVISAO_ANKI"]
        ed_total_topicos = 0
        ed_topicos_concluidos = 0
        discs_com_questoes_ed: List[Dict[str, Any]] = []

        for d in discs_reais:
            d_topicos = d.topicos or []
            d_tot_t = len(d_topicos)
            s_d = sessoes_por_disciplina.get(d.id, [])
            topicos_estudados_d = {s.topico_id for s in s_d if s.topico_id is not None}
            d_conc_t = sum(1 for t in d_topicos if t.concluido or (t.id in topicos_estudados_d))
            ed_total_topicos += d_tot_t
            ed_topicos_concluidos += d_conc_t

            d_min = sum((s.tempo_estudado_minutos or 0) for s in s_d)
            d_q = sum((s.qtd_questoes_total or 0) for s in s_d)
            d_a = sum((s.qtd_acertos or 0) for s in s_d)
            d_e = sum(
                (s.qtd_erros if s.qtd_erros is not None else max(0, (s.qtd_questoes_total or 0) - (s.qtd_acertos or 0)))
                for s in s_d
            )
            d_aprov = round((d_a / d_q * 100.0), 1) if d_q > 0 else 0.0

            if d_q > 0:
                discs_com_questoes_ed.append({
                    "nome": d.nome,
                    "aproveitamento_perc": d_aprov,
                    "total_questoes": d_q,
                    "acertos": d_a,
                })

            # Consolidar na visão global de disciplinas (agrupando por nome normalizado)
            chave_norm = _normalizar_nome_disciplina(d.nome)
            if not chave_norm:
                continue
            if chave_norm not in disc_global_acc:
                disc_global_acc[chave_norm] = {
                    "nome": d.nome.strip(),
                    "preparacoes_set": set(),
                    "minutos": 0,
                    "sessoes": 0,
                    "datas_set": set(),
                    "questoes": 0,
                    "acertos": 0,
                    "erros": 0,
                    "topicos_total": 0,
                    "topicos_concluidos": 0,
                }
            acc = disc_global_acc[chave_norm]
            if acc["nome"].isupper() and not d.nome.strip().isupper():
                acc["nome"] = d.nome.strip()
            acc["preparacoes_set"].add(ed.nome)
            acc["minutos"] += d_min
            acc["sessoes"] += len(s_d)
            for s in s_d:
                if s.data is not None:
                    acc["datas_set"].add(s.data)
            acc["questoes"] += d_q
            acc["acertos"] += d_a
            acc["erros"] += d_e
            acc["topicos_total"] += d_tot_t
            acc["topicos_concluidos"] += d_conc_t

        ed_visto_perc = round((ed_topicos_concluidos / ed_total_topicos * 100.0), 1) if ed_total_topicos > 0 else 0.0

        # Fallback para snapshot do resultado oficial caso o edital encerrado tenha dados consolidados lá
        res_oficial = None
        if ed.resultado is not None:
            r: ResultadoConcurso = ed.resultado
            if (r.resultado_final or "").strip().lower() == "aprovado":
                total_aprovacoes += 1
            res_oficial = {
                "resultado_final": r.resultado_final,
                "nota_final": r.nota_final,
                "nota_corte": r.nota_corte,
                "total_pontos_prova": r.total_pontos_prova,
                "posicao": r.posicao,
                "total_vagas": r.total_vagas,
                "data_encerramento": r.data_encerramento.date().isoformat() if r.data_encerramento else None,
            }
            if ed_total_topicos == 0 and (r.cobertura_edital_perc or 0) > 0:
                ed_visto_perc = round(float(r.cobertura_edital_perc), 1)

        total_topicos_globais += ed_total_topicos
        topicos_concluidos_globais += ed_topicos_concluidos
        if ed_total_topicos > 0 or ed_visto_perc > 0:
            percentuais_edital_com_topicos.append(ed_visto_perc)

        melhor_disc_ed = None
        pior_disc_ed = None
        if discs_com_questoes_ed:
            ordenado_melhor = sorted(
                discs_com_questoes_ed,
                key=lambda x: (x["aproveitamento_perc"], x["total_questoes"]),
                reverse=True,
            )
            ordenado_pior = sorted(
                discs_com_questoes_ed,
                key=lambda x: (x["aproveitamento_perc"], -x["total_questoes"]),
            )
            melhor_disc_ed = ordenado_melhor[0]
            pior_disc_ed = ordenado_pior[0]

        preparacoes_raw.append({
            "edital_id": ed.id,
            "nome": ed.nome,
            "orgao": ed.orgao,
            "cargo": ed.cargo,
            "encerrado": bool(ed.encerrado),
            "status": "Encerrada" if ed.encerrado else "Em Andamento",
            "data_criacao": ed.data_criacao.date().isoformat() if ed.data_criacao else None,
            "primeira_sessao": ed_datas[0].isoformat() if ed_datas else None,
            "ultima_sessao": ed_datas[-1].isoformat() if ed_datas else None,
            "dias_estudados": ed_dias,
            "horas_estudadas": ed_horas,
            "minutos_estudados": ed_min,
            "total_sessoes": ed_sessoes,
            "media_horas_dia": ed_media_horas_dia,
            "total_questoes": ed_questoes,
            "total_acertos": ed_acertos,
            "total_erros": ed_erros,
            "aproveitamento_perc": ed_aprov,
            "total_disciplinas": len(discs_reais),
            "total_topicos": ed_total_topicos,
            "topicos_concluidos": ed_topicos_concluidos,
            "edital_visto_perc": ed_visto_perc,
            "melhor_disciplina": melhor_disc_ed,
            "pior_disciplina": pior_disc_ed,
            "resultado_oficial": res_oficial,
        })

    # Calcular Score Composto de Preparação (0 a 100):
    # 50% Aproveitamento + 30% % Edital Visto + 20% Volume/Constância relativo
    max_horas_prep = max((p["horas_estudadas"] for p in preparacoes_raw), default=0.0)
    max_dias_prep = max((p["dias_estudados"] for p in preparacoes_raw), default=0)

    for p in preparacoes_raw:
        vol_horas = (p["horas_estudadas"] / max_horas_prep * 100.0) if max_horas_prep > 0 else 0.0
        vol_dias = (p["dias_estudados"] / max_dias_prep * 100.0) if max_dias_prep > 0 else 0.0
        constancia_rel = (vol_horas + vol_dias) / 2.0
        score = round(
            (p["aproveitamento_perc"] * 0.50)
            + (p["edital_visto_perc"] * 0.30)
            + (constancia_rel * 0.20),
            1,
        )
        p["score_preparacao"] = score

    ranking_preparacoes = sorted(
        preparacoes_raw,
        key=lambda p: (p["score_preparacao"], p["aproveitamento_perc"], p["edital_visto_perc"], p["horas_estudadas"]),
        reverse=True,
    )

    # Destaques / Recordes entre preparações
    def _pick_top(items: List[Dict[str, Any]], key_fn, require_positive: bool = True) -> Optional[Dict[str, Any]]:
        candidatos = [x for x in items if (key_fn(x) > 0 if require_positive else True)]
        if not candidatos:
            return None
        vencedor = max(candidatos, key=key_fn)
        return {
            "edital_id": vencedor["edital_id"],
            "nome": vencedor["nome"],
            "valor": key_fn(vencedor),
        }

    destaques_preparacoes = {
        "melhor_score": _pick_top(preparacoes_raw, lambda p: p["score_preparacao"]),
        "maior_aproveitamento": _pick_top(
            [p for p in preparacoes_raw if p["total_questoes"] > 0],
            lambda p: p["aproveitamento_perc"],
        ),
        "maior_cobertura_edital": _pick_top(preparacoes_raw, lambda p: p["edital_visto_perc"]),
        "mais_horas": _pick_top(preparacoes_raw, lambda p: p["horas_estudadas"]),
        "mais_questoes": _pick_top(preparacoes_raw, lambda p: p["total_questoes"]),
        "mais_dias": _pick_top(preparacoes_raw, lambda p: p["dias_estudados"]),
    }

    # ------------------------------------------------------------------
    # 3. Análise Global de Disciplinas (Melhores e Piores)
    # ------------------------------------------------------------------
    disciplinas_globais: List[Dict[str, Any]] = []
    for acc in disc_global_acc.values():
        q = acc["questoes"]
        a = acc["acertos"]
        e = acc["erros"]
        aprov = round((a / q * 100.0), 1) if q > 0 else 0.0
        tot_t = acc["topicos_total"]
        conc_t = acc["topicos_concluidos"]
        cob = round((conc_t / tot_t * 100.0), 1) if tot_t > 0 else 0.0
        preps = sorted(acc["preparacoes_set"])
        disciplinas_globais.append({
            "nome": acc["nome"],
            "preparacoes": preps,
            "qtd_preparacoes": len(preps),
            "horas_estudadas": round(acc["minutos"] / 60.0, 1),
            "minutos_estudados": acc["minutos"],
            "total_sessoes": acc["sessoes"],
            "dias_estudados": len(acc["datas_set"]),
            "total_questoes": q,
            "total_acertos": a,
            "total_erros": e,
            "aproveitamento_perc": aprov,
            "total_topicos": tot_t,
            "topicos_concluidos": conc_t,
            "cobertura_perc": cob,
            "status_desempenho": _classificar_desempenho(aprov, q),
        })

    disciplinas_globais.sort(
        key=lambda d: (d["total_questoes"] > 0, d["aproveitamento_perc"], d["total_questoes"], d["horas_estudadas"]),
        reverse=True,
    )

    disciplinas_com_questoes = [d for d in disciplinas_globais if d["total_questoes"] > 0]
    melhores_disciplinas = sorted(
        disciplinas_com_questoes,
        key=lambda d: (d["aproveitamento_perc"], d["total_questoes"]),
        reverse=True,
    )[:5]
    piores_disciplinas = sorted(
        disciplinas_com_questoes,
        key=lambda d: (d["aproveitamento_perc"], -d["total_questoes"]),
    )[:5]

    # ------------------------------------------------------------------
    # 4. Evolução Mensal Global e Distribuição por Dia da Semana
    # ------------------------------------------------------------------
    mensal_acc: Dict[str, Dict[str, Any]] = {}
    semana_acc: Dict[int, Dict[str, Any]] = {
        i: {"dia_idx": i, "dia_label": DIAS_SEMANA_PT[i], "minutos": 0, "sessoes": 0, "questoes": 0, "acertos": 0}
        for i in range(7)
    }

    for s in sessoes:
        if s.data is None:
            continue
        ym = s.data.strftime("%Y-%m")
        if ym not in mensal_acc:
            mensal_acc[ym] = {
                "periodo": ym,
                "label": f"{MESES_PT[s.data.month - 1]}/{str(s.data.year)[-2:]}",
                "minutos": 0,
                "sessoes": 0,
                "questoes": 0,
                "acertos": 0,
                "datas_set": set(),
            }
        m = mensal_acc[ym]
        m["minutos"] += (s.tempo_estudado_minutos or 0)
        m["sessoes"] += 1
        m["questoes"] += (s.qtd_questoes_total or 0)
        m["acertos"] += (s.qtd_acertos or 0)
        m["datas_set"].add(s.data)

        wd = s.data.weekday()
        semana_acc[wd]["minutos"] += (s.tempo_estudado_minutos or 0)
        semana_acc[wd]["sessoes"] += 1
        semana_acc[wd]["questoes"] += (s.qtd_questoes_total or 0)
        semana_acc[wd]["acertos"] += (s.qtd_acertos or 0)

    evolucao_mensal = []
    for ym in sorted(mensal_acc.keys()):
        m = mensal_acc[ym]
        q = m["questoes"]
        a = m["acertos"]
        evolucao_mensal.append({
            "periodo": ym,
            "label": m["label"],
            "horas": round(m["minutos"] / 60.0, 1),
            "sessoes": m["sessoes"],
            "dias_estudados": len(m["datas_set"]),
            "questoes": q,
            "acertos": a,
            "aproveitamento_perc": round((a / q * 100.0), 1) if q > 0 else 0.0,
        })

    distribuicao_dia_semana = []
    for i in range(7):
        w = semana_acc[i]
        q = w["questoes"]
        a = w["acertos"]
        distribuicao_dia_semana.append({
            "dia_idx": i,
            "dia_label": w["dia_label"],
            "horas": round(w["minutos"] / 60.0, 1),
            "sessoes": w["sessoes"],
            "questoes": q,
            "acertos": a,
            "aproveitamento_perc": round((a / q * 100.0), 1) if q > 0 else 0.0,
        })

    cobertura_media_editais = (
        round(sum(percentuais_edital_com_topicos) / len(percentuais_edital_com_topicos), 1)
        if percentuais_edital_com_topicos
        else 0.0
    )
    cobertura_ponderada_global = (
        round((topicos_concluidos_globais / total_topicos_globais * 100.0), 1)
        if total_topicos_globais > 0
        else 0.0
    )

    resumo_global = {
        "total_preparacoes": len(editais),
        "preparacoes_ativas": sum(1 for e in editais if not e.encerrado),
        "preparacoes_encerradas": sum(1 for e in editais if e.encerrado),
        "horas_liquidas_totais": horas_totais,
        "minutos_totais": minutos_totais,
        "dias_estudados_unicos": dias_estudados_unicos,
        "total_sessoes": total_sessoes,
        "media_horas_por_dia_estudado": media_horas_dia,
        "media_questoes_por_dia_estudado": media_questoes_dia,
        "media_minutos_por_sessao": media_min_sessao,
        "total_questoes": total_questoes,
        "total_acertos": total_acertos,
        "total_erros": total_erros,
        "aproveitamento_global": aproveitamento_global,
        "streak_atual_global": streaks["streak_atual"],
        "maior_streak_global": streaks["maior_streak"],
        "total_topicos_globais": total_topicos_globais,
        "topicos_concluidos_globais": topicos_concluidos_globais,
        "cobertura_media_editais_perc": cobertura_media_editais,
        "cobertura_ponderada_global_perc": cobertura_ponderada_global,
        "total_disciplinas_unicas": len(disciplinas_globais),
        "primeira_data_estudo": datas_unicas_globais[0].isoformat() if datas_unicas_globais else None,
        "ultima_data_estudo": datas_unicas_globais[-1].isoformat() if datas_unicas_globais else None,
        "total_aprovacoes": total_aprovacoes,
    }

    return {
        "resumo_global": resumo_global,
        "destaques_preparacoes": destaques_preparacoes,
        "ranking_preparacoes": ranking_preparacoes,
        "preparacoes": preparacoes_raw,
        "melhores_disciplinas": melhores_disciplinas,
        "piores_disciplinas": piores_disciplinas,
        "disciplinas_globais": disciplinas_globais,
        "evolucao_mensal": evolucao_mensal,
        "distribuicao_dia_semana": distribuicao_dia_semana,
    }
