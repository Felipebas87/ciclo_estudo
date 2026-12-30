import pytest
from fastapi.testclient import TestClient
from app.main import app


@pytest.fixture(autouse=True)
def restaurar_db():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


client = TestClient(app)


def test_estatisticas_e_materias_tec():
    resp = client.get("/api/tec/estatisticas?edital_id=1")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_materias"] >= 20
    assert data["total_assuntos"] >= 3000
    assert data["total_vinculos"] >= 300

    resp_mat = client.get("/api/tec/materias")
    assert resp_mat.status_code == 200
    materias = resp_mat.json()
    assert len(materias) >= 20
    assert any("Segurança da Informação" in m["nome"] for m in materias)


def test_busca_arvore_tec_firewall():
    resp = client.get("/api/tec/arvore", params={"q": "Firewall", "apenas_assuntos": True})
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) > 0
    assert any("Firewall" in it["nome"] for it in items)


def test_obter_link_topico_e_vinculo_manual():
    # Tópico 302 = "5.1 Firewall e web application firewall (WAF)"
    resp = client.get("/api/tec/topico/302/link")
    assert resp.status_code == 200
    body = resp.json()
    vinculo = body["vinculo"]
    assert vinculo["vinculado"] is True
    assert "tecconcursos.com.br/materias/" in vinculo["url_assunto"]
    assert vinculo["banca_tec_id"] == 4
    assert len(body["sugestoes"]) > 0

    # Testar associação do caderno real 107798461
    resp_assoc = client.post(
        "/api/tec/topico/302/associar-caderno",
        json={
            "caderno_url_ou_id": "https://www.tecconcursos.com.br/questoes/cadernos/107798461",
            "pasta_nome": "Sefaz Alagoas Auditor TI"
        }
    )
    assert resp_assoc.status_code == 200
    assoc_data = resp_assoc.json()
    assert assoc_data["caderno_id"] == "107798461"
    assert assoc_data["url_caderno_criado"] == "https://www.tecconcursos.com.br/questoes/cadernos/107798461"
    assert assoc_data["vinculo"]["url_tec"] == "https://www.tecconcursos.com.br/questoes/cadernos/107798461"
    assert assoc_data["vinculo"]["tem_caderno_gerado"] is True

    # Fixar manualmente nó TEC e validar persistência
    tec_taxonomia_id_original = vinculo["tec_taxonomia_id"]
    resp_post = client.post(
        "/api/tec/topico/302/vincular",
        json={"tec_taxonomia_id": tec_taxonomia_id_original}
    )
    assert resp_post.status_code == 200
    v_manual = resp_post.json()
    assert v_manual["tipo_vinculo"] == "MANUAL"
    assert v_manual["confianca_score"] == 1.0
    assert v_manual["validado"] is True


def test_status_sessao_tec():
    resp = client.get("/api/tec/status-sessao")
    assert resp.status_code == 200
    data = resp.json()
    assert "autenticado" in data
    assert data["pasta_padrao"] == "Sefaz Alagoas Auditor TI"
    assert "email_configurado" in data


def test_ciclo_ativo_e_edital_verticalizado_expoem_tec_vinculo():
    resp_ciclo = client.get("/api/ciclos/ativo")
    assert resp_ciclo.status_code == 200
    ciclo = resp_ciclo.json()
    if ciclo and ciclo.get("blocos"):
        blocos_com_topico = [b for b in ciclo["blocos"] if b.get("proximo_topico")]
        assert len(blocos_com_topico) > 0
        for b in blocos_com_topico:
            tv = b["proximo_topico"].get("tec_vinculo")
            assert tv is not None
            assert tv.get("url_tec", "").startswith("https://www.tecconcursos.com.br/")

    resp_vert = client.get("/api/dashboard/edital-verticalizado?edital_id=1")
    assert resp_vert.status_code == 200
    vert = resp_vert.json()
    assert len(vert.get("TRILHA_COMPLETA", [])) > 0
    primeiro_topico = vert["TRILHA_COMPLETA"][0]["topicos"][0]
    assert "tec_vinculo" in primeiro_topico
    assert primeiro_topico["tec_vinculo"]["vinculado"] is True


def test_dois_comportamentos_link_tec():
    # Comportamento 1: Sem caderno vinculado manualmente -> abre direto a matéria com exercícios e banca
    resp_del = client.delete("/api/tec/topico/302/caderno")
    assert resp_del.status_code == 200
    del_data = resp_del.json()
    assert del_data["sucesso"] is True
    vinculo_sem_caderno = del_data["vinculo"]
    assert vinculo_sem_caderno["caderno_id"] is None
    assert vinculo_sem_caderno["tem_caderno_gerado"] is False
    assert "/aulas/materias/" in vinculo_sem_caderno["url_tec"]
    assert "exercicio=1" in vinculo_sem_caderno["url_tec"]
    assert "filtroBanca=4" in vinculo_sem_caderno["url_tec"]

    # Comportamento 2: Com caderno inserido manualmente -> abre o link oficial do caderno
    resp_assoc = client.post(
        "/api/tec/topico/302/associar-caderno",
        json={"caderno_url_ou_id": "107798461", "pasta_nome": "Sefaz Alagoas Auditor TI"}
    )
    assert resp_assoc.status_code == 200
    vinculo_com_caderno = resp_assoc.json()["vinculo"]
    assert vinculo_com_caderno["caderno_id"] == "107798461"
    assert vinculo_com_caderno["tem_caderno_gerado"] is True
    assert vinculo_com_caderno["url_tec"] == "https://www.tecconcursos.com.br/questoes/cadernos/107798461"


