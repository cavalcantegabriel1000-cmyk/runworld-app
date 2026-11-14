
const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

async function compilarPush() {
    const pastaWww = path.join(__dirname, "www");

        if (!fs.existsSync(pastaWww)) {
                fs.mkdirSync(pastaWww, { recursive: true });
                    }

                        await esbuild.build({
                                entryPoints: ["push-notificacoes-src.js"],
                                        bundle: true,
                                                platform: "browser",
                                                        format: "iife",
                                                                outfile: path.join(pastaWww, "push-notificacoes.js"),
                                                                        sourcemap: false,
                                                                                minify: false
                                                                                    });

                                                                                        console.log("Plugin Push compilado com sucesso!");
                                                                                        }

                                                                                        compilarPush().catch((erro) => {
                                                                                            console.error("Erro ao compilar Push:", erro);
                                                                                                process.exit(1);
                                                                                                });
                                                                                                