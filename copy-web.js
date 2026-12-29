"use strict";

const fs = require("fs");
const path = require("path");

const raiz = __dirname;
const destino = path.join(raiz, "www");

// Somente arquivos necessários para a versão web/PWA.
// O bundle push-notificacoes.js é gerado depois por build-push.js.
const arquivosPermitidos = [
    "IMG-20260923-WA4190.jpg",
    "IMG-20261022-WA2582.jpg",
    "VID-20261001-WA7966.mp4",
    "logo_animacao.mp4",
    "animacao.html",
    "app.js",
    "cadastro.css",
    "cadastro.html",
    "config.js",
    "icon-192.png",
    "icon-512.png",
    "index.html",
    "inicio.html",
    "login.css",
    "login.html",
    "manifest.json",
    "notificacoes.js",
    "performance.js",
    "mensagens-rapidas.js",
    "recuperar-senha.html",
    "redefinir-senha.html",
    "service-worker.js",
    "shop.css",
    "shop.js",
    "style.css"
];

try {
    console.log("Preparando arquivos públicos do RunWorld...");

    const ausentes = arquivosPermitidos.filter((nome) => {
        const caminho = path.join(raiz, nome);
        return !fs.existsSync(caminho) || !fs.statSync(caminho).isFile();
    });

    if (ausentes.length > 0) {
        throw new Error(
            "Arquivos obrigatórios ausentes: " + ausentes.join(", ")
        );
    }

    // Recria somente a pasta www; os arquivos originais permanecem intactos.
    if (fs.existsSync(destino)) {
        fs.rmSync(destino, { recursive: true, force: true });
    }

    fs.mkdirSync(destino, { recursive: true });

    for (const nome of arquivosPermitidos) {
        fs.copyFileSync(
            path.join(raiz, nome),
            path.join(destino, nome)
        );
    }

    console.log("Arquivos públicos copiados com sucesso!");
    console.log("Total:", arquivosPermitidos.length);
    console.log("Destino:", destino);

} catch (erro) {
    console.error("Erro ao preparar o RunWorld:", erro);
    process.exit(1);
}
