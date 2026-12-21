/* Manual Técnico — visualizador com zoom para os diagramas Mermaid.
 * Cada diagrama renderizado ganha um botão "Ampliar"; clicar abre um
 * visualizador em tela cheia com zoom (roda do mouse, pinça, botões, teclado)
 * e arraste para mover. Não depende de bibliotecas externas. */
(function () {
  'use strict';

  /* ---------- Tema Mermaid lido do style.css ----------
   * As cores vêm das variáveis CSS do :root (claro ou escuro), então trocar o tema do manual é trocar o
   * style.css. As páginas chamam window.manualMermaidConfig(dark) no DOMContentLoaded; este script é
   * carregado com defer, então já está definido nesse momento. */
  function cor(nome, reserva) {
    var valor = window.getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    return valor || reserva;
  }
  function temaDasVariaveis(dark) {
    var superficie = cor('--surface', dark ? '#1c1f24' : '#ffffff');
    var fundo = cor('--surface-2', dark ? '#121417' : '#f9fafb');
    var texto = cor('--text-strong', dark ? '#f1f3f5' : '#111418');
    var borda = cor('--border', dark ? '#2e333b' : '#dde1e6');
    var destaque = cor('--accent', dark ? '#7b93f0' : '#3b5bdb');
    var suave = cor('--accent-soft', 'rgba(59, 91, 219, 0.12)');
    var linha = cor('--muted', dark ? '#9aa2ad' : '#5f6672');
    return {
      darkMode: dark, fontFamily: cor('--sans', 'system-ui, sans-serif'), fontSize: '13px', background: superficie,
      primaryColor: fundo, primaryBorderColor: destaque, primaryTextColor: texto,
      secondaryColor: superficie, secondaryBorderColor: borda, tertiaryColor: fundo, tertiaryBorderColor: borda,
      lineColor: linha, textColor: texto, mainBkg: fundo, nodeBorder: destaque,
      clusterBkg: suave, clusterBorder: borda, edgeLabelBackground: superficie, titleColor: texto,
      actorBkg: fundo, actorBorder: destaque, actorTextColor: texto, actorLineColor: borda,
      signalColor: linha, signalTextColor: texto, labelBoxBkgColor: fundo, labelBoxBorderColor: destaque,
      labelTextColor: texto, loopTextColor: texto, noteBkgColor: cor('--note-bg', dark ? '#33290f' : '#fff4e0'),
      noteBorderColor: cor('--warn', '#e67700'), noteTextColor: texto,
      activationBkgColor: suave, activationBorderColor: destaque
    };
  }
  window.manualMermaidConfig = function (dark) {
    return { startOnLoad: true, securityLevel: 'strict', theme: 'base', themeVariables: temaDasVariaveis(dark) };
  };

  /* ---------- Menu lateral: destaca a seção visível ---------- */
  function iniciarMenuAtivo() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.toc a[href^="#"]'));
    var alvos = links.map(function (a) { return document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); });
    if (!links.length) { return; }
    var agendado = false;
    function marcar() {
      agendado = false;
      var limite = 140;
      var atual = 0;
      alvos.forEach(function (el, i) { if (el && el.getBoundingClientRect().top <= limite) { atual = i; } });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        for (var i = alvos.length - 1; i >= 0; i--) { if (alvos[i]) { atual = i; break; } }
      }
      links.forEach(function (a, i) {
        var ativo = i === atual;
        a.classList.toggle('ativo', ativo);
        if (ativo) { a.setAttribute('aria-current', 'location'); } else { a.removeAttribute('aria-current'); }
      });
    }
    window.addEventListener('scroll', function () {
      if (!agendado) { agendado = true; window.requestAnimationFrame(marcar); }
    }, { passive: true });
    marcar();
  }
  document.addEventListener('DOMContentLoaded', iniciarMenuAtivo);

  var ZOOM_MIN = 0.1;
  var ZOOM_MAX = 8;
  var PASSO = 1.25;

  var overlay, palco, conteudo, rotuloZoom, tituloEl;
  var estado = { escala: 1, x: 0, y: 0, largura: 0, altura: 0, ajustado: true };
  var ponteiros = new Map();
  var gesto = null;

  function criarOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'dz-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Diagrama ampliado');
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="dz-barra">' +
      '  <span class="dz-titulo"></span>' +
      '  <div class="dz-acoes">' +
      '    <button type="button" data-acao="menos" title="Diminuir (−)" aria-label="Diminuir zoom">−</button>' +
      '    <span class="dz-zoom" aria-live="polite">100%</span>' +
      '    <button type="button" data-acao="mais" title="Aumentar (+)" aria-label="Aumentar zoom">+</button>' +
      '    <button type="button" data-acao="ajustar" title="Ajustar à tela (0)">Ajustar</button>' +
      '    <button type="button" data-acao="real" title="Tamanho real (1)">100%</button>' +
      '    <button type="button" data-acao="fechar" title="Fechar (Esc)" aria-label="Fechar">✕</button>' +
      '  </div>' +
      '</div>' +
      '<div class="dz-palco"><div class="dz-conteudo"></div></div>' +
      '<div class="dz-dica">Roda do mouse ou pinça para zoom · arraste para mover · duplo clique alterna ajuste/100% · Esc fecha</div>';
    document.body.appendChild(overlay);

    palco = overlay.querySelector('.dz-palco');
    conteudo = overlay.querySelector('.dz-conteudo');
    rotuloZoom = overlay.querySelector('.dz-zoom');
    tituloEl = overlay.querySelector('.dz-titulo');

    overlay.querySelector('.dz-acoes').addEventListener('click', function (ev) {
      var botao = ev.target.closest('button');
      if (!botao) { return; }
      var acao = botao.getAttribute('data-acao');
      if (acao === 'mais') { zoomNoCentro(PASSO); }
      if (acao === 'menos') { zoomNoCentro(1 / PASSO); }
      if (acao === 'ajustar') { ajustar(); }
      if (acao === 'real') { tamanhoReal(); }
      if (acao === 'fechar') { fechar(); }
    });

    palco.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var fator = Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0018));
      var r = palco.getBoundingClientRect();
      zoomEm(fator, ev.clientX - r.left, ev.clientY - r.top);
    }, { passive: false });

    palco.addEventListener('pointerdown', function (ev) {
      palco.setPointerCapture(ev.pointerId);
      ponteiros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      iniciarGesto();
    });
    palco.addEventListener('pointermove', function (ev) {
      if (!ponteiros.has(ev.pointerId)) { return; }
      ponteiros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      moverGesto();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (tipo) {
      palco.addEventListener(tipo, function (ev) {
        ponteiros.delete(ev.pointerId);
        iniciarGesto();
      });
    });
    palco.addEventListener('dblclick', function () {
      var fit = escalaAjuste();
      if (Math.abs(estado.escala - fit) < 0.01) { tamanhoReal(); } else { ajustar(); }
    });

    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) { fechar(); }
    });
    document.addEventListener('keydown', function (ev) {
      if (overlay.hidden) { return; }
      if (ev.key === 'Escape') { fechar(); }
      else if (ev.key === '+' || ev.key === '=') { zoomNoCentro(PASSO); }
      else if (ev.key === '-' || ev.key === '_') { zoomNoCentro(1 / PASSO); }
      else if (ev.key === '0') { ajustar(); }
      else if (ev.key === '1') { tamanhoReal(); }
      else { return; }
      ev.preventDefault();
    });
    window.addEventListener('resize', function () {
      if (!overlay.hidden && estado.ajustado) { ajustar(); }
    });
  }

  /* ---------- Gestos: arrastar com 1 ponteiro, pinça com 2 ---------- */
  function iniciarGesto() {
    var lista = Array.from(ponteiros.values());
    palco.classList.toggle('arrastando', lista.length > 0);
    if (lista.length === 1) {
      gesto = { tipo: 'arrastar', px: lista[0].x, py: lista[0].y, x: estado.x, y: estado.y };
    } else if (lista.length >= 2) {
      var a = lista[0], b = lista[1];
      gesto = {
        tipo: 'pinca',
        dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
        escala: estado.escala, x: estado.x, y: estado.y,
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2
      };
    } else {
      gesto = null;
    }
  }

  function moverGesto() {
    if (!gesto) { return; }
    var lista = Array.from(ponteiros.values());
    if (gesto.tipo === 'arrastar' && lista.length === 1) {
      estado.x = gesto.x + (lista[0].x - gesto.px);
      estado.y = gesto.y + (lista[0].y - gesto.py);
      aplicar();
    } else if (gesto.tipo === 'pinca' && lista.length >= 2) {
      var a = lista[0], b = lista[1];
      var r = palco.getBoundingClientRect();
      var nova = limitar(gesto.escala * (Math.hypot(b.x - a.x, b.y - a.y) / gesto.dist));
      var cx0 = gesto.cx - r.left, cy0 = gesto.cy - r.top;
      var cx1 = (a.x + b.x) / 2 - r.left, cy1 = (a.y + b.y) / 2 - r.top;
      var k = nova / gesto.escala;
      estado.escala = nova;
      estado.x = cx1 - (cx0 - gesto.x) * k;
      estado.y = cy1 - (cy0 - gesto.y) * k;
      aplicar();
    }
  }

  /* ---------- Zoom ---------- */
  function limitar(v) { return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v)); }

  function zoomEm(fator, px, py) {
    var nova = limitar(estado.escala * fator);
    var k = nova / estado.escala;
    estado.x = px - (px - estado.x) * k;
    estado.y = py - (py - estado.y) * k;
    estado.escala = nova;
    aplicar();
  }

  function zoomNoCentro(fator) {
    zoomEm(fator, palco.clientWidth / 2, palco.clientHeight / 2);
  }

  function escalaAjuste() {
    var margem = 32;
    return limitar(Math.min(
      (palco.clientWidth - margem) / estado.largura,
      (palco.clientHeight - margem) / estado.altura
    ));
  }

  function centralizar() {
    estado.x = (palco.clientWidth - estado.largura * estado.escala) / 2;
    estado.y = (palco.clientHeight - estado.altura * estado.escala) / 2;
    if (estado.y < 16) { estado.y = 16; }
  }

  function ajustar() {
    estado.escala = escalaAjuste();
    centralizar();
    aplicar(true);
  }

  function tamanhoReal() {
    estado.escala = 1;
    centralizar();
    aplicar();
  }

  function aplicar(ajustado) {
    estado.ajustado = ajustado === true;
    conteudo.style.transform = 'translate(' + estado.x + 'px,' + estado.y + 'px) scale(' + estado.escala + ')';
    rotuloZoom.textContent = Math.round(estado.escala * 100) + '%';
  }

  /* ---------- Abrir / fechar ---------- */
  var origemFoco = null;

  function tituloDoDiagrama(bloco) {
    var el = bloco;
    while (el && (el = el.previousElementSibling)) {
      if (/^H[1-4]$/.test(el.tagName)) { return el.textContent.trim(); }
    }
    var secao = bloco.closest('section, main');
    var h = secao && secao.querySelector('h2');
    return h ? h.textContent.trim() : 'Diagrama';
  }

  function abrir(bloco) {
    var svg = bloco.querySelector('svg');
    if (!svg) { return; }
    if (!overlay) { criarOverlay(); }

    var vb = svg.viewBox && svg.viewBox.baseVal;
    var caixa = svg.getBoundingClientRect();
    estado.largura = (vb && vb.width) || caixa.width || 800;
    estado.altura = (vb && vb.height) || caixa.height || 600;

    var copia = svg.cloneNode(true);
    copia.removeAttribute('style');
    copia.setAttribute('width', estado.largura);
    copia.setAttribute('height', estado.altura);
    copia.style.maxWidth = 'none';
    conteudo.innerHTML = '';
    conteudo.style.width = estado.largura + 'px';
    conteudo.style.height = estado.altura + 'px';
    conteudo.appendChild(copia);
    tituloEl.textContent = tituloDoDiagrama(bloco);

    origemFoco = document.activeElement;
    overlay.hidden = false;
    document.documentElement.classList.add('dz-aberto');
    ajustar();
    overlay.querySelector('[data-acao="fechar"]').focus();
  }

  function fechar() {
    overlay.hidden = true;
    conteudo.innerHTML = '';
    ponteiros.clear();
    gesto = null;
    document.documentElement.classList.remove('dz-aberto');
    if (origemFoco && origemFoco.focus) { origemFoco.focus(); }
  }

  /* ---------- Preparar cada diagrama assim que o Mermaid renderizar ---------- */
  function preparar(bloco) {
    if (bloco.dataset.dzPronto || !bloco.querySelector('svg')) { return; }
    bloco.dataset.dzPronto = '1';
    bloco.classList.add('dz-ampliavel');
    bloco.setAttribute('tabindex', '0');
    bloco.setAttribute('role', 'button');
    bloco.setAttribute('aria-label', 'Ampliar diagrama');
    bloco.title = 'Clique para ampliar';

    var botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'dz-botao';
    botao.textContent = '⤢ Ampliar';
    botao.setAttribute('aria-label', 'Ampliar diagrama');
    bloco.appendChild(botao);

    bloco.addEventListener('click', function () { abrir(bloco); });
    bloco.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(bloco); }
    });
  }

  function varrer() {
    document.querySelectorAll('.mermaid').forEach(preparar);
  }

  document.addEventListener('DOMContentLoaded', function () {
    varrer();
    var observador = new MutationObserver(varrer);
    document.querySelectorAll('.mermaid').forEach(function (bloco) {
      observador.observe(bloco, { childList: true, subtree: false });
    });
  });
})();
