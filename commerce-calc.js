(function (root) {
  'use strict';

  function floorYen(value) {
    return Math.floor(Number(value) + 1e-9);
  }

  function adPackage(options) {
    const o = options || {};
    const rates = Array.isArray(o.monthlyRates) ? o.monthlyRates : [];
    const discounts = Array.isArray(o.monthIndexPct) ? o.monthIndexPct : [];
    const hometownPct = Number(o.hometownPct) || 0;
    const taxPct = Number(o.taxPct) || 0;

    const months = rates.map(function (monthlyRate, index) {
      const rate = Number(monthlyRate) || 0;
      const idxPct = Number(discounts[index]) || 0;
      const net = floorYen(rate * (1 - hometownPct / 100) * (1 - idxPct / 100));
      return { rate: rate, idxPct: idxPct, hometownPct: hometownPct, net: net };
    });
    const net = months.reduce(function (total, month) { return total + month.net; }, 0);
    const tax = floorYen(net * taxPct / 100);
    return { months: months, net: net, tax: tax, gross: net + tax };
  }

  function upgradeQuote(options) {
    const o = options || {};
    const oldPrice = Number(o.oldPrice) || 0;
    const newPrice = Number(o.newPrice) || 0;
    const remainingFraction = Number(o.remainingFraction) || 0;
    const taxPct = Number(o.taxPct) || 0;
    const credit = Math.round(oldPrice * remainingFraction);
    const charge = o.sameCycle ? Math.round(newPrice * remainingFraction) : newPrice;
    const dueNet = charge - credit;
    const tax = floorYen(dueNet * taxPct / 100);
    const dueGross = dueNet + tax;
    const allowed = dueNet > 0;
    return {
      allowed: allowed, credit: credit, charge: charge, dueNet: dueNet,
      tax: tax, dueGross: dueGross,
      reason: allowed ? null : 'Amount due must be greater than zero.'
    };
  }

  function classifyPlanChange(current, target) {
    const cur = current || {};
    const tgt = target || {};
    const tierUpgrade = Number(tgt.tier) > Number(cur.tier) &&
      Number(tgt.cycleMonths) >= Number(cur.cycleMonths);
    const cycleUpgrade = Number(tgt.tier) === Number(cur.tier) &&
      Number(tgt.cycleMonths) > Number(cur.cycleMonths);
    return tierUpgrade || cycleUpgrade ? 'upgrade' : 'blocked';
  }

  root.CommerceCalc = {
    floorYen: floorYen,
    adPackage: adPackage,
    upgradeQuote: upgradeQuote,
    classifyPlanChange: classifyPlanChange
  };
})(typeof window !== 'undefined' ? window : globalThis);
