# Verificação dos diagramas no navegador

Com a pasta `manual_tecnico/` servida em `http://127.0.0.1:8765/` e `index.html` aberto num navegador controlado (no Playwright, com `browser_evaluate`), avalie a função abaixo. Ela baixa cada página de módulo, roda `mermaid.parse` em todos os diagramas e devolve os erros por página.

```js
async () => {
  const out = [];
  const links = [...new Set([...document.querySelectorAll('a[href^="modulos/"]')]
    .map(a => a.getAttribute('href').split('#')[0]))];
  for (const href of links) {
    const doc = new DOMParser().parseFromString(await (await fetch(href)).text(), 'text/html');
    const blocos = [...doc.querySelectorAll('pre.mermaid')];
    const erros = [];
    for (let i = 0; i < blocos.length; i++) {
      try { await mermaid.parse(blocos[i].textContent); }
      catch (e) { erros.push(i + ': ' + String(e.message || e).slice(0, 200)); }
    }
    out.push({ href, diagramas: blocos.length, erros });
  }
  return out.filter(p => p.erros.length) .length ? out : 'todos os diagramas OK (' + out.reduce((s, p) => s + p.diagramas, 0) + ')';
}
```

Antes de encerrar, apague os screenshots e arquivos que a ferramenta do navegador tiver criado no projeto, para não irem parar no repositório.
