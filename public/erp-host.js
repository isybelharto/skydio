(() => {
  let frame;
  function update() {
    const ready = typeof studioCloud !== 'undefined' && studioCloud.connected() && !document.querySelector('#studio-main').hidden;
    if (!ready) return;
    const hash = location.hash.slice(1);
    const show = hash === 'erp' || (studioCloud.superuser() && (!hash || hash === 'superadmin'));
    if (!document.querySelector('#open-erp')) {
      const link = document.createElement('a');
      link.id = 'open-erp';
      link.href = '#erp';
      link.textContent = 'Ruang kerja ERP';
      link.className = 'project sidebar-link';
      document.querySelector('#studio-sidebar').append(link);
    }
    if (show && !frame) {
      window.skydioERP = {
        token: () => studioCloud.accessToken(),
        logout: () => studioCloud.logout(),
        profile: () => { location.hash = 'dashboard'; requestAnimationFrame(() => document.querySelector('#studio-avatar')?.closest('details')?.setAttribute('open','')); }
      };
      frame=document.createElement('iframe');
      frame.src='/erp';
      frame.title='Ruang kerja Skydio';
      Object.assign(frame.style,{position:'fixed',inset:'0',width:'100%',height:'100%',border:'0',zIndex:'100',background:'#fff'});
      document.body.append(frame);
    } else if (!show && frame) {
      frame.remove(); frame=null;
    }
  }
  const main=document.querySelector('#studio-main');
  if (main) new MutationObserver(update).observe(main,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('hashchange',update);
  update();
})();
