const assert = require('node:assert/strict');
require('../commerce-calc.js');
const C = globalThis.CommerceCalc;
let passed = 0, failed = 0;
function check(id, name, actual, expected) {
  try { assert.deepStrictEqual(actual, expected); console.log(`PASS ${id} ${name}`); passed++; }
  catch (error) { console.log(`FAIL ${id} ${name}`); console.log(`  expected: ${JSON.stringify(expected)}`); console.log(`  actual:   ${JSON.stringify(actual)}`); failed++; }
}
function pkg(rate, months, idx, home = 0, tax = 10) {
  return C.adPackage({ monthlyRates: Array(months).fill(rate), monthIndexPct: idx, hometownPct: home, taxPct: tax });
}
const totals = q => ({ net:q.net, tax:q.tax, gross:q.gross });
check('V1','adPackage one month',totals(pkg(100000,1,[0])),{net:100000,tax:10000,gross:110000});
check('V2','adPackage two months',totals(pkg(100000,2,[0,2])),{net:198000,tax:19800,gross:217800});
check('V3','adPackage three months',totals(pkg(100000,3,[0,2,5])),{net:293000,tax:29300,gross:322300});
check('V4','adPackage hometown three months',{months:pkg(100000,3,[0,2,5],10).months.map(m=>m.net),...totals(pkg(100000,3,[0,2,5],10))},{months:[90000,88200,85500],net:263700,tax:26370,gross:290070});
check('V5','adPackage 98000 three months',{months:pkg(98000,3,[0,2,5]).months.map(m=>m.net),...totals(pkg(98000,3,[0,2,5]))},{months:[98000,96040,93100],net:287140,tax:28714,gross:315854});
check('V6','adPackage 95000 hometown three months',{months:pkg(95000,3,[0,2,5],10).months.map(m=>m.net),...totals(pkg(95000,3,[0,2,5],10))},{months:[85500,83790,81225],net:250515,tax:25051,gross:275566});
check('V7','upgradeQuote same cycle 16/31',C.upgradeQuote({oldPrice:70000,newPrice:126000,sameCycle:true,remainingFraction:16/31,taxPct:10}),{allowed:true,credit:36129,charge:65032,dueNet:28903,tax:2890,dueGross:31793,reason:null});
check('V8','upgradeQuote same cycle 11/12',C.upgradeQuote({oldPrice:240000,newPrice:540000,sameCycle:true,remainingFraction:11/12,taxPct:10}),{allowed:true,credit:220000,charge:495000,dueNet:275000,tax:27500,dueGross:302500,reason:null});
check('V9','upgradeQuote different cycle negative due',C.upgradeQuote({oldPrice:240000,newPrice:50000,sameCycle:false,remainingFraction:11/12,taxPct:10}),{allowed:false,credit:220000,charge:50000,dueNet:-170000,tax:-17000,dueGross:-187000,reason:'Amount due must be greater than zero.'});
check('V10','classify higher tier',C.classifyPlanChange({tier:2,cycleMonths:1},{tier:3,cycleMonths:12}),'upgrade');
check('V11','classify same tier longer cycle',C.classifyPlanChange({tier:2,cycleMonths:1},{tier:2,cycleMonths:12}),'upgrade');
check('V12','classify same tier shorter cycle',C.classifyPlanChange({tier:2,cycleMonths:12},{tier:2,cycleMonths:1}),'blocked');
check('V13','classify higher tier shorter cycle',C.classifyPlanChange({tier:2,cycleMonths:12},{tier:3,cycleMonths:1}),'blocked');
check('V14','classify lower tier',C.classifyPlanChange({tier:3,cycleMonths:1},{tier:2,cycleMonths:1}),'blocked');
console.log(`\nResult: ${passed}/14 PASS, ${failed}/14 FAIL`);
if (failed) process.exitCode = 1;
