
import os
import json
import hmac
import firebase_admin

from firebase_admin import credentials, messaging
from supabase import create_client


def validar_segredo(valor):
    segredo = os.getenv("RUNWORLD_PUSH_WEBHOOK_SECRET", "")

    return bool(
        segredo
        and valor
        and hmac.compare_digest(valor, segredo)
    )


def obter_firebase():
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    dados = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")

    if not dados:
        raise RuntimeError(
            "Credencial Firebase não configurada no servidor."
        )

    try:
        conta = json.loads(dados)
        credencial = credentials.Certificate(conta)
        return firebase_admin.initialize_app(credencial)

    except Exception as erro:
        raise RuntimeError(
            "Não foi possível inicializar o Firebase."
        ) from erro


def enviar_push_para_usuario(
    usuario_id,
    titulo,
    mensagem,
    notificacao_id=None,
    tipo=None
):
    url = os.getenv("SUPABASE_URL")
    chave = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not url or not chave:
        raise RuntimeError(
            "Credenciais do Supabase não configuradas."
        )

    supabase = create_client(url, chave)

    resposta = (
        supabase
        .table("dispositivos_push")
        .select("token")
        .eq("usuario_id", usuario_id)
        .execute()
    )

    tokens = list(dict.fromkeys(
        item["token"]
        for item in (resposta.data or [])
        if item.get("token")
    ))

    if not tokens:
        return {
            "enviadas": 0,
            "falhas": 0,
            "sem_dispositivos": True
        }

    firebase = obter_firebase()

    total_enviadas = 0
    total_falhas = 0

    for inicio in range(0, len(tokens), 500):
        grupo = tokens[inicio:inicio + 500]

        dados = {}

        if notificacao_id:
            dados["notification_id"] = str(notificacao_id)

        if tipo:
            dados["tipo"] = str(tipo)

        notificacao = messaging.MulticastMessage(
            tokens=grupo,
            notification=messaging.Notification(
                title=titulo,
                body=mensagem
            ),
            data=dados,
            android=messaging.AndroidConfig(
                priority="high"
            )
        )

        resultado = messaging.send_each_for_multicast(
            notificacao,
            app=firebase
        )

        total_enviadas += resultado.success_count
        total_falhas += resultado.failure_count

    return {
        "enviadas": total_enviadas,
        "falhas": total_falhas,
        "sem_dispositivos": False
    }
