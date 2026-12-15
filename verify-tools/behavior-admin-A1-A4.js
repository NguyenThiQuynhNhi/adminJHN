const { JSDOM, VirtualConsole } = require('jsdom');
const BASE = 'http://127.0.0.1:8765/';
const results = [];
let w;
const $ = selector => w.document.querySelector(selector);
const ok = (name, condition, detail='') => results.push([condition ? 'PASS' : 'FAIL', name, detail]);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function load(path, legacyData) {
  const errors = [], console = new VirtualConsole();
  console.on('jsdomError', e => {
    const message = (e.detail && e.detail.message) || e.message;
    if (!/Could not load link/.test(message)) errors.push(message);
  });
  const dom = await JSDOM.fromURL(BASE + encodeURI(path), {
    runScripts:'dangerously', resources:'usable', pretendToBeVisual:true, virtualConsole:console,
    beforeParse(window) {
      window.structuredClone = value => JSON.parse(JSON.stringify(value));
      window.HTMLDialogElement.prototype.showModal = function(){ this.setAttribute('open',''); };
      window.HTMLDialogElement.prototype.close = function(){ this.removeAttribute('open'); };
      if (legacyData) window.localStorage.setItem('yuushi-cms-v1', JSON.stringify(legacyData));
    }
  });
  await wait(850);
  w = dom.window; dom.runtimeErrors = errors; return dom;
}
function submit(selector) {
  const form = $(selector);
  if (!form) throw new Error('Missing form: ' + selector);
  form.dispatchEvent(new w.Event('submit', {bubbles:true, cancelable:true}));
}
(async()=>{
  let dom = await load('monetisation ads/04-ad-pricing-management.html');
  const E = source => w.eval(source);

  ok('A1 no CPM slots', E("db.slots.every(s=>s.mode!=='CPM')"));
  ok('A1 Band slots exist for product types 4, 5, 6', E("[3,4,5].every(p=>db.slots.some(s=>s.product===p&&s.mode==='Band'))"));
  ok('A1 product types 1, 2, 3, 7 remain Monthly', E("[0,1,2,6].every(p=>db.slots.filter(s=>s.product===p).every(s=>s.mode==='Monthly'))"));
  ok('Sponsored Search Rank 1 rate is ¥95,000', E("db.slots.find(s=>s.product===3&&s.scope.endsWith('Rank 1')).rate")===95000);
  ok('Sponsored Search Rank 2 rate applies 0.7 factor = ¥66,500', E("db.slots.find(s=>s.product===3&&s.scope.endsWith('Rank 2')).rate")===66500);
  for (const product of [3,4,5]) {
    E('view.product='+product+';renderRows()');
    const text = $('#rows').textContent;
    ok('A1 Band inventory type '+product+' displays monthly demand band, no impressions',
      /\/ month · Demand band 3/.test(text) && !/impressions/i.test(text));
  }
  const bandId = E("db.slots.find(s=>s.mode==='Band').id");
  E("editSlot('"+bandId+"')");
  let editor = $('#editor').innerHTML;
  ok('A1 Band editor rate is read-only; no pricing model/calendar',
    /Monthly rate \(calculated\)/.test(editor) &&
    !/Pricing model|Mode change|Price calendar|name="rate"/.test(editor));
  ok('A1 Band editor retains capacity and availability',
    /concurrent accounts/.test(editor) && /Availability/.test(editor));

  const monthlyId = E("db.slots.find(s=>s.mode==='Monthly'&&s.product===0).id");
  E("editSlot('"+monthlyId+"')");
  editor = $('#editor').innerHTML;
  ok('A1 Monthly editor retains price calendar and future ranges',
    /Price calendar/.test(editor) && /Future price ranges/.test(editor));
  const beforeRanges = E("db.slots.find(s=>s.id==='"+monthlyId+"').ranges.length");
  try {
    $('#editor form [name=start]').value='2026-10-02';
    $('#editor form [name=end]').value='2026-10-31';
    submit('#editor form'); await wait(100);
    if ($('#confirm form')) submit('#confirm form');
    await wait(100);
    const afterRanges = E("db.slots.find(s=>s.id==='"+monthlyId+"').ranges.length");
    ok('A1 Monthly slot can save a future price range', afterRanges===beforeRanges+1,
      beforeRanges+' -> '+afterRanges);
  } catch(error) { ok('A1 Monthly slot can save a future price range', false, error.message); }

  E("settingsEditor('ads')");
  editor = $('#editor').innerHTML;
  ok('A2 demand-band settings fields exist',
    /Demand-band pricing/.test(editor) && /demand_base_sponsored/.test(editor) &&
    /demand_band_min_5/.test(editor) && /demand_rank_2/.test(editor) && /demand_minSearches/.test(editor));
  ok('A2 legacy discount and hometown settings remain',
    /name="discount1"/.test(editor) && /name="hometown"/.test(editor));
  ok('A3 Keep/CV locked on; IMP/CL controls; derived metrics auto',
    /Keep \(locked on\)/.test(editor) && /Always on/.test(editor) &&
    /metricVisibilityReview\('paid','IMP'\)/.test(editor) && /Auto \(off\)/.test(editor));
  try {
    $('#editor form [name=demand_base_sponsored]').value='96000';
    submit('#editor form'); await wait(100);
    submit('#confirm form'); await wait(100);
    ok('A2 demand-band base rate persists', E("db.settings.demandBand.base.sponsored")===96000);
    ok('A2 existing settings remain intact', E("db.settings.discount2")===2 && E("db.settings.hometown")===10);
    ok('A2 settings save writes audit record', E("db.audit[0].action")!==undefined, E("db.audit[0].action"));
  } catch(error) { ok('A2 demand-band settings save', false, error.message); }

  E("metricVisibilityReview('paid','IMP')");
  let confirmation = $('#confirm').innerHTML;
  ok('A3 enabling IMP requests typed CONFIRM and displays warning',
    /Type CONFIRM/.test(confirmation) && /reveal actual performance data to all eligible accounts/.test(confirmation));
  submit('#confirm form'); await wait(100);
  ok('A3 empty CONFIRM does not enable IMP', E("db.settings.metricVisibility.paid.IMP")===false);
  $('#confirm [name=confirmWord]').value='CONFIRM';
  submit('#confirm form'); await wait(100);
  ok('A3 exact CONFIRM enables IMP', E("db.settings.metricVisibility.paid.IMP")===true);
  ok('A3 organic IMP setting is unchanged', E("db.settings.metricVisibility.organic.IMP")===false);
  ok('A3 legacy visible setting remains', E("'visible' in db.settings"));
  E("metricVisibilityReview('paid','IMP')");
  ok('A3 disabling metric does not request typed CONFIRM', !/Type CONFIRM/.test($('#confirm').innerHTML));
  ok('page 04 has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  dom = await load('monetisation ads/03-addon-cart-management.html');
  const E3 = source => w.eval(source);
  const rows = $('#rows').textContent;
  ok('A4 retired CRM Enhancement Standard is hidden from catalog', !/CRM Enhancement — Standard/.test(rows));
  ok('A4 CRM Enhancement Premium remains in catalog', /CRM Enhancement — Premium/.test(rows));
  ok('A4 Storage Add-on is listed', /Storage Add-on/.test(rows));
  ok('A4 retired A5 remains in data with its original name', E3("db.addons.find(a=>a.id==='A5').name")==='CRM Enhancement — Standard' &&
    E3("db.addons.find(a=>a.id==='A5').status")==='Retired');
  ok('A4 all add-on volume factors are [1,1,1]', E3("db.addons.every(a=>JSON.stringify(a.volume)==='[1,1,1]')"));
  const visibleIds = E3("db.addons.filter(a=>a.status!=='Retired').map(a=>a.id)");
  let configureCorrect = true;
  for (const id of visibleIds) {
    E3("editAddon('"+id+"')");
    const name = E3("db.addons.find(a=>a.id==='"+id+"').name");
    if (!$('#editor').textContent.includes(name)) configureCorrect = false;
  }
  ok('A4 Configure opens the matching add-on by stable ID for every visible row', configureCorrect, visibleIds.join(','));
  const a5Label = E3("typeof objectLabel==='function'?objectLabel('Cart','A5'):'missing objectLabel'");
  ok('A4 retired add-on transaction still resolves original name', /CRM Enhancement/.test(String(a5Label)), String(a5Label));
  E3("transactionDetail('TX-A4')");
  ok('A4 TX-A4 transaction detail displays retired add-on original name',
    /CRM Enhancement — Standard/.test($('#editor').textContent));
  ok('A4 TX-A4 transaction detail retains the original add-on ID',
    /CRM Enhancement — Standard \(A5\)/.test($('#editor').textContent));
  ok('page 03 has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  dom = await load('monetisation ads/06-pricing-recommendations.html');
  w.eval("view.engine='Advertising'; render()");
  const recText = $('#rows').textContent;
  ok('A2 Demand band refresh recommendation is in Advertising rows', /Demand band refresh/.test(recText));
  try { w.eval("recommendationDetail('R4')"); ok('A2 R4 recommendation detail opens', true); }
  catch(error) { ok('A2 R4 recommendation detail opens', false, error.message); }
  w.close();

  dom = await load('monetisation ads/10-operations-finance-control.html');
  try { w.eval('visibilityReview()'); ok('A3 Operations visibility review opens', true); }
  catch(error) { ok('A3 Operations visibility review opens', false, error.message); }
  const operationsText = w.document.body.textContent.replace(/\s+/g,' ');
  ok('A3 Operations no longer exposes global visibility controls',
    !/Hide detailed figures|Show detailed figures/.test(operationsText));
  ok('A6 Operations no longer shows estimated impressions', !/estimated impressions/i.test(operationsText));
  w.close();

  dom = await load('monetisation ads/04-ad-pricing-management.html', {
    schemaVersion:1,
    slots:[{id:'OLD-CPM', product:3, mode:'CPM', rate:1800}]
  });
  const currentSeedVersion = w.eval('seed.schemaVersion');
  const migrated = w.eval("db.schemaVersion===seed.schemaVersion && db.slots.every(s=>s.mode!=='CPM')");
  const persisted = JSON.parse(w.localStorage.getItem('yuushi-cms-v1'));
  ok('Old localStorage schema is replaced with current seed',
    migrated, 'db schemaVersion='+w.eval('db.schemaVersion')+'; seed='+currentSeedVersion);
  ok('Migrated seed version is persisted to localStorage',
    persisted.schemaVersion===currentSeedVersion,
    'stored schemaVersion='+persisted.schemaVersion+'; seed='+currentSeedVersion);
  w.close();

  dom = await load('monetisation ads/05-booking-approvals.html');
  const E5 = source => w.eval(source);
  const revenueBefore = E5("db.transactions.filter(t=>recognized(t)&&inPeriod(t)).reduce((a,t)=>a+(t.net??t.amount),0)");
  E5("approveBooking('AD-10245')");
  ok('A5 AD-10245 approval confirmation shows ¥117,590', /¥117,590/.test($('#confirm').textContent));
  ok('A5 approval confirmation breaks down net ¥106,900 and tax ¥10,690',
    /¥106,900 excl\. tax/.test($('#confirm').textContent) && /¥10,690 tax/.test($('#confirm').textContent));
  submit('#confirm form'); await wait(120);
  const capture = E5("db.transactions.find(t=>t.object==='AD-10245'&&t.event==='Capture')");
  ok('A5 Capture stores Net 106,900 / Tax 10,690 / Total 117,590',
    !!capture && capture.net===106900 && capture.tax===10690 && capture.amount===117590,
    capture?JSON.stringify({net:capture.net,tax:capture.tax,total:capture.amount}):'Capture missing');
  const revenueAfter = E5("db.transactions.filter(t=>recognized(t)&&inPeriod(t)).reduce((a,t)=>a+(t.net??t.amount),0)");
  ok('A5 revenue increases by exactly 106,900 net', revenueAfter-revenueBefore===106900,
    String(revenueAfter-revenueBefore));
  ok('A5 existing capture reconciliation compares gross to booking gross',
    !E5("incidents().some(i=>i.type==='Charge / locked price mismatch'&&i.object==='AD-10231')"));
  const txHtml = E5("transactionTable([db.transactions.find(t=>t.object==='AD-10245'&&t.event==='Capture')])");
  ok('A5 Transactions table exposes Net, Tax and Total columns',
    /Net/.test(txHtml) && /Tax/.test(txHtml) && /Total/.test(txHtml));
  ok('A5 Booking Approvals page has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  dom = await load('monetisation ads/10-operations-finance-control.html');
  const E5Settings = source => w.eval(source);
  E5Settings("view.tab='monitor';render()");
  ok('A5 Operations Settings exposes Consumption tax entry',
    /Settings/.test(w.document.body.textContent) && /Consumption tax/.test(w.document.body.textContent));
  E5Settings("settingsEditor('tax')");
  ok('A5 Settings contains Consumption tax group and all three fields',
    /Consumption tax/.test($('#editor').textContent) && !!$('#editor [name=tax_rate]') &&
    !!$('#editor [name=tax_effective]') && !!$('#editor [name=tax_rounding]'));
  $('#editor [name=tax_rate]').value='8';
  $('#editor [name=tax_effective]').value='2026-10-01';
  $('#editor [name=tax_rounding]').value='nearest';
  submit('#editor form'); await wait(80);
  ok('A5 tax settings save asks for confirmation', /Save configuration/.test($('#confirm').textContent));
  submit('#confirm form'); await wait(100);
  ok('A5 tax rate saves and writes audit', E5Settings("db.settings.tax.rate")===8 &&
    E5Settings("db.audit[0].object")==='Consumption tax');
  ok('A5 Operations Settings page has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));

  w.close();

  dom = await load('monetisation ads/08-dashboard.html');
  const dashboardText = w.document.body.textContent;
  ok('A6 Dashboard 08 has no estimated impressions text', !/estimated impressions/i.test(dashboardText));
  w.eval("deliveryDetail()");
  ok('A6 delivery incident shows Rotation fairness shares and formula',
    /Actual share/.test($('#editor').textContent) &&
    /Expected equal share/.test($('#editor').textContent) &&
    /Rotation fairness %/.test($('#editor').textContent) &&
    /actual share of impressions/.test($('#editor').textContent));
  ok('A6 delivery incident states it is operational only',
    /Internal operational signal only/.test($('#editor').textContent));
  ok('A6 Dashboard page has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  dom = await load('monetisation ads/06-pricing-recommendations.html');
  w.eval("view.engine='Advertising';render();recommendationDetail('R4')");
  const a7Detail = $('#editor').textContent;
  ok('A7 recommendation detail uses Prior-month searches and removes impression metrics',
    /Prior-month searches/.test(a7Detail) &&
    !/Impressions|Clicks|CTR/.test(a7Detail));
  ok('A7 Pricing Recommendations page has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  dom = await load('monetisation ads/05-booking-approvals.html');
  const E8 = source => w.eval(source);
  const firstPending = $('#rows tbody tr:first-child td')?.textContent;
  ok('A8 Pending Review bookings are sorted to the top by nearest deadline',
    firstPending==='AD-10245', firstPending||'No first row');
  const overdueData = E8("JSON.parse(JSON.stringify(db))");
  overdueData.bookings.find(b=>b.id==='AD-10248').deadline='2026-09-14';
  w.close();
  dom = await load('monetisation ads/05-booking-approvals.html', overdueData);
  const E8Reload = source => w.eval(source);
  ok('A8 overdue Pending Review booking becomes Rejected (Timeout) on reload',
    E8Reload("db.bookings.find(b=>b.id==='AD-10248').status")==='Rejected (Timeout)');
  ok('A8 timeout creates one Release and audit event; expired booking has no Approve action',
    E8Reload("db.transactions.filter(t=>t.object==='AD-10248'&&t.event==='Release'&&t.status==='Succeeded').length")===1 &&
    E8Reload("db.audit.some(a=>a.action==='ad_booking_timeout'&&a.object==='AD-10248')") &&
    E8Reload("(function(){bookingDetail('AD-10248');const noButton=!$('#editor').querySelector('button.btn.primary');let blocked=false;try{approveBooking('AD-10248')}catch(e){blocked=true}return noButton&&blocked&&!$('#confirm').open})()"));
  E8Reload("render()");
  ok('A8 rerender does not duplicate timeout Release',
    E8Reload("db.transactions.filter(t=>t.object==='AD-10248'&&t.event==='Release').length")===1);
  E8Reload("bookingDetail('AD-10260')");
  ok('A8 unpublished listing warning is displayed and Approve is disabled',
    /The promoted listing is no longer published/.test($('#editor').textContent) &&
    !!$('#editor button[disabled]'));
  E8Reload("rejectBooking('AD-10245')");
  submit('#confirm form'); await wait(80);
  ok('A8 Reject offers the new unavailable-listing reason', /Promoted listing no longer available/.test($('#confirm').textContent));
  ok('A8 Reject without a reason is blocked',
    E8Reload("db.bookings.find(b=>b.id==='AD-10245').status")==='Pending Review' &&
    /Select a reason/.test($('#confirmError').textContent));
  ok('A8 Booking Approvals page has no runtime errors', dom.runtimeErrors.length===0, dom.runtimeErrors.join(' | '));
  w.close();

  results.forEach(([status,name,detail])=>console.log(status+'  '+name+(detail?' ['+detail+']':'')));
  const failures = results.filter(row=>row[0]==='FAIL').length;
  console.log('\n'+(results.length-failures)+'/'+results.length+' PASS, '+failures+' FAIL');
  if (failures) process.exitCode=1;
})().catch(error=>{ console.error('TEST HARNESS ERROR',error); process.exit(1); });
