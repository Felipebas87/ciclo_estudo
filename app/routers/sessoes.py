from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, selectinload, joinedload
from app.database import get_db
from app.config import hoje_br
from app.models.sessao import SessaoEstudo
from app.models.ciclo import CicloEstudos, BlocoCiclo
from app.models.disciplina import Disciplina
from app.services.ciclo_service import avancar_bloco_ciclo
from app.schemas.sessao import SessaoEstudoCreate, SessaoEstudoResponse

router = APIRouter(prefix="/api/sessoes", tags=["Sessões de Estudo & Questões"])

@router.get("", response_model=List[SessaoEstudoResponse])
def listar_sessoes(
    disciplina_id: Optional[int] = Query(None),
    limite: int = Query(500, le=2000),
    db: Session = Depends(get_db)
):
    query = db.query(SessaoEstudo)
    if disciplina_id:
        query = query.filter(SessaoEstudo.disciplina_id == disciplina_id)
    return query.order_by(SessaoEstudo.data.desc(), SessaoEstudo.id.desc()).limit(limite).all()

@router.post("", response_model=SessaoEstudoResponse)
def registrar_sessao(dados: SessaoEstudoCreate, db: Session = Depends(get_db)):
    """
    RF04 & RF05: Registro de Check-in de estudo e resolução de questões.
    Calcula percentual de acerto automaticamente e avança a esteira se solicitado.
    """
    disc = (
        db.query(Disciplina)
        .options(joinedload(Disciplina.edital))
        .filter(Disciplina.id == dados.disciplina_id)
        .first()
    )
    if not disc:
        raise HTTPException(status_code=404, detail="Disciplina nao encontrada")
    if disc.edital.encerrado:
        raise HTTPException(status_code=403, detail="Edital ja encerrado")

    # Validação e cálculo das questões
    total_q = dados.qtd_questoes_total
    acertos = dados.qtd_acertos
    erros = dados.qtd_erros

    if total_q == 0 and (acertos > 0 or erros > 0):
        total_q = acertos + erros
    elif total_q > 0 and (acertos + erros) == 0:
        pass
    elif (acertos + erros) > total_q:
        total_q = acertos + erros

    perc_acerto = round((acertos / total_q * 100), 2) if total_q > 0 else 0.0

    # Inferir o ciclo ativo e bloco associado em consulta única com eager loading
    ciclo_id_val = None
    volta_ciclo_val = 0
    bloco_alvo = None
    ciclo_ativo = None

    if dados.bloco_ciclo_id:
        bloco_alvo = (
            db.query(BlocoCiclo)
            .options(joinedload(BlocoCiclo.ciclo).selectinload(CicloEstudos.blocos))
            .filter(BlocoCiclo.id == dados.bloco_ciclo_id)
            .first()
        )
        if bloco_alvo:
            ciclo_id_val = bloco_alvo.ciclo_id
            ciclo_ativo = bloco_alvo.ciclo
            if ciclo_ativo:
                volta_ciclo_val = ciclo_ativo.voltas_completas
    else:
        # Se nao passou bloco, pega o ciclo ativo do edital da disciplina
        ciclo_ativo = (
            db.query(CicloEstudos)
            .options(selectinload(CicloEstudos.blocos))
            .filter(CicloEstudos.edital_id == disc.edital_id, CicloEstudos.ativo == True)
            .first()
        )
        if ciclo_ativo:
            ciclo_id_val = ciclo_ativo.id
            volta_ciclo_val = ciclo_ativo.voltas_completas
            if ciclo_ativo.blocos and len(ciclo_ativo.blocos) > 0:
                idx_atual = ciclo_ativo.bloco_atual_index % len(ciclo_ativo.blocos)
                bloco_alvo = ciclo_ativo.blocos[idx_atual]

    bloco_id_final = bloco_alvo.id if bloco_alvo else dados.bloco_ciclo_id

    sessao = SessaoEstudo(
        disciplina_id=dados.disciplina_id,
        ciclo_id=ciclo_id_val,
        bloco_ciclo_id=bloco_id_final,
        topico_id=dados.topico_id,
        data=dados.data or hoje_br(),
        tempo_estudado_minutos=dados.tempo_estudado_minutos,
        qtd_questoes_total=total_q,
        qtd_acertos=acertos,
        qtd_erros=erros,
        percentual_acerto=perc_acerto,
        observacoes=dados.observacoes,
        is_revisao_anki=dados.is_revisao_anki,
        volta_ciclo=volta_ciclo_val
    )
    db.add(sessao)

    # Persiste no banco o foco do tópico em continuação (independente de máquina/navegador)
    if not dados.is_revisao_anki:
        tem_observacao = bool((dados.observacoes or "").strip())
        if dados.topico_id and tem_observacao and dados.retomar_topico_no_ciclo is True:
            disc.topico_em_andamento_id = dados.topico_id
        elif (not tem_observacao) or (dados.retomar_topico_no_ciclo is False):
            disc.topico_em_andamento_id = None

    # Marca bloco como concluído e avança o ciclo da esteira reutilizando o ciclo já carregado
    if dados.avancar_ciclo:
        if bloco_alvo:
            bloco_alvo.concluido = True
        ciclo_para_avancar = ciclo_ativo
        if not ciclo_para_avancar and ciclo_id_val:
            ciclo_para_avancar = (
                db.query(CicloEstudos)
                .options(selectinload(CicloEstudos.blocos))
                .filter(CicloEstudos.id == ciclo_id_val)
                .first()
            )

        if ciclo_para_avancar and ciclo_para_avancar.blocos and len(ciclo_para_avancar.blocos) > 0:
            avancar_bloco_ciclo(db, ciclo_para_avancar, marcar_atual_concluido=True)

    db.commit()
    db.refresh(sessao)
    return sessao


