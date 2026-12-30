from typing import List, Dict, Any
from datetime import date, timedelta
from app.config import hoje_br
from collections import defaultdict
from sqlalchemy.orm import Session, selectinload, joinedload
from sqlalchemy import func
from app.models.edital import Edital
from app.models.disciplina import Disciplina
from app.models.topico import Topico
from app.models.tec_taxonomia import TopicoEstudoTecDePara
from app.models.sessao import SessaoEstudo
from app.models.ciclo import CicloEstudos

def get_matriz_semanal(db: Session, edital_id: int) -> Dict[str, Any]:
    """
    Retorna os dados agrupados por disciplina e por semana (Matriz Semanal).
    """
    edital = (
        db.query(Edital)
        .options(selectinload(Edital.disciplinas))
        .filter(Edital.id == edital_id)
        .first()
    )
    if not edital:
        return {}

    # Todas as sessões do edital
    sessoes = (
        db.query(SessaoEstudo)
        .join(Disciplina)
        .filter(Disciplina.edital_id == edital_id)
        .all()
    )

    # Identificar semanas
    semanas = {}
    for s in sessoes:
        # Pega a segunda-feira da semana
        segunda = s.data - timedelta(days=s.data.weekday())
        if segunda not in semanas:
            semanas[segunda] = True
    
    lista_semanas = sorted(list(semanas.keys()))
    
    # Limitar a no máximo as últimas 8 semanas para não quebrar o layout/poluir a tela
    if len(lista_semanas) > 8:
        lista_semanas = lista_semanas[-8:]
        
    semanas_labels = [f"Sem {seg.strftime('%d/%m')}" for seg in lista_semanas]

    # Estrutura de retorno
    # { "BASICOS": [ { disciplina: str, semanas: [ { certas, resolvidas, perc } ] } ], "ESPECIFICOS": [] }
    resultado = {"BASICOS": [], "ESPECIFICOS": []}
    
    for disc in edital.disciplinas:
        if disc.categoria == 'REVISAO_ANKI':
            continue
        # sessoes da disciplina
        s_disc = [s for s in sessoes if s.disciplina_id == disc.id]
        
        linha_semanas = []
        totais = {"certas": 0, "resolvidas": 0}
        
        for seg in lista_semanas:
            domingo = seg + timedelta(days=6)
            s_semana = [s for s in s_disc if seg <= s.data <= domingo]
            
            c = sum(s.qtd_acertos for s in s_semana)
            r = sum(s.qtd_questoes_total for s in s_semana)
            p = round((c / r * 100), 1) if r > 0 else 0
            
            linha_semanas.append({
                "certas": c,
                "resolvidas": r,
                "percentual": p
            })
            totais["certas"] += c
            totais["resolvidas"] += r
            
        p_total = round((totais["certas"] / totais["resolvidas"] * 100), 1) if totais["resolvidas"] > 0 else 0
        
        item = {
            "disciplina": disc.nome,
            "semanas": linha_semanas,
            "total_certas": totais["certas"],
            "total_resolvidas": totais["resolvidas"],
            "percentual_total": p_total
        }
        
        if disc.grupo_conhecimento == "BASICOS":
            resultado["BASICOS"].append(item)
        else:
            resultado["ESPECIFICOS"].append(item)
            
    return {
        "labels": semanas_labels,
        "dados": resultado
    }

