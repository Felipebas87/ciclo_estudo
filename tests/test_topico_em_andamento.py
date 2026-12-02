from datetime import date, timedelta
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models.edital import Edital
from app.models.disciplina import Disciplina
from app.models.topico import Topico
from app.models.ciclo import CicloEstudos, BlocoCiclo
from app.services.roteiro_estudo_service import calcular_roteiro_estudo


def _criar_db_isolado():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionTesting = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return SessionTesting


def _seed_cenario(db):
    ed = Edital(nome="Edital Teste Foco", ativo=True, encerrado=False)
    db.add(ed)
    db.flush()

    disc = Disciplina(
        edital_id=ed.id,
        nome="Direito Tributário",
        categoria="TEORICA_DIREITO",
        grupo_conhecimento="ESPECIFICOS",
        incluir_no_ciclo=True,
        ordem_trilha=1,
    )
    db.add(disc)
    db.flush()

    t1 = Topico(disciplina_id=disc.id, titulo="10. Administração Tributária", ordem=10, ordem_trilha=1, prioridade=2)
    t2 = Topico(disciplina_id=disc.id, titulo="3. Tributos", ordem=3, ordem_trilha=2, prioridade=2)
    t3 = Topico(disciplina_id=disc.id, titulo="5. Código Tributário Nacional", ordem=5, ordem_trilha=3, prioridade=3)
    db.add_all([t1, t2, t3])
    db.flush()

    ciclo = CicloEstudos(
        edital_id=ed.id,
        nome="Ciclo Teste",
        ativo=True,
        bloco_atual_index=0,
    )
    db.add(ciclo)
    db.flush()

    bloco = BlocoCiclo(ciclo_id=ciclo.id, disciplina_id=disc.id, ordem=0, duracao_minutos=60, concluido=False)
    db.add(bloco)
    db.commit()
    return ed, disc, [t1, t2, t3], ciclo, bloco