def test_reconciliar_edital_endpoint():
    resp = client.post("/api/tec/reconciliar/1?usar_ia=false")
    assert resp.status_code == 200
    data = resp.json()
    assert "mensagem" in data
    assert "matching" in data
    m = data["matching"]
    assert m["total_topicos"] > 0
    assert m["alta_confianca_85"] > 0


def test_diagnostico_arvore_e_busca_fraude():
    resp_diag = client.get("/api/tec/diagnostico-arvore")
    assert resp_diag.status_code == 200
    diag = resp_diag.json()
    assert diag["status"] == "ok"
    assert diag["total_nos"] >= 4056
    assert diag["total_materias"] >= 20
    assert diag["total_vinculos"] >= 300
    assert diag["fraude_e_erro_encontrado"] is True
    assert diag["fraude_e_erro_detalhes"]["nome"] == "Fraude e Erro (Auditoria)"

    resp_busca = client.get("/api/tec/arvore", params={"q": "fraude", "apenas_assuntos": True})
    assert resp_busca.status_code == 200
    itens = resp_busca.json()
    assert len(itens) >= 1
    assert any("Fraude e Erro" in it["nome"] for it in itens)


def test_caderno_manual_sem_vinculo_usa_nome_do_topico():
    from app.database import SessionLocal
    from app.models.topico import Topico
    from app.models.tec_taxonomia import TecTaxonomia, TopicoEstudoTecDePara

    with SessionLocal() as db:
        topico = (
            db.query(Topico)
            .filter(Topico.id == 196)  # 1 Sistema Tributário Nacional
            .first()
        )
        assert topico is not None
        titulo_topico = topico.titulo
        vinculo_orig = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
        orig_backup = None
        if vinculo_orig:
            orig_backup = {
                "tec_taxonomia_id": vinculo_orig.tec_taxonomia_id,
                "tipo_vinculo": vinculo_orig.tipo_vinculo,
                "confianca_score": vinculo_orig.confianca_score,
                "validado": vinculo_orig.validado,
                "caderno_id": vinculo_orig.caderno_id,
                "url_caderno_criado": vinculo_orig.url_caderno_criado,
                "pasta_tec_nome": vinculo_orig.pasta_tec_nome,
            }
            db.delete(vinculo_orig)
            db.commit()

    try:
        # 1. Associar caderno manual a tópico sem vínculo não deve usar 'Matemática Financeira'
        resp = client.post(
            "/api/tec/topico/196/associar-caderno",
            json={"caderno_url_ou_id": "112761705", "pasta_nome": "Sefaz Alagoas Auditor TI"}
        )
        assert resp.status_code == 200
        dados = resp.json()
        v = dados["vinculo"]
        assert v["vinculado"] is True
        assert v["tec_id"] is None
        assert v["tec_taxonomia_id"] is None
        assert v["nome_assunto_tec"] == titulo_topico
        assert "Matemática Financeira" not in (v["nome_assunto_tec"] or "")
        assert "Matemática Financeira" not in (v["caminho_completo"] or "")
        assert v["caderno_id"] == "112761705"
        assert v["tem_caderno_gerado"] is True
        assert v["total_questoes"] == 0

        # 2. Simula registro legado corrompido (tec_id=20 'Matemática Financeira')
        with SessionLocal() as db:
            mat_fin = db.query(TecTaxonomia).filter(TecTaxonomia.tec_id == 20, TecTaxonomia.is_materia == True).first()
            assert mat_fin is not None
            v_db = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
            v_db.tec_taxonomia_id = mat_fin.id
            db.commit()

        resp_link = client.get("/api/tec/topico/196/link")
        assert resp_link.status_code == 200
        v_legado = resp_link.json()["vinculo"]
        assert v_legado["tec_id"] is None
        assert v_legado["nome_assunto_tec"] == titulo_topico
        assert "Matemática Financeira" not in (v_legado["nome_assunto_tec"] or "")
        assert v_legado["caderno_id"] == "112761705"

        # 3. Remover caderno manual sem nó TEC remove o registro completamente
        resp_del = client.delete("/api/tec/topico/196/caderno")
        assert resp_del.status_code == 200
        assert resp_del.json()["vinculo"]["caderno_id"] is None
        assert resp_del.json()["vinculo"]["vinculado"] is False
    finally:
        with SessionLocal() as db:
            atual = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
            if atual:
                db.delete(atual)
                db.commit()
            if orig_backup:
                db.add(TopicoEstudoTecDePara(topico_id=196, **orig_backup))
                db.commit()


