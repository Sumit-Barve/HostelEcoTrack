const { chromium } = require('../.tmp/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    for (const [role, title] of Object.entries({
      Hosteller: 'Hosteller Hub',
      Warden: 'Warden Control',
      'Staff Leader': 'Batch Alpha (Morning)',
      'Mess Admin': 'Food Logistics',
      'Non-Hosteller': 'Campus Eats',
    })) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 } });
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message.slice(0,400)));
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 180));
      });
      await p.route('**/*', (r) =>
        new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
      );
      await p.goto('http://127.0.0.1:8094/', { timeout: 90000 });
      await p
        .getByText('Sign In', { exact: true })
        .first()
        .waitFor({ timeout: 60000 })
        .catch(() => {});

      p.setDefaultTimeout(6500);
      await p.getByText(role, { exact: true }).first().click();
      await p.getByText('Sign In', { exact: true }).first().click();
      await p.getByText(title, { exact: true }).first().waitFor();
      console.log('rendered', title);
      await p.reload();
      await p.getByText(title, { exact: true }).first().waitFor();
      console.log('restored', title);
      await p.close();
      if(errors.length)throw Error(errors.join('\n'));
    }
  } finally {
    await b.close();
  }
})();
