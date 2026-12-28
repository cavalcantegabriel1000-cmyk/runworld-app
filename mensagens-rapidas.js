/* =====================================================
   RUNWORLD — MENSAGENS RÁPIDAS
   Envio, histórico recente e recebimento em tempo real.
   O RLS da tabela limita cada usuário às próprias conversas.
===================================================== */
(() => {
    "use strict";

    const FRASES = [
        "Olá!",
        "Bom treino!",
        "Vamos nessa!",
        "Vamos correr!",
        "Bora caminhar!",
        "Bora pedalar!",
        "Boa corrida!",
        "Estou chegando!",
        "Treino hoje?"
    ];

    let usuarioId = null;
    let canal = null;
    let mensagens = [];
    let inicializando = false;

    const supabase = () => window.supabaseClient || null;

    function avisar(texto) {
        if (typeof window.mostrarAviso === "function") {
            window.mostrarAviso(texto);
            return;
        }
        console.info("RunWorld Mensagens:", texto);
    }

    function formatarData(valor) {
        const data = new Date(valor);
        if (Number.isNaN(data.getTime())) return "";
        return data.toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function renderizar() {
        const lista = document.getElementById("listaMensagensRapidas");
        if (!lista) return;

        lista.replaceChildren();

        if (!mensagens.length) {
            const vazio = document.createElement("p");
            vazio.className = "mensagens-rapidas-vazio";
            vazio.textContent = "Suas mensagens recentes aparecerão aqui.";
            lista.appendChild(vazio);
            return;
        }

        mensagens.slice(0, 15).forEach(mensagem => {
            const item = document.createElement("article");
            item.className = "mensagem-rapida-item";

            const direcao = document.createElement("small");
            direcao.textContent = mensagem.remetente_id === usuarioId
                ? "Você enviou"
                : "Mensagem recebida";

            const texto = document.createElement("p");
            texto.textContent = mensagem.mensagem;

            const data = document.createElement("time");
            data.textContent = formatarData(mensagem.criada_em);

            item.append(direcao, texto, data);
            lista.appendChild(item);
        });
    }

    function adicionar(registro) {
        if (!registro || !registro.id) return;

        const existente = mensagens.some(item => String(item.id) === String(registro.id));
        if (!existente) mensagens.unshift(registro);

        mensagens.sort((a, b) =>
            Date.parse(b.criada_em || 0) - Date.parse(a.criada_em || 0)
        );
        mensagens = mensagens.slice(0, 30);
        renderizar();
    }

    async function marcarComoLida(id) {
        const db = supabase();
        if (!db || !usuarioId || !id) return;

        const { error } = await db
            .from("mensagens_rapidas")
            .update({ lida_em: new Date().toISOString() })
            .eq("id", id)
            .eq("destinatario_id", usuarioId)
            .is("lida_em", null);

        if (error) {
            console.warn("RunWorld: não foi possível marcar mensagem como lida:", error.message);
        }
    }

    async function carregar() {
        const db = supabase();
        if (!db || !usuarioId) return;

        const { data, error } = await db
            .from("mensagens_rapidas")
            .select("id, remetente_id, destinatario_id, mensagem, criada_em, lida_em")
            .order("criada_em", { ascending: false })
            .limit(30);

        if (error) {
            console.error("RunWorld: erro ao carregar mensagens rápidas:", error);
            avisar("Não foi possível carregar as mensagens agora.");
            return;
        }

        mensagens = data || [];
        renderizar();

        const naoLidas = mensagens.filter(item =>
            item.destinatario_id === usuarioId && !item.lida_em
        );

        for (const item of naoLidas) {
            await marcarComoLida(item.id);
            item.lida_em = new Date().toISOString();
        }
    }

    async function enviarRapida(destinatarioId, mensagem) {
        const db = supabase();
        const frase = String(mensagem || "");

        if (!db || !usuarioId || !destinatarioId) {
            avisar("Não foi possível identificar o destinatário.");
            return false;
        }

        if (!FRASES.includes(frase)) {
            avisar("Escolha uma das mensagens rápidas disponíveis.");
            return false;
        }

        if (destinatarioId === usuarioId) {
            avisar("Escolha outro corredor.");
            return false;
        }

        const { data, error } = await db
            .from("mensagens_rapidas")
            .insert({
                remetente_id: usuarioId,
                destinatario_id: destinatarioId,
                mensagem: frase
            })
            .select("id, remetente_id, destinatario_id, mensagem, criada_em, lida_em")
            .single();

        if (error) {
            console.error("RunWorld: erro ao enviar mensagem rápida:", error);
            avisar("Não foi possível enviar. Confira sua conexão e tente novamente.");
            return false;
        }

        adicionar(data);
        avisar("Mensagem rápida enviada!");
        return true;
    }

    async function conectarRealtime() {
        const db = supabase();
        if (!db || !usuarioId) return;

        if (canal) {
            await db.removeChannel(canal);
            canal = null;
        }

        canal = db
            .channel("runworld-mensagens-rapidas-" + usuarioId)
            .on("postgres_changes", {
                event: "INSERT",
                schema: "public",
                table: "mensagens_rapidas"
            }, async payload => {
                const registro = payload.new;
                if (!registro || (
                    registro.remetente_id !== usuarioId &&
                    registro.destinatario_id !== usuarioId
                )) return;

                adicionar(registro);

                if (registro.destinatario_id === usuarioId) {
                    avisar("Nova mensagem rápida: " + registro.mensagem);
                    await marcarComoLida(registro.id);
                }
            })
            .subscribe(status => {
                if (status === "SUBSCRIBED") {
                    console.info("RunWorld: mensagens rápidas em tempo real conectadas.");
                }
            });
    }

    async function inicializar(id) {
        if (inicializando) return;
        const novoId = String(id || "");
        if (!novoId) return;

        inicializando = true;
        try {
            if (usuarioId && usuarioId !== novoId && canal && supabase()) {
                await supabase().removeChannel(canal);
                canal = null;
            }

            usuarioId = novoId;
            await carregar();
            await conectarRealtime();
        } finally {
            inicializando = false;
        }
    }

    async function encerrar() {
        const db = supabase();
        if (canal && db) {
            await db.removeChannel(canal);
        }
        canal = null;
        usuarioId = null;
        mensagens = [];
        renderizar();
    }

    window.RunWorldMensagens = {
        frases: FRASES.slice(),
        inicializar,
        enviarRapida,
        encerrar,
        listar: () => mensagens.map(item => ({ ...item }))
    };
})();