def get_calendario_estudos(db: Session, edital_id: int, dias: int = 30) -> Dict[str, Any]:
    hoje = hoje_br()
    # Usaremos 30 dias para trás e 15 dias para frente
    data_inicio = hoje - timedelta(days=30)
    data_fim = hoje + timedelta(days=15)
    total_dias = (data_fim - data_inicio).days + 1
    
    from app.models.edital import Edital
    from app.models.sessao import SessaoEstudo
    from app.models.disciplina import Disciplina

    edital = (
        db.query(Edital)
        .options(selectinload(Edital.disciplinas))
        .filter(Edital.id == edital_id)
        .first()
    )
    if not edital:
        return {}

    sessoes_todas = (
        db.query(SessaoEstudo)
        .join(Disciplina)
        .filter(Disciplina.edital_id == edital_id)
        .order_by(SessaoEstudo.data.asc())
        .all()
    )

    sessoes_periodo = [s for s in sessoes_todas if s.data >= data_inicio and s.data <= data_fim]

    lista_dias = [data_inicio + timedelta(days=i) for i in range(total_dias)]
    
    dias_semana_curto = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
    
    dias_labels = []
    for d in lista_dias:
        dias_labels.append({
            "data_str": d.strftime('%Y-%m-%d'),
            "label": d.strftime('%d/%m'),
            "dia_semana": dias_semana_curto[d.weekday()],
            "is_hoje": d == hoje,
            "is_fim_semana": d.weekday() >= 5
        })
    
    PALETTE = ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6", "#f43f5e"]
    
    from app.models.ciclo import CicloEstudos
    ciclo_ativo = (
        db.query(CicloEstudos)
        .options(selectinload(CicloEstudos.blocos))
        .filter(CicloEstudos.edital_id == edital_id, CicloEstudos.ativo == True)
        .first()
    )
    
    disc_ordem = {}
    if ciclo_ativo and ciclo_ativo.blocos:
        for b in ciclo_ativo.blocos:
            if b.disciplina_id not in disc_ordem:
                disc_ordem[b.disciplina_id] = b.ordem
                
    def get_disc_order(disc):
        if disc.id in disc_ordem:
            return (0, disc_ordem[disc.id])
        return (1, disc.nome)
        
    disciplinas_ordenadas = sorted(edital.disciplinas, key=get_disc_order)

    linhas = []
    for disc in disciplinas_ordenadas:
        if disc.categoria == 'REVISAO_ANKI':
            continue
        celulas = []
        for d in lista_dias:
            s_dia = [s for s in sessoes_periodo if s.disciplina_id == disc.id and s.data == d]
            if s_dia:
                horas = 0
                volta_dia = 0
                for s in s_dia:
                    horas += s.tempo_estudado_minutos
                    if getattr(s, 'volta_ciclo', 0) > volta_dia:
                        volta_dia = getattr(s, 'volta_ciclo', 0)
                
                cor = PALETTE[volta_dia % len(PALETTE)]
                celulas.append({
                    "estudou": True,
                    "cor_hex": cor,
                    "minutos": horas,
                    "is_fim_semana": d.weekday() >= 5,
                    "is_hoje": d == hoje
                })
            else:
                celulas.append({
                    "estudou": False,
                    "cor_hex": "",
                    "minutos": 0,
                    "is_fim_semana": d.weekday() >= 5,
                    "is_hoje": d == hoje
                })
        linhas.append({
            "disciplina": disc.nome,
            "dias": celulas
        })
        
    max_volta = 0
    for s in sessoes_periodo:
        v = getattr(s, 'volta_ciclo', 0)
        if v > max_volta:
            max_volta = v
            
    legenda = []
    for i in range(max_volta + 1):
        legenda.append({
            "nome": f"Ciclo {i+1} (Volta {i+1})",
            "cor_hex": PALETTE[i % len(PALETTE)]
        })

    horas_por_dia = {}
    for s in sessoes_todas:
        if s.data not in horas_por_dia:
            horas_por_dia[s.data] = 0
        horas_por_dia[s.data] += s.tempo_estudado_minutos / 60.0

    dias_unicos_estudados = sorted(horas_por_dia.keys())
    
    current_streak = 0
    max_streak = 0
    temp_streak = 0
    taxa_aderencia = 0
    
    soma_horas_dsemana = {i: 0.0 for i in range(7)}
    count_dias_dsemana = {i: 0 for i in range(7)}
    evolucao_diaria = []

    if dias_unicos_estudados:
        data_minima = dias_unicos_estudados[0]
        # Calculate max period from first study day to today
        total_dias_analise = (hoje - data_minima).days + 1
        
        for i in range(total_dias_analise):
            d = data_minima + timedelta(days=i)
            hr_dia = horas_por_dia.get(d, 0.0)
            
            wd = d.weekday()
            count_dias_dsemana[wd] += 1
            if hr_dia > 0:
                soma_horas_dsemana[wd] += hr_dia
                temp_streak += 1
                max_streak = max(max_streak, temp_streak)
            else:
                temp_streak = 0
                
        # ALWAYS build evolucao_diaria for the last 60 days for moving averages
        data_min_grafico = hoje - timedelta(days=59)
        for i in range(60):
            d = data_min_grafico + timedelta(days=i)
            evolucao_diaria.append({
                "data": d.strftime("%Y-%m-%d"),
                "horas": horas_por_dia.get(d, 0.0)
            })
                
        d_curr = hoje if horas_por_dia.get(hoje, 0.0) > 0 else (hoje - timedelta(days=1))
        while d_curr in horas_por_dia and horas_por_dia[d_curr] > 0:
            current_streak += 1
            d_curr -= timedelta(days=1)
            
        taxa_aderencia = round((len(dias_unicos_estudados) / total_dias_analise) * 100, 1) if total_dias_analise > 0 else 0

    media_horas_dsemana = {
        wd: round((soma_horas_dsemana[wd] / count_dias_dsemana[wd]), 2) if count_dias_dsemana[wd] > 0 else 0
        for wd in range(7)
    }

    distribuicao_horas = [round(h, 2) for h in horas_por_dia.values()]

    return {
        "dias_labels": dias_labels,
        "disciplinas": linhas,
        "legenda": legenda,
        "analytics": {
            "current_streak": current_streak,
            "max_streak": max_streak,
            "taxa_aderencia": taxa_aderencia,
            "media_horas_dia": round(sum(horas_por_dia.values()) / len(dias_unicos_estudados), 1) if dias_unicos_estudados else 0.0,
            "media_horas_dia_fmt": f"{int(sum(horas_por_dia.values()) / len(dias_unicos_estudados))}h{int(( (sum(horas_por_dia.values()) / len(dias_unicos_estudados)) % 1) * 60):02d}m" if dias_unicos_estudados else "0h00m",
            "media_horas_dsemana": media_horas_dsemana,
            "distribuicao_horas": distribuicao_horas,
            "evolucao_diaria": evolucao_diaria
        }
    }

