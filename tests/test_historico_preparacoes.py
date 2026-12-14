from datetime import date, datetime, timedelta
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models.disciplina import Disciplina
from app.models.edital import Edital
from app.models.resultado import ResultadoConcurso
from app.models.sessao import SessaoEstudo
from app.models.topico import Topico
from app.services.historico_preparacoes_service import get_historico_preparacoes_global


def _make_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return SessionLocal()


def test_historico_preparacoes_banco_vazio():
    db = _make_db()
    try:
        res = get_historico_preparacoes_global(db, hoje=date(2026, 12, 1))
        rg = res["resumo_global"]
        assert rg["total_preparacoes"] == 0
        assert rg["horas_liquidas_totais"] == 0.0
        assert rg["dias_estudados_unicos"] == 0
        assert rg["total_questoes"] == 0
        assert rg["aproveitamento_global"] == 0.0
        assert rg["streak_atual_global"] == 0
        assert rg["maior_streak_global"] == 0
        assert res["preparacoes"] == []
        assert res["melhores_disciplinas"] == []
        assert res["piores_disciplinas"] == []
    finally:
        db.close()


def test_historico_preparacoes_consolidacao_global_e_rankings():
    db = _make_db()
    try:
        hoje = date(2026, 12, 1)

        # Preparação 1 (Ativa)
        ed1 = Edital(nome="SEFAZ AL", orgao="SEFAZ", cargo="Auditor TI", encerrado=False)
        # Preparação 2 (Encerrada com aprovação)
        ed2 = Edital(nome="TCU 2025", orgao="TCU", cargo="AUFC", encerrado=True)
        db.add_all([ed1, ed2])
        db.flush()

        # Disciplinas Edital 1 (inclui REVISAO_ANKI que não deve poluir ranking de disciplinas/edital)
        d1_port = Disciplina(edital_id=ed1.id, nome="Língua Portuguesa", categoria="TEORICA_DIREITO")
        d1_dir = Disciplina(edital_id=ed1.id, nome="Direito Tributário", categoria="TEORICA_DIREITO")
        d1_anki = Disciplina(edital_id=ed1.id, nome="Revisão Anki", categoria="REVISAO_ANKI")

        # Disciplinas Edital 2 (Português com grafia diferente para testar normalização global)
        d2_port = Disciplina(edital_id=ed2.id, nome="LINGUA PORTUGUESA", categoria="TEORICA_DIREITO")
        d2_ti = Disciplina(edital_id=ed2.id, nome="Engenharia de Software", categoria="EXATAS_LOGICA")
        db.add_all([d1_port, d1_dir, d1_anki, d2_port, d2_ti])
        db.flush()

        # Tópicos: Edital 1 tem 4 tópicos (2 concluídos = 50%), Edital 2 tem 2 tópicos (2 concluídos = 100%)
        db.add_all([
            Topico(disciplina_id=d1_port.id, titulo="T1", concluido=True),
            Topico(disciplina_id=d1_port.id, titulo="T2", concluido=False),
            Topico(disciplina_id=d1_dir.id, titulo="T3", concluido=True),
            Topico(disciplina_id=d1_dir.id, titulo="T4", concluido=False),
            Topico(disciplina_id=d1_anki.id, titulo="Anki Card", concluido=False),
            Topico(disciplina_id=d2_port.id, titulo="T5", concluido=True),
            Topico(disciplina_id=d2_ti.id, titulo="T6", concluido=True),
        ])

        # Resultado oficial no Edital 2
        db.add(ResultadoConcurso(
            edital_id=ed2.id,
            nota_final=92.0,
            nota_corte=85.0,
            nota_minima_aprovados=85.0,
            nota_maxima_aprovados=98.0,
            posicao=5,
            total_vagas=20,
            resultado_final="Aprovado",
            data_encerramento=datetime(2025, 11, 15, 12, 0, 0),
        ))

        # Sessões (com sobreposição de datas para validar dias únicos e streaks)
        db.add_all([
            # Edital 1: dias hoje, ontem e anteontem (streak 3)
            SessaoEstudo(
                disciplina_id=d1_port.id,
                data=hoje,
                tempo_estudado_minutos=60,
                qtd_questoes_total=20,
                qtd_acertos=18,
                qtd_erros=2,
            ),
            SessaoEstudo(
                disciplina_id=d1_dir.id,
                data=hoje - timedelta(days=1),
                tempo_estudado_minutos=90,
                qtd_questoes_total=20,
                qtd_acertos=10,
                qtd_erros=10,
            ),
            SessaoEstudo(
                disciplina_id=d1_anki.id,
                data=hoje - timedelta(days=2),
                tempo_estudado_minutos=30,
                qtd_questoes_total=0,
                qtd_acertos=0,
                qtd_erros=0,
            ),
            # Edital 2: mesma data de hoje + 10 dias atrás
            SessaoEstudo(
                disciplina_id=d2_port.id,
                data=hoje,
                tempo_estudado_minutos=60,
                qtd_questoes_total=30,
                qtd_acertos=27,
                qtd_erros=3,
            ),
            SessaoEstudo(
                disciplina_id=d2_ti.id,
                data=hoje - timedelta(days=10),
                tempo_estudado_minutos=120,
                qtd_questoes_total=50,
                qtd_acertos=45,
                qtd_erros=5,
            ),
        ])
        db.commit()

        res = get_historico_preparacoes_global(db, hoje=hoje)
        rg = res["resumo_global"]

        assert rg["total_preparacoes"] == 2
        assert rg["preparacoes_ativas"] == 1
        assert rg["preparacoes_encerradas"] == 1
        assert rg["minutos_totais"] == 360
        assert rg["horas_liquidas_totais"] == 6.0
        # Datas únicas: hoje, ontem, anteontem, hoje-10 => 4 dias
        assert rg["dias_estudados_unicos"] == 4
        assert rg["streak_atual_global"] == 3
        assert rg["maior_streak_global"] == 3
        # Questões globais: 20 + 20 + 0 + 30 + 50 = 120 | Acertos: 18 + 10 + 0 + 27 + 45 = 100
        assert rg["total_questoes"] == 120
        assert rg["total_acertos"] == 100
        assert rg["total_erros"] == 20
        assert rg["aproveitamento_global"] == 83.3
        # Tópicos globais (sem REVISAO_ANKI): 4 + 2 = 6 | Concluídos: 2 + 2 = 4
        assert rg["total_topicos_globais"] == 6
        assert rg["topicos_concluidos_globais"] == 4
        assert rg["cobertura_media_editais_perc"] == 75.0  # média de 50% e 100%
        assert rg["total_aprovacoes"] == 1
        # Disciplinas únicas (sem REVISAO_ANKI e com Português unificado): 3
        assert rg["total_disciplinas_unicas"] == 3

        # Melhor preparação deve ser TCU 2025 (90% aproveitamento e 100% edital visto)
        assert res["ranking_preparacoes"][0]["nome"] == "TCU 2025"
        assert res["destaques_preparacoes"]["maior_cobertura_edital"]["nome"] == "TCU 2025"
        assert res["destaques_preparacoes"]["maior_cobertura_edital"]["valor"] == 100.0

        # Pior disciplina global deve ser Direito Tributário (50%)
        assert res["piores_disciplinas"][0]["nome"] == "Direito Tributário"
        assert res["piores_disciplinas"][0]["aproveitamento_perc"] == 50.0

        # Língua Portuguesa consolidou 2 preparações (20 + 30 = 50 questões, 45 acertos = 90%)
        port = next(d for d in res["disciplinas_globais"] if "portuguesa" in d["nome"].lower())
        assert port["nome"] == "Língua Portuguesa"
        assert port["qtd_preparacoes"] == 2
        assert port["total_questoes"] == 50
        assert port["total_acertos"] == 45
        assert port["aproveitamento_perc"] == 90.0

        # Séries temporais
        assert len(res["evolucao_mensal"]) >= 1
        assert len(res["distribuicao_dia_semana"]) == 7
    finally:
        db.close()


