const { chromium } = require('../.tmp/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  const p = await b.newPage({ viewport: { width: 320, height: 700 } });
  try {
    p.setDefaultTimeout(5500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 400)));
    p.on('dialog', async (d) => {
      console.log(d.message().slice(0, 90));
      await d.accept();
    });
    await p.route('**/*', (r) =>
      new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
    );
    const text = (t) => p.getByText(t, { exact: true }).first();
    const click = (t) => text(t).click();
    const see = async (t) => {
      await text(t).waitFor();
      console.log('PASS', t);
    };
    const fill = (hint, v) => p.getByPlaceholder(hint).fill(v);
    const login = async (role) => {
      await click(role);
      await click('Sign In');
      await p.getByLabel('Sign out').waitFor();
    };
    const logout = async () => {
      await p.getByLabel('Sign out').click();
      await see('Sign In');
    };
    await p.goto('http://127.0.0.1:8094/', { timeout: 90000 });
    await text('Sign In').waitFor({ timeout: 45000 });
    await login('Hosteller');
    await p.getByLabel('Show balance').click();
    await p.getByLabel('Hide balance').click();
    await see('••••');
    await click('My Requests');
    await click('New');
    await fill('e.g. 204', '783');
    await fill('YYYY-MM-DD', '2000-01-01');
    if ((await p.getByRole('radio', { disabled: true }).count()) !== 3)
      throw Error('Past slots still available');
    await click('Choose from calendar');
    await p.getByLabel('Next month').click();
    await p.getByLabel(/^Choose .*\-15$/).click();
    if (!(await p.getByPlaceholder('YYYY-MM-DD').inputValue()).endsWith('-15'))
      throw Error('Date not selected');
    await click('Confirm Booking');
    await see('Room 783');
    await logout();
    await login('Warden');
    await see('Room 783');
    await click('Dispatch Batch');
    await click('Batch Alpha (Morning)');
    await see('Staff: Rajesh (Lead)');
    await logout();
    await login('Staff Leader');
    await see('783');
    await click('Submit for Review');
    await click('History');
    await see('Review Needed');
    await logout();
    await login('Hosteller');
    await click('My Requests');
    await see('Assigned: Rajesh (Lead)');
    await click('☆ Give Feedback');
    await p.getByLabel('5 stars').click();
    await fill('How was the cleaning?', 'Room is clean');
    await click('Submit Feedback');
    await see('Feedback Provided');
    await logout();
    await login('Warden');
    await click('Verify');
    await see('Room is clean');
    await click('Verify & Resolve');
    await text('Room 783').waitFor({ state: 'hidden' });
    await click('History');
    await see('Room 783');
    await see('Completed');
    await logout();
    await login('Hosteller');
    await click('My Requests');
    await click('History');
    await see('Completed');
    await see('Room is clean');
    await logout();
    await login('Mess Admin');
    await click('Read full description');
    await see('Show less');
    await click('Add food');
    await fill('e.g. Dal Chawal', 'Test meal');
    await fill('Describe the food', 'Food for testing');
    await p.getByPlaceholder('0', { exact: true }).fill('12');
    await click('Publish Listing');
    await see('Test meal');
    await logout();
    await login('Non-Hosteller');
    await fill('Search food', 'Test meal');
    await see('Test meal');
    if (await text('Dal Chawal').count()) throw Error('search retained unrelated listing');
    await click('Reserve Now');
    await see('Booking Confirmed!');
    await click('View All Bookings');
    await see('Booking Token');
    await p.reload();
    await see('Campus Eats');
    await logout();
    await login('Mess Admin');
    await see('Test meal');
    await see('SoldOut');
    await p.getByLabel('Delete Test meal').click();
    await text('Test meal').waitFor({ state: 'hidden' });
    console.log('PASS deleted');
    await logout();
    await click('Reset demo data');
    await login('Mess Admin');
    await see('Dal Chawal');
    await logout();
    await login('Non-Hosteller');
    for (let i = 0; i < 4; i++) {
      await click('Reserve Now');
      await see('Booking Confirmed!');
      await click('Dismiss');
    }
    await text('Reserve Now').waitFor({ state: 'hidden' });
    await logout();
    await login('Mess Admin');
    await see('All Listings');
    // The tab count must include sold listings even when availability is zero.
    const tab = text('All Listings').locator('..');
    await tab.getByText('4', { exact: true }).waitFor();
    console.log('PASS all four sold listings counted');
    if (errors.length) throw Error(errors.join('\n'));
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(0, 600));
    throw e;
  } finally {
    await b.close();
  }
})();
