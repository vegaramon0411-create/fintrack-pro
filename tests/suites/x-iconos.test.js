/* Emojis = iconos propios: todo emoji conocido se dibuja con su imagen (span.ft-em), el texto no cambia,
   y un mismo destino usa SIEMPRE el mismo icono en el menu, Hogar y Mi dinero. */
module.exports = async function (t, lib) {
  var EMO = /\p{Extended_Pictographic}/u;
  function sinConvertir(d, w) {
    var out = [], tw = d.createTreeWalker(d.body, 4, null), n;
    while ((n = tw.nextNode())) {
      var p = n.parentNode;
      if (!EMO.test(n.data) || /^(SCRIPT|STYLE|TEXTAREA|OPTION|SELECT|INPUT|TITLE|CODE)$/.test(p.nodeName) || p.classList.contains('ft-em')) continue;
      // lo que no esta en la lista de iconos se queda como emoji normal: solo falla si SI hay icono
      Array.from(n.data.match(/\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*/gu) || []).forEach(function (e) {
        var k = Array.from(e).map(function (c) { return c.codePointAt(0); }).filter(function (c) { return c !== 0xFE0F; }).map(function (c) { return c.toString(16); }).join('-');
        if (require('fs').existsSync(require('path').join(__dirname, '..', '..', 'icons', 'e', k + '.webp'))) out.push(e);
      });
    }
    return out;
  }
  var pages = ['/dashboard.html', '/midinero.html', '/hogar.html', '/perfil.html', '/historial.html', '/deudas.html', '/metas.html', '/ahorro.html', '/config.html'];
  for (var i = 0; i < pages.length; i++) {
    var r = await lib.load(pages[i], { hogar: true });
    await lib.sleep(150);
    var left = sinConvertir(r.d, r.w);
    t.check('sin emojis del sistema sueltos en ' + pages[i], left.length === 0, left.slice(0, 8).join(' '));
    t.check('sin errores en ' + pages[i], r.errors.length === 0, r.errors.join(' | '));
    r.close();
  }
  // mismo destino = mismo icono
  var bg = function (el) { return el ? (el.style.backgroundImage || '') : 'X'; };
  var h = await lib.load('/hogar.html', { hogar: true }); await lib.sleep(150);
  function rowIcon(d, sel, label) {
    var rows = Array.from(d.querySelectorAll(sel)).filter(function (r) { return r.textContent.indexOf(label) >= 0; });
    return rows.length ? bg(rows[0].querySelector('.ft-em')) : 'X';
  }
  var hEmerg = rowIcon(h.d, '.hg-row', 'Emergencia'), hServ = rowIcon(h.d, '.hg-row', 'Servicios'), hProg = rowIcon(h.d, '.hg-row', 'Programados'), hMetas = rowIcon(h.d, '.hg-row', 'Metas');
  h.w.FT.openMore(); await lib.sleep(120);
  function menuIcon(d, href) { return bg(d.querySelector('.ft-more-item[href="' + href + '"] .ft-em')); }
  t.check('Emergencia: mismo icono en Hogar y en el menu Mas', hEmerg !== 'X' && hEmerg === menuIcon(h.d, 'emergencia.html'), hEmerg + ' vs ' + menuIcon(h.d, 'emergencia.html'));
  t.check('Servicios: mismo icono en Hogar y en el menu Mas', hServ !== 'X' && hServ === menuIcon(h.d, 'servicios.html'), hServ + ' vs ' + menuIcon(h.d, 'servicios.html'));
  t.check('Programados: mismo icono en Hogar y en el menu Mas', hProg !== 'X' && hProg === menuIcon(h.d, 'recurrentes.html'), hProg + ' vs ' + menuIcon(h.d, 'recurrentes.html'));
  t.check('Metas: mismo icono en Hogar y en el menu Mas', hMetas !== 'X' && hMetas === menuIcon(h.d, 'metas.html'), hMetas + ' vs ' + menuIcon(h.d, 'metas.html'));
  h.close();
  var m = await lib.load('/midinero.html', { hogar: true }); await lib.sleep(200);
  m.w.FT.openMore(); await lib.sleep(120);
  var mdEmerg = bg(Array.from(m.d.querySelectorAll('.md-grp')).filter(function (g) { return /Emergencia/.test(g.textContent); }).map(function (g) { return g.querySelector('.ft-em'); })[0]);
  t.check('Emergencia: mismo icono en Mi dinero y en el menu Mas', mdEmerg !== 'X' && mdEmerg === menuIcon(m.d, 'emergencia.html'), mdEmerg + ' vs ' + menuIcon(m.d, 'emergencia.html'));
  var mdProg = bg(Array.from(m.d.querySelectorAll('.md-lnk')).filter(function (g) { return g.textContent.indexOf('Programados') >= 0 && g.querySelector('.ft-em'); }).map(function (g) { return g.querySelector('.ft-em'); })[0]);
  t.check('Programados: mismo icono en Mi dinero y en el menu Mas', mdProg !== 'X' && mdProg === menuIcon(m.d, 'recurrentes.html'), mdProg + ' vs ' + menuIcon(m.d, 'recurrentes.html'));
  t.check('Hogar: el menu usa la casa', menuIcon(m.d, 'hogar.html').indexOf('1f3e0') > 0, menuIcon(m.d, 'hogar.html'));
  // el texto no cambia y lo dinamico tambien se convierte
  m.w.FT.toast('💰 Listo'); await lib.sleep(120);
  var tt = m.d.querySelector('.ft-toast, #ft-toast, [class*="toast"]');
  t.check('un aviso nuevo con emoji tambien se convierte y conserva su texto', !!tt && !!tt.querySelector('.ft-em') && tt.textContent.indexOf('💰 Listo') >= 0, tt ? tt.outerHTML.slice(0, 160) : 'sin toast');
  var inp = m.d.createElement('input'); inp.value = '💰'; m.d.body.appendChild(inp);
  var op = m.d.createElement('select'); op.innerHTML = '<option>💰 x</option>'; m.d.body.appendChild(op); await lib.sleep(80);
  t.check('inputs y selects no se tocan', inp.value === '💰' && op.options[0].text === '💰 x' && !op.querySelector('.ft-em'));
  m.close();
};
