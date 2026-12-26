from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session, selectinload, joinedload
from app.database import get_db
from app.models.edital import Edital
from app.models.disciplina import Disciplina
from app.models.topico import Topico
from app.models.sessao import SessaoEstudo
from app.models.tec_taxonomia import TopicoEstudoTecDePara
from app.schemas.edital import (
    EditalResponse,
    EditalCreate,
    DisciplinaCreate,
    DisciplinaResponse,
    DisciplinaUpdate,
    TopicoEmAndamentoUpdate,
    TopicoCreate,
    TopicoUpdate,
    TopicoResponse
)
from app.services.ingestao_service import processar_arquivo_edital

router = APIRouter(prefix="/api/editais", tags=["Editais"])

@router.get("", response_model=List[EditalResponse])
def listar_editais(db: Session = Depends(get_db)):
    editais = (
        db.query(Edital)
        .options(
            selectinload(Edital.disciplinas)
            .selectinload(Disciplina.topicos)
            .joinedload(Topico.vinculo_tec)
            .joinedload(TopicoEstudoTecDePara.tec_taxonomia)
        )
        .order_by(Edital.data_criacao.desc())
        .all()
    )
    for ed in editais:
        if ed.disciplinas:
            ed.disciplinas.sort(key=lambda d: d.id)
    return editais

@router.get("/{edital_id}", response_model=EditalResponse)
def obter_edital(edital_id: int, db: Session = Depends(get_db)):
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
        raise HTTPException(status_code=404, detail="Edital não encontrado")
    if edital.disciplinas:
        edital.disciplinas.sort(key=lambda d: d.id)
    return edital

@router.post("", response_model=EditalResponse)
def criar_edital(dados: EditalCreate, db: Session = Depends(get_db)):
    edital = Edital(
        nome=dados.nome,
        orgao=dados.orgao,
        cargo=dados.cargo,
        ativo=True
    )
    db.add(edital)
    db.flush()

    if dados.disciplinas:
        for d in dados.disciplinas:
            disciplina = Disciplina(
                edital_id=edital.id,
                nome=d.nome,
                categoria=d.categoria,
                peso_prova=d.peso_prova,
                relevancia_dificuldade=d.relevancia_dificuldade
            )
            db.add(disciplina)
            db.flush()
            if d.topicos:
                for t in d.topicos:
                    topico = Topico(
                        disciplina_id=disciplina.id,
                        titulo=t.titulo,
                        ordem=t.ordem,
                        concluido=getattr(t, "concluido", False),
                        mais_cobrado=getattr(t, "mais_cobrado", False),
                        prioridade=getattr(t, "prioridade", None)
                    )
                    db.add(topico)

    db.commit()
    db.refresh(edital)
    return edital