def get_edital_verticalizado(db: Session, edital_id: int) -> Dict[str, Any]:
    """
    Retorna os dados para visualização de Edital Verticalizado Granular,
    já ordenando as disciplinas e tópicos segundo a Trilha de Aprendizado & Pareto 80/20.
    Otimizado com eager loading completo e agrupamento em memória O(N) sem N+1 queries.
    """
    import json
    from app.services.trilha_ia_service import obter_proximo_topico_trilha_disciplina
    from app.services.tec_matching_service import montar_dados_vinculo_topico

    edital = (
        db.query(Edital)
        .options(
            selectinload(Edital.disciplinas)
            .selectinload(Disciplina.topicos)
            .joinedload(Topico.vinculo_tec)
            .joinedload(TopicoEstudoTecDePara.tec_taxonomia)
        )
        .filter(Edital.id == edital_id)
        .first()
    )
    if not edital:
        return {}

    resumo_meta = {}
    if getattr(edital, "ia_trilha_resumo", None):
        try:
            resumo_meta = json.loads(edital.ia_trilha_resumo)
        except Exception:
            resumo_meta = {"resumo_estrategico": edital.ia_trilha_resumo}

    banca_ativa = getattr(edital, "ia_trilha_banca", None) or resumo_meta.get("banca", "Cebraspe")

    resultado: Dict[str, Any] = {
        "BASICOS": [],
        "ESPECIFICOS": [],
        "TRILHA_COMPLETA": [],
        "resumo_basicos": {},
        "resumo_especificos": {},
        "ia_trilha_analisada": bool(getattr(edital, "ia_trilha_analisada", False)),
        "ia_trilha_banca": banca_ativa,
        "ia_trilha_area": resumo_meta.get("area_concurso", "Fiscal"),
        "parametros_prova": resumo_meta,
        "ia_trilha_data": edital.ia_trilha_data.isoformat() if getattr(edital, "ia_trilha_data", None) else None,
        "ia_trilha_resumo": resumo_meta.get("resumo_estrategico", ""),
        "ia_trilha_modelo": resumo_meta.get("modelo_origem", "Google Gemini"),
        "metricas_pareto": {}
    }

    # Carrega todas as sessões do edital em uma única consulta SQL
    todas_sessoes = (
        db.query(SessaoEstudo)
        .join(Disciplina, SessaoEstudo.disciplina_id == Disciplina.id)
        .filter(Disciplina.edital_id == edital_id)
        .all()
    )
    sessoes_por_disc: Dict[int, List[SessaoEstudo]] = defaultdict(list)
    sessoes_por_topico: Dict[int, List[SessaoEstudo]] = defaultdict(list)
    for s in todas_sessoes:
        sessoes_por_disc[s.disciplina_id].append(s)
        if s.topico_id is not None:
            sessoes_por_topico[s.topico_id].append(s)

    global_topicos = 0
    global_vistos = 0
    global_mc = 0
    global_mc_vistos = 0
    global_p1 = 0
    global_p1_vistos = 0
    global_p2 = 0
    global_p2_vistos = 0
    global_p3 = 0
    global_p3_vistos = 0

    for grupo in ["BASICOS", "ESPECIFICOS"]:
        total_topicos = 0
        topicos_vistos = 0
        certas = 0
        resolvidas = 0
        
        disciplinas_grupo = [d for d in edital.disciplinas if d.grupo_conhecimento == grupo and d.categoria != 'REVISAO_ANKI' and d.nome != 'REVISÃO ANKI']
        # Ordem natural das disciplinas no edital
        disciplinas_grupo.sort(key=lambda d: d.id)
        
        for disc in disciplinas_grupo:
            sessoes_disc = sessoes_por_disc.get(disc.id, [])
            t_certas = sum(s.qtd_acertos for s in sessoes_disc)
            t_resolvidas = sum(s.qtd_questoes_total for s in sessoes_disc)
            t_revisoes_anki = sum(1 for s in sessoes_disc if s.is_revisao_anki)
            perc = round((t_certas / t_resolvidas * 100), 1) if t_resolvidas > 0 else 0
            
            topicos_data = []
            disc_topicos_vistos = 0
            topicos_vistos_ids = set()
            topicos_ordenados = sorted(disc.topicos, key=lambda x: (x.ordem if x.ordem is not None else 0, x.id))
            for t in topicos_ordenados:
                s_top = sessoes_por_topico.get(t.id, [])
                c = sum(s.qtd_acertos for s in s_top)
                r = sum(s.qtd_questoes_total for s in s_top)
                revs_anki = sum(1 for s in s_top if s.is_revisao_anki)
                p = round((c / r * 100), 1) if r > 0 else 0
                ultima_data = max([s.data for s in s_top]) if s_top else None
                
                visto = len(s_top) > 0 or bool(t.concluido)
                if visto:
                    disc_topicos_vistos += 1
                    topicos_vistos_ids.add(t.id)

                sessoes_obs_ord = [
                    s_ob for s_ob in sorted(s_top, key=lambda x: (x.data or date.min, x.id or 0), reverse=True)
                    if (s_ob.observacoes or "").strip()
                ]
                ult_obs_sess = sessoes_obs_ord[0] if sessoes_obs_ord else None
                historico_obs = [
                    {
                        "sessao_id": s_ob.id,
                        "data": s_ob.data.isoformat() if s_ob.data else None,
                        "observacoes": (s_ob.observacoes or "").strip(),
                        "percentual_acerto": s_ob.percentual_acerto,
                        "qtd_questoes_total": s_ob.qtd_questoes_total,
                    }
                    for s_ob in sessoes_obs_ord[:5]
                ]
                
                topicos_data.append({
                    "id": t.id,
                    "disciplina_id": disc.id,
                    "titulo": t.titulo,
                    "ordem": t.ordem if t.ordem is not None else 0,
                    "ordem_trilha": getattr(t, "ordem_trilha", None),
                    "motivo_ia": getattr(t, "motivo_ia", None),
                    "certas": c,
                    "resolvidas": r,
                    "percentual": p,
                    "revisoes_anki": revs_anki,
                    "ultima_data": ultima_data.isoformat() if ultima_data else None,
                    "concluido": bool(t.concluido),
                    "mais_cobrado": bool(getattr(t, "mais_cobrado", False)),
                    "prioridade": getattr(t, "prioridade", None),
                    "visto": visto,
                    "ultima_observacao": (ult_obs_sess.observacoes or "").strip() if ult_obs_sess else None,
                    "ultima_observacao_data": ult_obs_sess.data.isoformat() if (ult_obs_sess and ult_obs_sess.data) else None,
                    "ultima_observacao_sessao_id": ult_obs_sess.id if ult_obs_sess else None,
                    "historico_observacoes": historico_obs,
                    "tec_vinculo": montar_dados_vinculo_topico(t, t.vinculo_tec, banca_nome=banca_ativa)
                })
                
            total_topicos += len(disc.topicos)
            topicos_vistos += disc_topicos_vistos
            certas += t_certas
            resolvidas += t_resolvidas
            
            cobertura_perc = round((disc_topicos_vistos / len(disc.topicos) * 100), 1) if len(disc.topicos) > 0 else 0
            prox_topico = obter_proximo_topico_trilha_disciplina(disc, topicos_vistos_ids, banca_nome=banca_ativa)
            if prox_topico and isinstance(prox_topico, dict):
                s_prox_obs = [
                    s_ob for s_ob in sorted(sessoes_por_topico.get(prox_topico.get("id"), []), key=lambda x: (x.data or date.min, x.id or 0), reverse=True)
                    if (s_ob.observacoes or "").strip()
                ]
                if s_prox_obs:
                    prox_topico["ultima_observacao"] = (s_prox_obs[0].observacoes or "").strip()
                    prox_topico["ultima_observacao_data"] = s_prox_obs[0].data.isoformat() if s_prox_obs[0].data else None
                    prox_topico["ultima_observacao_sessao_id"] = s_prox_obs[0].id

            d_mc = sum(1 for t in disc.topicos if getattr(t, "mais_cobrado", False))
            d_mc_vistos = sum(1 for t in disc.topicos if getattr(t, "mais_cobrado", False) and (t.id in topicos_vistos_ids or bool(t.concluido)))
            d_p1 = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 1)
            d_p1_vistos = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 1 and (t.id in topicos_vistos_ids or bool(t.concluido)))
            d_p2 = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 2)
            d_p2_vistos = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 2 and (t.id in topicos_vistos_ids or bool(t.concluido)))
            d_p3 = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 3)
            d_p3_vistos = sum(1 for t in disc.topicos if getattr(t, "prioridade", None) == 3 and (t.id in topicos_vistos_ids or bool(t.concluido)))

            global_topicos += len(disc.topicos)
            global_vistos += disc_topicos_vistos
            global_mc += d_mc
            global_mc_vistos += d_mc_vistos
            global_p1 += d_p1
            global_p1_vistos += d_p1_vistos
            global_p2 += d_p2
            global_p2_vistos += d_p2_vistos
            global_p3 += d_p3
            global_p3_vistos += d_p3_vistos

            disc_payload = {
                "id": disc.id,
                "nome": disc.nome,
                "grupo_conhecimento": disc.grupo_conhecimento,
                "peso_prova": disc.peso_prova,
                "qtd_questoes_prova": disc.qtd_questoes_prova,
                "ordem_trilha": getattr(disc, "ordem_trilha", None),
                "pre_requisitos_ia": getattr(disc, "pre_requisitos_ia", None),
                "justificativa_trilha_ia": getattr(disc, "justificativa_trilha_ia", None),
                "topico_em_andamento_id": getattr(disc, "topico_em_andamento_id", None),
                "proximo_topico": prox_topico,
                "certas": t_certas,
                "resolvidas": t_resolvidas,
                "percentual": perc,
                "revisoes_anki": t_revisoes_anki,
                "topicos_vistos": disc_topicos_vistos,
                "total_topicos": len(disc.topicos),
                "total_mais_cobrados": d_mc,
                "total_prioritarios": sum(1 for t in disc.topicos if getattr(t, "prioridade", None) is not None),
                "total_p1": d_p1,
                "total_p2": d_p2,
                "total_p3": d_p3,
                "cobertura_percentual": cobertura_perc,
                "topicos": topicos_data
            }
            resultado[grupo].append(disc_payload)
            resultado["TRILHA_COMPLETA"].append(disc_payload)
            
        cobertura_grupo = round((topicos_vistos / total_topicos * 100), 1) if total_topicos > 0 else 0
        perc_grupo = round((certas / resolvidas * 100), 1) if resolvidas > 0 else 0
        key = "resumo_basicos" if grupo == "BASICOS" else "resumo_especificos"
        resultado[key] = {
            "topicos_vistos": topicos_vistos,
            "total_topicos": total_topicos,
            "cobertura_percentual": cobertura_grupo,
            "certas": certas,
            "resolvidas": resolvidas,
            "percentual": perc_grupo
        }

    resultado["TRILHA_COMPLETA"].sort(
        key=lambda d: (d["ordem_trilha"] if d.get("ordem_trilha") is not None else 999, d["id"])
    )
    resultado["metricas_pareto"] = {
        "total_disciplinas": len(resultado["TRILHA_COMPLETA"]),
        "total_topicos": global_topicos,
        "topicos_vistos": global_vistos,
        "total_mais_cobrados": global_mc,
        "perc_mais_cobrados": round((global_mc / global_topicos * 100), 1) if global_topicos > 0 else 0.0,
        "vistos_mais_cobrados": global_mc_vistos,
        "total_p1": global_p1,
        "perc_p1": round((global_p1 / global_topicos * 100), 1) if global_topicos > 0 else 0.0,
        "vistos_p1": global_p1_vistos,
        "total_p2": global_p2,
        "perc_p2": round((global_p2 / global_topicos * 100), 1) if global_topicos > 0 else 0.0,
        "vistos_p2": global_p2_vistos,
        "total_p3": global_p3,
        "perc_p3": round((global_p3 / global_topicos * 100), 1) if global_topicos > 0 else 0.0,
        "vistos_p3": global_p3_vistos,
        "total_nucleo_pareto": global_p1 + global_p2
    }

    return resultado