def test_endpoint_historico_preparacoes_http_200():
    db = _make_db()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    prev_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        resp = client.get("/api/dashboard/historico-preparacoes")
        assert resp.status_code == 200
        body = resp.json()
        assert "resumo_global" in body
        assert "preparacoes" in body
        assert "ranking_preparacoes" in body
        assert "melhores_disciplinas" in body
        assert "piores_disciplinas" in body
        assert "disciplinas_globais" in body
        assert "evolucao_mensal" in body
        assert "distribuicao_dia_semana" in body
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        else:
            app.dependency_overrides.pop(get_db, None)
        db.close()


def test_historico_preparacoes_conta_topicos_vistos_em_sessoes():
    db = _make_db()
    try:
        ed = Edital(nome="SEFAZ AL", orgao="SEFAZ", cargo="Auditor TI", encerrado=False)
        db.add(ed)
        db.flush()

        disc = Disciplina(edital_id=ed.id, nome="Auditoria", categoria="TEORICA_DIREITO")
        db.add(disc)
        db.flush()

        t1 = Topico(disciplina_id=disc.id, titulo="T1", concluido=False)
        t2 = Topico(disciplina_id=disc.id, titulo="T2", concluido=False)
        t3 = Topico(disciplina_id=disc.id, titulo="T3", concluido=True)
        t4 = Topico(disciplina_id=disc.id, titulo="T4", concluido=False)
        db.add_all([t1, t2, t3, t4])
        db.flush()

        # Sessão estudou t1 e t2 (mesmo sem concluido=True)
        db.add_all([
            SessaoEstudo(disciplina_id=disc.id, topico_id=t1.id, data=date(2026, 12, 1), tempo_estudado_minutos=120),
            SessaoEstudo(disciplina_id=disc.id, topico_id=t2.id, data=date(2026, 12, 2), tempo_estudado_minutos=90),
        ])
        db.commit()

        res = get_historico_preparacoes_global(db, hoje=date(2026, 12, 2))
        prep = res["preparacoes"][0]
        assert prep["total_topicos"] == 4
        assert prep["topicos_concluidos"] == 3  # t1, t2 (via sessão) + t3 (via concluido=True)
        assert prep["edital_visto_perc"] == 75.0
        assert prep["horas_estudadas"] == 3.5
    finally:
        db.close()