@router.post("/upload")
async def upload_edital(
    arquivo: UploadFile = File(...),
    nome_edital: str = Form(...),
    orgao: Optional[str] = Form(None),
    cargo: Optional[str] = Form(None),
    db: Session = Depends(get_db)
):
    """
    Ingestão de Edital Verticalizado por upload de arquivo CSV ou Excel (RF01).
    """
    conteudo = await arquivo.read()
    if not conteudo:
        raise HTTPException(status_code=400, detail="Arquivo vazio")

    try:
        edital, total_disc, total_top = processar_arquivo_edital(
            db=db,
            conteudo_bytes=conteudo,
            nome_arquivo=arquivo.filename or "edital.csv",
            nome_edital=nome_edital,
            orgao=orgao,
            cargo=cargo
        )
        return {
            "mensagem": "Edital verticalizado importado com sucesso!",
            "edital_id": edital.id,
            "nome": edital.nome,
            "total_disciplinas": total_disc,
            "total_topicos": total_top
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Erro ao processar planilha: {str(e)}")

from app.schemas.edital import EditalTextoPuro
from app.services.ingestao_service import processar_texto_puro_edital

@router.post("/texto")
def criar_edital_texto_puro(dados: EditalTextoPuro, db: Session = Depends(get_db)):
    try:
        disciplinas_estruturadas = (
            [d.model_dump() for d in dados.disciplinas]
            if dados.disciplinas
            else None
        )
        edital, total_disc, total_top = processar_texto_puro_edital(
            db=db,
            nome_edital=dados.nome,
            texto_basicos=dados.texto_basicos or "",
            texto_especificos=dados.texto_especificos or "",
            disciplinas_estruturadas=disciplinas_estruturadas
        )
        return {
            "mensagem": "Edital verticalizado importado com sucesso via texto puro!",
            "edital_id": edital.id,
            "nome": edital.nome,
            "total_disciplinas": total_disc,
            "total_topicos": total_top
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Erro ao processar texto do edital: {str(e)}")

@router.put("/disciplinas/{disciplina_id}", response_model=DisciplinaResponse)
def atualizar_disciplina(disciplina_id: int, dados: DisciplinaUpdate, db: Session = Depends(get_db)):
    """
    RF02: Configuração de pesos, dificuldade e categoria da disciplina.
    """
    disc = db.query(Disciplina).filter(Disciplina.id == disciplina_id).first()
    if not disc:
        raise HTTPException(status_code=404, detail="Disciplina não encontrada")

    if dados.nome is not None:
        disc.nome = dados.nome
    if dados.categoria is not None:
        disc.categoria = dados.categoria
    if dados.grupo_conhecimento is not None:
        disc.grupo_conhecimento = dados.grupo_conhecimento
    if dados.peso_prova is not None:
        disc.peso_prova = dados.peso_prova
    if dados.relevancia_dificuldade is not None:
        disc.relevancia_dificuldade = dados.relevancia_dificuldade
    if dados.incluir_no_ciclo is not None:
        disc.incluir_no_ciclo = dados.incluir_no_ciclo
    if dados.qtd_questoes_prova is not None:
        disc.qtd_questoes_prova = dados.qtd_questoes_prova

    db.commit()
    db.refresh(disc)
    return disc

@router.put("/disciplinas/{disciplina_id}/topico-em-andamento")
def definir_topico_em_andamento(
    disciplina_id: int,
    dados: TopicoEmAndamentoUpdate,
    db: Session = Depends(get_db)
):
    """
    Persiste no banco o tópico em continuação/foco da disciplina (ou limpa com null para voltar ao automático da Trilha).
    Sincronizado entre todas as máquinas e sessões.
    """
    disc = db.query(Disciplina).filter(Disciplina.id == disciplina_id).first()
    if not disc:
        raise HTTPException(status_code=404, detail="Disciplina não encontrada")

    if dados.topico_id is None:
        disc.topico_em_andamento_id = None
    else:
        topico = (
            db.query(Topico)
            .filter(Topico.id == dados.topico_id, Topico.disciplina_id == disciplina_id)
            .first()
        )
        if not topico:
            raise HTTPException(status_code=404, detail="Tópico não encontrado nesta disciplina")
        disc.topico_em_andamento_id = topico.id

    db.commit()
    db.refresh(disc)
    return {
        "disciplina_id": disc.id,
        "topico_em_andamento_id": disc.topico_em_andamento_id,
    }

@router.post("/{edital_id}/disciplinas", response_model=DisciplinaResponse)
def adicionar_disciplina_ao_edital(edital_id: int, dados: DisciplinaCreate, db: Session = Depends(get_db)):
    edital = db.query(Edital).filter(Edital.id == edital_id).first()
    if not edital:
        raise HTTPException(status_code=404, detail="Edital não encontrado")

    nome_limpo = (dados.nome or "").strip().rstrip(":").strip().upper()[:150]
    if not nome_limpo:
        raise HTTPException(status_code=400, detail="Informe o nome da disciplina.")

    grupo = (dados.grupo_conhecimento or "BASICOS").upper()
    if grupo not in ("BASICOS", "ESPECIFICOS"):
        grupo = "BASICOS"

    disc = Disciplina(
        edital_id=edital_id,
        nome=nome_limpo,
        categoria=dados.categoria or "TEORICA_DIREITO",
        grupo_conhecimento=grupo,
        peso_prova=dados.peso_prova if dados.peso_prova is not None else 1.0,
        relevancia_dificuldade=dados.relevancia_dificuldade if dados.relevancia_dificuldade is not None else 3,
        incluir_no_ciclo=bool(dados.incluir_no_ciclo),
        qtd_questoes_prova=dados.qtd_questoes_prova,
    )
    db.add(disc)
    db.flush()

    for idx, t_in in enumerate(dados.topicos or []):
        titulo = (t_in.titulo or "").strip().rstrip(".;")
        if not titulo:
            continue
        db.add(Topico(
            disciplina_id=disc.id,
            titulo=titulo,
            ordem=t_in.ordem if t_in.ordem is not None else idx,
            concluido=bool(t_in.concluido),
            mais_cobrado=bool(t_in.mais_cobrado),
            prioridade=t_in.prioridade,
        ))

    db.commit()
    db.refresh(disc)
    return disc

@router.delete("/disciplinas/{disciplina_id}")
def excluir_disciplina(disciplina_id: int, db: Session = Depends(get_db)):
    disc = db.query(Disciplina).filter(Disciplina.id == disciplina_id).first()
    if not disc:
        raise HTTPException(status_code=404, detail="Disciplina não encontrada")
    db.delete(disc)
    db.commit()
    return {"mensagem": "Disciplina excluída com sucesso"}

@router.post("/disciplinas/{disciplina_id}/topicos", response_model=TopicoResponse)
def adicionar_topico(disciplina_id: int, dados: TopicoCreate, db: Session = Depends(get_db)):
    disc = db.query(Disciplina).filter(Disciplina.id == disciplina_id).first()
    if not disc:
        raise HTTPException(status_code=404, detail="Disciplina não encontrada")

    topico = Topico(
        disciplina_id=disciplina_id,
        titulo=dados.titulo,
        ordem=dados.ordem or len(disc.topicos),
        concluido=dados.concluido,
        mais_cobrado=dados.mais_cobrado,
        prioridade=dados.prioridade
    )
    db.add(topico)
    db.commit()
    db.refresh(topico)
    return topico

@router.patch("/topicos/{topico_id}", response_model=TopicoResponse)
@router.put("/topicos/{topico_id}", response_model=TopicoResponse)
def atualizar_topico(topico_id: int, dados: TopicoUpdate, db: Session = Depends(get_db)):
    topico = db.query(Topico).filter(Topico.id == topico_id).first()
    if not topico:
        raise HTTPException(status_code=404, detail="Tópico não encontrado")

    campos_recebidos = dados.model_fields_set

    if "titulo" in campos_recebidos and dados.titulo is not None:
        topico.titulo = dados.titulo
    if "ordem" in campos_recebidos and dados.ordem is not None:
        topico.ordem = dados.ordem
    if "concluido" in campos_recebidos and dados.concluido is not None:
        topico.concluido = dados.concluido
    if "mais_cobrado" in campos_recebidos and dados.mais_cobrado is not None:
        topico.mais_cobrado = dados.mais_cobrado
    if "prioridade" in campos_recebidos:
        topico.prioridade = dados.prioridade
    if "ordem_trilha" in campos_recebidos:
        topico.ordem_trilha = dados.ordem_trilha
    if "motivo_ia" in campos_recebidos:
        topico.motivo_ia = dados.motivo_ia

    db.commit()
    db.refresh(topico)
    return topico

@router.delete("/topicos/{topico_id}")
def excluir_topico(topico_id: int, db: Session = Depends(get_db)):
    topico = db.query(Topico).filter(Topico.id == topico_id).first()
    if not topico:
        raise HTTPException(status_code=404, detail="Tópico não encontrado")

    # Limpa referências antes de remover para evitar erro de chave estrangeira
    db.query(SessaoEstudo).filter(SessaoEstudo.topico_id == topico_id).update(
        {"topico_id": None}, synchronize_session=False
    )
    db.query(Disciplina).filter(Disciplina.topico_em_andamento_id == topico_id).update(
        {"topico_em_andamento_id": None}, synchronize_session=False
    )
    db.delete(topico)
    db.commit()
    return {"mensagem": "Tópico excluído com sucesso"}

@router.delete("/{edital_id}")
def excluir_edital(edital_id: int, db: Session = Depends(get_db)):
    edital = db.query(Edital).filter(Edital.id == edital_id).first()
    if not edital:
        raise HTTPException(status_code=404, detail="Edital não encontrado")
    db.delete(edital)
    db.commit()
    return {"mensagem": "Edital excluído com sucesso"}

@router.get("/exemplo-csv", response_class=PlainTextResponse)
def obter_modelo_csv():
    """Retorna template de exemplo para upload de edital"""
    csv_conteudo = (
        "Disciplina;Topico;Categoria;Peso;Dificuldade\n"
        "Língua Portuguesa;Interpretação de Texto;TEORICA_DIREITO;1.5;3\n"
        "Língua Portuguesa;Sintaxe do Período;TEORICA_DIREITO;1.5;4\n"
        "Raciocínio Lógico e Matemático;Estruturas Lógicas;EXATAS_LOGICA;1.0;4\n"
        "Raciocínio Lógico e Matemático;Probabilidade e Análise Combinatória;EXATAS_LOGICA;1.0;5\n"
        "Direito Constitucional;Direitos e Garantias Fundamentais;TEORICA_DIREITO;2.0;2\n"
        "Direito Constitucional;Organização dos Poderes;TEORICA_DIREITO;2.0;3\n"
        "Direito Administrativo;Princípios da Administração Pública;TEORICA_DIREITO;2.0;2\n"
        "Direito Administrativo;Licitações e Contratos (Lei 14.133);TEORICA_DIREITO;2.0;4\n"
        "Tecnologia da Informação;Banco de Dados Relacional e SQL;EXATAS_LOGICA;3.0;3\n"
        "Tecnologia da Informação;Engenharia de Software e Scrum;EXATAS_LOGICA;3.0;2\n"
        "Tecnologia da Informação;Segurança da Informação e LGPD;EXATAS_LOGICA;3.0;4\n"
    )
    return csv_conteudo