@router.delete("/todas")
def excluir_todas_sessoes(db: Session = Depends(get_db)):
    db.query(SessaoEstudo).delete()
    db.commit()
    return {"mensagem": "Todas as sessões foram excluídas."}

@router.delete("/{sessao_id}")

def excluir_sessao(sessao_id: int, db: Session = Depends(get_db)):
    sessao = db.query(SessaoEstudo).filter(SessaoEstudo.id == sessao_id).first()
    if not sessao:
        raise HTTPException(status_code=404, detail="Sessão não encontrada")
    db.delete(sessao)
    db.commit()
    return {"mensagem": "Sessão excluída com sucesso"}

@router.put("/{sessao_id}", response_model=SessaoEstudoResponse)
def editar_sessao(sessao_id: int, dados: SessaoEstudoCreate, db: Session = Depends(get_db)):
    sessao = db.query(SessaoEstudo).filter(SessaoEstudo.id == sessao_id).first()
    if not sessao:
        raise HTTPException(status_code=404, detail="Sessão não encontrada")

    total_q = dados.qtd_questoes_total
    acertos = dados.qtd_acertos
    erros = dados.qtd_erros
    if total_q == 0 and (acertos > 0 or erros > 0):
        total_q = acertos + erros
    elif (acertos + erros) > total_q:
        total_q = acertos + erros
    
    perc_acerto = round((acertos / total_q * 100), 2) if total_q > 0 else 0.0

    topico_anterior_id = sessao.topico_id
    sessao.disciplina_id = dados.disciplina_id
    sessao.topico_id = dados.topico_id
    sessao.data = dados.data or hoje_br()
    sessao.tempo_estudado_minutos = dados.tempo_estudado_minutos
    sessao.qtd_questoes_total = total_q
    sessao.qtd_acertos = acertos
    sessao.qtd_erros = erros
    sessao.percentual_acerto = perc_acerto
    sessao.observacoes = dados.observacoes
    sessao.is_revisao_anki = dados.is_revisao_anki

    if not dados.is_revisao_anki and dados.retomar_topico_no_ciclo is not None:
        disc_ed = db.query(Disciplina).filter(Disciplina.id == dados.disciplina_id).first()
        if disc_ed:
            tem_observacao = bool((dados.observacoes or '').strip())
            if dados.topico_id and tem_observacao and dados.retomar_topico_no_ciclo is True:
                disc_ed.topico_em_andamento_id = dados.topico_id
            elif (not tem_observacao) or (dados.retomar_topico_no_ciclo is False):
                if disc_ed.topico_em_andamento_id in (dados.topico_id, topico_anterior_id):
                    disc_ed.topico_em_andamento_id = None

    db.commit()
    db.refresh(sessao)
    return sessao
