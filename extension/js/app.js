/* Datos fijos de la app. Los enlaces y el repo del updater salen solo de aqui. */
(function (root) {
  'use strict';
  const repo = 'xjuanfxx/AeBeat';
  const APP = Object.freeze({
    name: 'AeBeat', version: '0.1.1', author: 'JuanFX', repo,
    links: Object.freeze({ author: 'https://xjuanfx.com/socials', repo: `https://github.com/${repo}`, releases: `https://github.com/${repo}/releases/latest` })
  });
  /* Solo abre los enlaces de la lista: nada que venga de un archivo o de la red decide a donde se va. */
  function openLink(id) {
    if (!Object.prototype.hasOwnProperty.call(APP.links, id)) return;
    const url = APP.links[id];
    if (root.Host && root.Host.link) return void root.Host.link(id).catch(() => { });
    if (root.cep && root.cep.util) root.cep.util.openURLInDefaultBrowser(url);
    else root.open(url, '_blank', 'noopener');
  }
  root.APP = APP; root.openLink = openLink; // siempre: en After Effects tambien existe `module`
  if (typeof module !== 'undefined' && module.exports) module.exports = { APP };
})(typeof window !== 'undefined' ? window : globalThis);