def test_topico_em_andamento_persiste_em_banco_e_sincroniza_ciclo_e_missoes():
    SessionTesting = _criar_db_isolado()
    db = SessionTesting()
    try:
        ed, disc, topicos, ciclo, bloco = _seed_cenario(db)
        t1, t2, t3 = topicos

        def override_get_db():
            s = SessionTesting()
            try:
                yield s
            finally:
                s.close()

        app.dependency_overrides[get_db] = override_get_db
        client = TestClient(app)

        hoje = date(2026, 12, 2)
        data_prova = (hoje + timedelta(days=40)).isoformat()

        # 1. Registrar sessão no tópico t1 COM observação e retomar_topico_no_ciclo=True
        res = client.post(
            "/api/sessoes",
            json={
                "disciplina_id": disc.id,
                "bloco_ciclo_id": bloco.id,
                "topico_id": t1.id,
                "data": (hoje - timedelta(days=1)).isoformat(),
                "tempo_estudado_minutos": 60,
                "qtd_questoes_total": 20,
                "qtd_acertos": 15,
                "qtd_erros": 5,
                "observacoes": "Onde parei: divida ativa",
                "retomar_topico_no_ciclo": True,
                "avancar_ciclo": True,
            },
        )
        assert res.status_code == 200

        # Ciclo ativo em qualquer máquina deve apontar t1 em continuação
        r_ciclo = client.get("/api/ciclos/ativo")
        assert r_ciclo.status_code == 200
        prox = r_ciclo.json()["blocos"][0]["proximo_topico"]
        assert prox["id"] == t1.id
        assert prox["em_andamento_retomada"] is True

        # Missão do dia também deve repetir/continuar t1!
        db.expire_all()
        rot = calcular_roteiro_estudo(
            db=db,
            edital_id=ed.id,
            horas_por_dia_override=2.0,
            data_prova_override=data_prova,
            hoje_ref=hoje,
        )
        m1 = rot["agenda_hoje"]["missoes_hoje"][0]
        assert m1["topico_id"] == t1.id
        assert m1["em_andamento_retomada"] is True
        assert "Continuação" in m1["modo_estudo"]

        # Missão seguinte (2ª hora do mesmo dia) já avança para o próximo tópico inédito (t2)
        m2 = rot["agenda_hoje"]["missoes_hoje"][1]
        assert m2["topico_id"] == t2.id
        assert m2["em_andamento_retomada"] is False

        # 2. Registrar sessão no tópico t1 com retomar_topico_no_ciclo=False -> volta ao automático da trilha (t2)
        res2 = client.post(
            "/api/sessoes",
            json={
                "disciplina_id": disc.id,
                "bloco_ciclo_id": bloco.id,
                "topico_id": t1.id,
                "data": (hoje - timedelta(days=1)).isoformat(),
                "tempo_estudado_minutos": 60,
                "qtd_questoes_total": 20,
                "qtd_acertos": 18,
                "qtd_erros": 2,
                "observacoes": "Concluido com sucesso",
                "retomar_topico_no_ciclo": False,
                "avancar_ciclo": True,
            },
        )
        assert res2.status_code == 200

        r_ciclo2 = client.get("/api/ciclos/ativo")
        prox2 = r_ciclo2.json()["blocos"][0]["proximo_topico"]
        assert prox2["id"] == t2.id
        assert prox2["em_andamento_retomada"] is False

        db.expire_all()
        rot2 = calcular_roteiro_estudo(
            db=db,
            edital_id=ed.id,
            horas_por_dia_override=2.0,
            data_prova_override=data_prova,
            hoje_ref=hoje,
        )
        assert rot2["agenda_hoje"]["missoes_hoje"][0]["topico_id"] == t2.id
        assert rot2["agenda_hoje"]["missoes_hoje"][0]["em_andamento_retomada"] is False

        # 3. Seleção manual via endpoint PUT persiste no banco e reflete nas missões; limpar (null) volta ao automático
        r_pin = client.put(
            f"/api/editais/disciplinas/{disc.id}/topico-em-andamento",
            json={"topico_id": t3.id},
        )
        assert r_pin.status_code == 200
        assert r_pin.json()["topico_em_andamento_id"] == t3.id

        r_ciclo3 = client.get("/api/ciclos/ativo")
        assert r_ciclo3.json()["blocos"][0]["proximo_topico"]["id"] == t3.id
        assert r_ciclo3.json()["blocos"][0]["proximo_topico"]["em_andamento_retomada"] is True

        db.expire_all()
        rot3 = calcular_roteiro_estudo(
            db=db,
            edital_id=ed.id,
            horas_por_dia_override=2.0,
            data_prova_override=data_prova,
            hoje_ref=hoje,
        )
        assert rot3["agenda_hoje"]["missoes_hoje"][0]["topico_id"] == t3.id
        assert rot3["agenda_hoje"]["missoes_hoje"][0]["em_andamento_retomada"] is True
        # Não duplica t3 na 2ª missão — avança para t2
        assert rot3["agenda_hoje"]["missoes_hoje"][1]["topico_id"] == t2.id

        # Limpar foco volta ao automático (t2)
        r_unpin = client.put(
            f"/api/editais/disciplinas/{disc.id}/topico-em-andamento",
            json={"topico_id": None},
        )
        assert r_unpin.status_code == 200
        assert r_unpin.json()["topico_em_andamento_id"] is None

        # 4. Registrar sessão sem observação (mesmo com retomar_topico_no_ciclo=True) também limpa foco e segue automático
        client.put(f"/api/editais/disciplinas/{disc.id}/topico-em-andamento", json={"topico_id": t1.id})
        res3 = client.post(
            "/api/sessoes",
            json={
                "disciplina_id": disc.id,
                "bloco_ciclo_id": bloco.id,
                "topico_id": t2.id,
                "data": (hoje - timedelta(days=1)).isoformat(),
                "tempo_estudado_minutos": 60,
                "qtd_questoes_total": 10,
                "qtd_acertos": 8,
                "qtd_erros": 2,
                "observacoes": "",
                "retomar_topico_no_ciclo": True,
                "avancar_ciclo": True,
            },
        )
        assert res3.status_code == 200
        r_ciclo4 = client.get("/api/ciclos/ativo")
        prox4 = r_ciclo4.json()["blocos"][0]["proximo_topico"]
        assert prox4["id"] == t3.id
        assert prox4["em_andamento_retomada"] is False
    finally:
        app.dependency_overrides.clear()
        db.close()