def test_vincular_multiplos_assuntos_tec():
    from app.database import SessionLocal
    from app.models.tec_taxonomia import TecTaxonomia, TopicoEstudoTecDePara

    with SessionLocal() as db:
        assuntos = (
            db.query(TecTaxonomia)
            .filter(TecTaxonomia.is_materia == False, TecTaxonomia.ativo == True)
            .limit(2)
            .all()
        )
        assert len(assuntos) == 2
        id1, id2 = assuntos[0].id, assuntos[1].id
        tec1, tec2 = assuntos[0].tec_id, assuntos[1].tec_id

        vinculo_orig = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
        orig_backup = None
        if vinculo_orig:
            orig_backup = {
                "tec_taxonomia_id": vinculo_orig.tec_taxonomia_id,
                "tipo_vinculo": vinculo_orig.tipo_vinculo,
                "confianca_score": vinculo_orig.confianca_score,
                "validado": vinculo_orig.validado,
                "caderno_id": vinculo_orig.caderno_id,
                "url_caderno_criado": vinculo_orig.url_caderno_criado,
                "pasta_tec_nome": vinculo_orig.pasta_tec_nome,
                "assuntos_extras_json": vinculo_orig.assuntos_extras_json,
            }
            db.delete(vinculo_orig)
            db.commit()

    try:
        # 1. Vincular 2 assuntos de uma vez
        resp = client.post(
            "/api/tec/topico/196/vincular-multiplos",
            json={"tec_taxonomia_ids": [id1, id2]}
        )
        assert resp.status_code == 200
        v = resp.json()
        assert v["vinculado"] is True
        assert len(v["assuntos_vinculados"]) == 2
        assert f"assunto_ids[]={tec1}" in v["url_filtro_multiplos"]
        assert f"assunto_ids[]={tec2}" in v["url_filtro_multiplos"]

        # 2. Remover apenas o primeiro assunto; o segundo deve permanecer como principal
        resp_del = client.delete(f"/api/tec/topico/196/vincular/{id1}")
        assert resp_del.status_code == 200
        v2 = resp_del.json()["vinculo"]
        assert len(v2["assuntos_vinculados"]) == 1
        assert v2["assuntos_vinculados"][0]["id"] == id2
        assert v2["tec_taxonomia_id"] == id2
    finally:
        with SessionLocal() as db:
            atual = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
            if atual:
                db.delete(atual)
                db.commit()
            if orig_backup:
                db.add(TopicoEstudoTecDePara(topico_id=196, **orig_backup))
                db.commit()


def test_link_teoria_custom_e_fallback_tec():
    from app.database import SessionLocal
    from app.models.tec_taxonomia import TopicoEstudoTecDePara

    with SessionLocal() as db:
        vinculo_orig = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
        orig_backup = None
        if vinculo_orig:
            orig_backup = {
                "tec_taxonomia_id": vinculo_orig.tec_taxonomia_id,
                "tipo_vinculo": vinculo_orig.tipo_vinculo,
                "confianca_score": vinculo_orig.confianca_score,
                "validado": vinculo_orig.validado,
                "caderno_id": vinculo_orig.caderno_id,
                "url_caderno_criado": vinculo_orig.url_caderno_criado,
                "pasta_tec_nome": vinculo_orig.pasta_tec_nome,
                "assuntos_extras_json": vinculo_orig.assuntos_extras_json,
                "url_teoria_custom": vinculo_orig.url_teoria_custom,
            }
            db.delete(vinculo_orig)
            db.commit()

    try:
        # 1. Sem teoria customizada -> fallback para o TEC Concursos
        r0 = client.get("/api/tec/topico/196/link")
        assert r0.status_code == 200
        v0 = r0.json()["vinculo"]
        assert v0["url_teoria_custom"] is None
        assert "tecconcursos.com.br" in v0["url_assunto"]

        # 2. Salvar link personalizado (adiciona https:// se faltar)
        r1 = client.post(
            "/api/tec/topico/196/teoria",
            json={"url_teoria": "estrategiaconcursos.com.br/aula/contabilidade-01"}
        )
        assert r1.status_code == 200
        v1 = r1.json()["vinculo"]
        assert v1["url_teoria_custom"] == "https://estrategiaconcursos.com.br/aula/contabilidade-01"
        assert v1["url_assunto"] == "https://estrategiaconcursos.com.br/aula/contabilidade-01"

        # 3. Remover link personalizado -> volta automaticamente para o TEC
        r2 = client.delete("/api/tec/topico/196/teoria")
        assert r2.status_code == 200
        v2 = r2.json()["vinculo"]
        assert v2["url_teoria_custom"] is None
        assert "tecconcursos.com.br" in v2["url_assunto"]
    finally:
        with SessionLocal() as db:
            atual = db.query(TopicoEstudoTecDePara).filter(TopicoEstudoTecDePara.topico_id == 196).first()
            if atual:
                db.delete(atual)
                db.commit()
            if orig_backup:
                db.add(TopicoEstudoTecDePara(topico_id=196, **orig_backup))
                db.commit()




