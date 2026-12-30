'use strict';
(() => {
  const bar = document.createElement('div');
  bar.className = 'tcms-bar';
  bar.innerHTML = `
    <a class="tcms-home" href="https://fernandocossa-bot.github.io/tcms-portal/home.html" target="_top">
      <strong>TCMS</strong><span>Tzu Chi Mozambique System</span>
    </a>
    <div class="tcms-controls">
      <div class="tcms-options" role="group" id="tcms-language"></div>
      <div class="tcms-options" role="group" id="tcms-theme"></div>
    </div>
    <div id="tcms-account" role="status" aria-live="polite"></div>`;
  document.getElementById('shell').before(bar);
  const home = bar.querySelector('a');
  home.onclick = event => {
    if (window.TCMSNavigation) {
      event.preventDefault();
      window.TCMSNavigation.returnToPortal();
    }
  };

  const languages = ['en','pt','zh-Hant'];
  const modes = ['light','dark','system'];
  const media = matchMedia('(prefers-color-scheme: dark)');
  const read = (key, choices) => {
    try { return choices.find(x => localStorage.getItem(key) === x) || choices[0]; }
    catch { return choices[0]; }
  };
  let language = read('tcms-language', languages);
  let theme = read('tcms-theme', modes);
  let user;
  const account = document.getElementById('tcms-account');
  const labels = {
    'Back to Portal':['Voltar ao Portal','返回入口網站'],
    'Return to Portal':['Voltar ao Portal','返回入口網站'],
    'Sign out':['Terminar sessão','登出'],
    '⌂ Module home':['⌂ Início do módulo','⌂ 模組首頁'],
    '← Previous page':['← Página anterior','← 上一頁'],
    'Refresh access & data':['Atualizar acesso e dados','更新權限與資料'],
    'Warehouses':['Armazéns','倉庫'], 'Inventory':['Inventário','庫存'],
    'Item requests':['Pedidos de artigos','物品申請'], 'Stock movements':['Movimentos de stock','庫存異動'],
    'Reports':['Relatórios','報表'], 'Member requests':['Pedidos de membros','成員申請'],
    'Administration':['Administração','管理'], 'Dashboard':['Painel','儀表板'],
    'Material requests':['Pedidos de materiais','物資申請'], 'Approvals':['Aprovações','審批'],
    'Purchase orders':['Ordens de compra','採購單'], 'Purchased materials':['Materiais comprados','已購物資'],
    'Notifications':['Notificações','通知'], 'Access management':['Gestão de acesso','權限管理'],
    'Refresh':['Atualizar','重新整理'], 'Language':['Idioma','語言'], 'Appearance':['Aparência','外觀'],
    'Light':['Claro','淺色'], 'Dark':['Escuro','深色'], 'System':['Sistema','系統'],
    'Signed in':['Sessão iniciada','已登入'], 'Member':['Membro','成員'],
    'Human Resources':['Recursos Humanos','人力資源'], 'Top Management':['Direção superior','高階主管'],
    'System Owner':['Proprietário do sistema','系統擁有者'], 'Restricted Administrator':['Administrador restrito','受限管理員']
  };
  const t = source => labels[source]?.[languages.indexOf(language)-1] || source;
  function identity() {
    const role = user?.portal_role;
    account.textContent = user ? [user.display_name?.trim() || user.email || t('Signed in'),
      user.position?.trim() || (role && t(role))].filter(Boolean).join(' · ') : '';
  }
  window.TCMSHeader = {setUser(value) { user = value; identity(); }};
  const originals = new Map();
  for (const button of document.querySelectorAll('[data-page],.module-nav button,#back,#back-portal,#refresh')) {
    const node = button.firstChild;
    if (node?.nodeType === 3) originals.set(node,node.nodeValue.trim());
  }
  const heading = document.querySelector('#heading,#page-heading');
  function translateHeading() {
    const active = document.querySelector('[data-page][aria-current="page"]');
    const title = originals.get(active?.firstChild);
    if (title && [title,...(labels[title] || [])].includes(heading.textContent) && heading.textContent !== t(title))
      heading.textContent = t(title);
  }
  new MutationObserver(translateHeading).observe(heading,{childList:true});
  function group(key, values, symbols, select) {
    const parent = document.getElementById(key);
    values.forEach((value,i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = symbols[i];
      button.onclick = () => {
        select(value);
        try { localStorage.setItem(key,value); } catch {}
        update();
      };
      parent.append(button);
    });
    return parent;
  }
  const langs = group('tcms-language', languages, ['EN','PT','中文'], value => language=value);
  const themes = group('tcms-theme', modes, ['☀','☾','◐'], value => theme=value);
  function update() {
    document.documentElement.dataset.theme = theme === 'system' ? (media.matches?'dark':'light') : theme;
    bar.lang = language;
    home.title = t('Back to Portal');
    home.setAttribute('aria-label','TCMS · '+home.title);
    langs.setAttribute('aria-label',t('Language'));
    themes.setAttribute('aria-label',t('Appearance'));
    [...langs.children].forEach((b,i) => b.setAttribute('aria-pressed',String(language===languages[i])));
    [...themes.children].forEach((b,i) => {
      b.setAttribute('aria-pressed',String(theme===modes[i]));
      b.title = t(['Light','Dark','System'][i]);
      b.setAttribute('aria-label',b.title);
    });
    for (const [node,source] of originals) node.nodeValue = t(source)+(node.nextSibling?' ':'');
    translateHeading();
    identity();
  }
  media.addEventListener('change',update);
  update();
})();