def get_calendario_anual_preparacoes(db: Session, ano: int = None) -> Dict[str, Any]:
    import calendar
    hoje = hoje_br()

    PALETA_PREPARACOES = [
        "#2563eb", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899",
        "#06b6d4", "#f43f5e", "#84cc16", "#6366f1", "#14b8a6"
    ]
    MESES_NOMES = [
        "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
        "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
    ]
    MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]

    editais = db.query(Edital).order_by(Edital.id.asc()).all()
    cor_por_edital: Dict[int, str] = {}
    edital_por_id: Dict[int, Edital] = {}
    for idx, ed in enumerate(editais):
        cor_por_edital[ed.id] = PALETA_PREPARACOES[idx % len(PALETA_PREPARACOES)]
        edital_por_id[ed.id] = ed

    disciplinas = db.query(Disciplina).all()
    disc_por_id = {d.id: d for d in disciplinas}

    sessoes_todas = db.query(SessaoEstudo).order_by(SessaoEstudo.data.asc()).all()

    anos_set = {hoje.year}
    for s in sessoes_todas:
        if s.data:
            anos_set.add(s.data.year)
    anos_disponiveis = sorted(anos_set, reverse=True)

    if ano is not None:
        ano_alvo = int(ano)
    else:
        anos_com_estudo = sorted({s.data.year for s in sessoes_todas if s.data}, reverse=True)
        ano_alvo = hoje.year if hoje.year in anos_com_estudo or not anos_com_estudo else anos_com_estudo[0]

    def _fmt_horas(minutos: int) -> str:
        if minutos <= 0:
            return "0m"
        h = minutos // 60
        m = minutos % 60
        if h > 0 and m > 0:
            return f"{h}h {m}m"
        if h > 0:
            return f"{h}h"
        return f"{m}m"

    # Agrupar por data -> edital_id
    por_dia_edital: Dict[date, Dict[int, Dict[str, Any]]] = defaultdict(dict)
    stats_ano_por_edital: Dict[int, Dict[str, Any]] = {
        ed.id: {"dias": set(), "minutos": 0, "questoes": 0, "acertos": 0}
        for ed in editais
    }

    for s in sessoes_todas:
        if not s.data or s.data.year != ano_alvo:
            continue
        disc = disc_por_id.get(s.disciplina_id)
        if not disc or disc.edital_id not in edital_por_id:
            continue
        ed_id = disc.edital_id
        ed = edital_por_id[ed_id]

        bucket = por_dia_edital[s.data].get(ed_id)
        if bucket is None:
            bucket = {
                "edital_id": ed_id,
                "nome": ed.nome,
                "cor_hex": cor_por_edital[ed_id],
                "encerrado": bool(ed.encerrado),
                "minutos": 0,
                "questoes": 0,
                "acertos": 0,
                "disciplinas_set": set(),
            }
            por_dia_edital[s.data][ed_id] = bucket

        mins = int(s.tempo_estudado_minutos or 0)
        qs = int(s.qtd_questoes_total or 0)
        ac = int(s.qtd_acertos or 0)
        bucket["minutos"] += mins
        bucket["questoes"] += qs
        bucket["acertos"] += ac
        if disc.nome:
            bucket["disciplinas_set"].add(disc.nome)

        st = stats_ano_por_edital[ed_id]
        st["dias"].add(s.data)
        st["minutos"] += mins
        st["questoes"] += qs
        st["acertos"] += ac

    meses = []
    dias_estudados_ano = 0
    minutos_ano = 0
    questoes_ano = 0

    for m in range(1, 13):
        first_weekday, num_days = calendar.monthrange(ano_alvo, m)
        dias_mes = []
        dias_estudados_mes = 0
        minutos_mes = 0

        for day in range(1, num_days + 1):
            dt = date(ano_alvo, m, day)
            preps_map = por_dia_edital.get(dt, {})
            preps_lista = sorted(
                preps_map.values(),
                key=lambda p: (p["minutos"], p["questoes"]),
                reverse=True,
            )

            estudou = len(preps_lista) > 0
            min_dia = sum(p["minutos"] for p in preps_lista)
            q_dia = sum(p["questoes"] for p in preps_lista)
            a_dia = sum(p["acertos"] for p in preps_lista)

            if estudou:
                dias_estudados_mes += 1
                minutos_mes += min_dia
                dias_estudados_ano += 1
                minutos_ano += min_dia
                questoes_ano += q_dia

            preps_serializadas = [
                {
                    "edital_id": p["edital_id"],
                    "nome": p["nome"],
                    "cor_hex": p["cor_hex"],
                    "encerrado": p["encerrado"],
                    "minutos": p["minutos"],
                    "horas_fmt": _fmt_horas(p["minutos"]),
                    "questoes": p["questoes"],
                    "acertos": p["acertos"],
                    "disciplinas": sorted(p["disciplinas_set"]),
                }
                for p in preps_lista
            ]

            cores_dia = [p["cor_hex"] for p in preps_serializadas]

            dias_mes.append({
                "dia": day,
                "data_str": dt.isoformat(),
                "data_br": dt.strftime("%d/%m/%Y"),
                "dia_semana_idx": dt.weekday(),
                "is_hoje": dt == hoje,
                "estudou": estudou,
                "minutos_total": min_dia,
                "horas_fmt": _fmt_horas(min_dia),
                "questoes_total": q_dia,
                "acertos_total": a_dia,
                "cor_principal": cores_dia[0] if cores_dia else None,
                "cores_dia": cores_dia,
                "multiplas_preparacoes": len(cores_dia) > 1,
                "preparacoes": preps_serializadas,
            })

        meses.append({
            "mes": m,
            "nome": MESES_NOMES[m - 1],
            "nome_curto": MESES_CURTOS[m - 1],
            "offset_segunda": first_weekday,
            "dias_estudados_mes": dias_estudados_mes,
            "horas_mes": round(minutos_mes / 60.0, 1),
            "dias": dias_mes,
        })

    legenda_preparacoes = []
    for ed in editais:
        st = stats_ano_por_edital[ed.id]
        legenda_preparacoes.append({
            "edital_id": ed.id,
            "nome": ed.nome,
            "cor_hex": cor_por_edital[ed.id],
            "encerrado": bool(ed.encerrado),
            "dias_estudados": len(st["dias"]),
            "horas": round(st["minutos"] / 60.0, 1),
            "questoes": st["questoes"],
        })

    return {
        "ano": ano_alvo,
        "anos_disponiveis": anos_disponiveis,
        "resumo_ano": {
            "dias_estudados": dias_estudados_ano,
            "horas_totais": round(minutos_ano / 60.0, 1),
            "questoes_totais": questoes_ano,
            "preparacoes_com_estudo": sum(1 for l in legenda_preparacoes if l["dias_estudados"] > 0),
        },
        "legenda_preparacoes": legenda_preparacoes,
        "meses": meses,
    }
