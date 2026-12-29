(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);

  function pace(activity) {
    const km = Number(activity.distancia_metros || 0) / 1000;
    const seconds = Number(activity.tempo_segundos || 0);
    if (km <= 0 || seconds <= 0) return "--:--";
    const total = Math.round(seconds / km);
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  }

  function duration(seconds) {
    const n = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const s = n % 60;
    return h ? h + "h " + String(m).padStart(2,"0") + "min" : m + "min " + String(s).padStart(2,"0") + "s";
  }

  function distance(meters) {
    return (Number(meters || 0) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " km";
  }

  function dateLabel(value) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "Data não informada" : d.toLocaleDateString("pt-BR");
  }

  function renderResumo(runs) {
    const el = $("performanceResumo");
    if (!el) return;
    if (!runs.length) {
      el.innerHTML = '<div class="performance-vazio"><strong>Seu primeiro treino começa aqui.</strong><p>Depois de salvar uma corrida, seus números e sua evolução aparecerão nesta tela.</p></div>';
      return;
    }
    const totalKm = runs.reduce((sum, a) => sum + Number(a.distancia_metros || 0), 0) / 1000;
    const totalSeconds = runs.reduce((sum, a) => sum + Number(a.tempo_segundos || 0), 0);
    const best = [...runs].filter(a => Number(a.distancia_metros) > 0 && Number(a.tempo_segundos) > 0)
      .sort((a,b) => Number(a.tempo_segundos)/Number(a.distancia_metros) - Number(b.tempo_segundos)/Number(b.distancia_metros))[0];
    el.innerHTML = '<div class="performance-kpis">' +
      '<article><span>Corridas</span><strong>' + runs.length + '</strong></article>' +
      '<article><span>Distância total</span><strong>' + totalKm.toLocaleString("pt-BR",{maximumFractionDigits:1}) + ' km</strong></article>' +
      '<article><span>Tempo total</span><strong>' + escapeHtml(duration(totalSeconds)) + '</strong></article>' +
      '</div>' +
      (best ? '<div class="performance-destaque"><span>MENOR RITMO REGISTRADO</span><strong>' + pace(best) + ' <small>/km</small></strong><small>' + distance(best.distancia_metros) + ' · ' + dateLabel(best.data) + '</small></div>' : '');
  }

  function renderGrafico(runs) {
    const el = $("performanceGrafico");
    if (!el) return;
    const recent = [...runs].slice(0, 8).reverse().filter(a => Number(a.distancia_metros) > 0 && Number(a.tempo_segundos) > 0);
    if (!recent.length) { el.innerHTML = '<p class="vazio">Ainda não há dados suficientes para montar o gráfico.</p>'; return; }
    const paces = recent.map(a => Number(a.tempo_segundos) / (Number(a.distancia_metros)/1000));
    const max = Math.max(...paces);
    const min = Math.min(...paces);
    el.innerHTML = recent.map((a, i) => {
      const value = paces[i];
      const width = max === min ? 72 : 24 + ((max - value) / (max - min)) * 68;
      return '<div class="performance-barra-linha"><span>' + dateLabel(a.data) + '</span><div class="performance-trilho"><i style="width:' + width.toFixed(1) + '%"></i></div><strong>' + pace(a) + '</strong></div>';
    }).join("");
  }

  function renderComparacao(runs) {
    const el = $("performanceComparacao");
    if (!el) return;
    const valid = runs.filter(a => Number(a.distancia_metros) >= 1000 && Number(a.tempo_segundos) > 0);
    let pair = null;
    for (let i = 0; i < valid.length && !pair; i++) {
      for (let j = i + 1; j < valid.length; j++) {
        const d1 = Number(valid[i].distancia_metros), d2 = Number(valid[j].distancia_metros);
        if (Math.abs(d1-d2) / Math.max(d1,d2) <= 0.05) { pair = [valid[j], valid[i]]; break; }
      }
    }
    if (!pair) {
      el.innerHTML = '<div class="performance-vazio"><strong>Continue registrando seus treinos.</strong><p>Quando você tiver duas corridas com distâncias próximas, vamos comparar os tempos e o ritmo.</p></div>';
      return;
    }
    const [oldRun, newRun] = pair;
    const diff = Number(oldRun.tempo_segundos) - Number(newRun.tempo_segundos);
    const improved = diff > 0;
    const delta = Math.abs(diff);
    el.innerHTML = '<div class="performance-comparacao">' +
      '<div><span>Treino anterior</span><strong>' + escapeHtml(duration(oldRun.tempo_segundos)) + '</strong><small>' + distance(oldRun.distancia_metros) + ' · ritmo ' + pace(oldRun) + '/km</small></div>' +
      '<div><span>Treino mais recente</span><strong>' + escapeHtml(duration(newRun.tempo_segundos)) + '</strong><small>' + distance(newRun.distancia_metros) + ' · ritmo ' + pace(newRun) + '/km</small></div>' +
      '<p class="' + (improved ? 'performance-melhorou' : 'performance-atencao') + '">' +
      (diff === 0 ? 'Mesmo tempo nos dois treinos.' : improved ? 'Você concluiu em ' + escapeHtml(duration(delta)) + ' a menos!' : 'Este treino levou ' + escapeHtml(duration(delta)) + ' a mais.') +
      '</p></div>';
  }

  async function carregar() {
    const el = $("performanceResumo");
    if (el) el.innerHTML = '<p class="vazio">Carregando suas estatísticas...</p>';
    const client = window.supabaseClient;
    if (!client) { if (el) el.innerHTML = '<p class="vazio">Não foi possível conectar ao histórico.</p>'; return; }
    try {
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      if (!auth?.user) throw new Error("Sessão não encontrada.");
      const { data, error } = await client.from("atividades")
        .select("id,tipo,distancia_metros,tempo_segundos,data")
        .eq("usuario_id", auth.user.id).eq("tipo", "corrida")
        .order("data", { ascending: false }).limit(500);
      if (error) throw error;
      const runs = (data || []).filter(a => Number(a.distancia_metros) > 0 && Number(a.tempo_segundos) > 0);
      renderResumo(runs); renderGrafico(runs); renderComparacao(runs);
    } catch (error) {
      console.error("RunWorld Performance:", error);
      if (el) el.innerHTML = '<p class="vazio">Não foi possível carregar seus dados agora. Tente novamente.</p>';
    }
  }

  function abrir() {
    if (typeof window.abrirTela === "function") window.abrirTela("telaPerformance");
    carregar();
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("abrirPerformance")?.addEventListener("click", abrir);
    $("abrirPerformancePerfil")?.addEventListener("click", abrir);
    $("voltarPerformance")?.addEventListener("click", () => window.voltarParaMapa?.());
  });
  window.RunWorldPerformance = { carregar };
})();