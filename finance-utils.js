// Funções puras compartilhadas pelo app e pelos testes.
(function (root) {
  function recurringKey(item) {
    return [item.id || '', item.nome || '', item.cat || '', Number(item.valor) || 0].join('|');
  }

  function dedupeRecurring(items) {
    const seen = new Set();
    return (Array.isArray(items) ? items : []).filter(item => {
      const key = recurringKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function expandInstallments(total, count, startMonth) {
    const value = Number(total) / Math.max(1, Number(count));
    return Array.from({ length: Math.max(1, Number(count)) }, (_, index) => ({
      monthOffset: Number(startMonth) + index,
      value: Number(value.toFixed(2)),
      installment: index + 1,
      totalInstallments: Number(count)
    }));
  }

  function calculateFinancingSummary(financing) {
    const totalInstallments = Number(financing.numParcelas) || 0;
    const installmentValue = Number(financing.valorParcela) || 0;
    const totalValue = Number(financing.valorTotal) || totalInstallments * installmentValue;
    const installments = financing.parcelas || {};
    let paidCount = 0;
    let paidTotal = 0;
    for (let i = 1; i <= totalInstallments; i += 1) {
      if (installments[i] && installments[i].pago) {
        paidCount += 1;
        paidTotal += Number(installments[i].valor) || installmentValue;
      }
    }
    return {
      paidCount,
      totalInstallments,
      paidTotal,
      remaining: Math.max(totalValue - paidTotal, 0),
      percentage: totalInstallments ? Math.round((paidCount / totalInstallments) * 100) : 0
    };
  }

  root.recurringKey = recurringKey;
  root.dedupeRecurring = dedupeRecurring;
  root.expandInstallments = expandInstallments;
  root.calculateFinancingSummary = calculateFinancingSummary;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { recurringKey, dedupeRecurring, expandInstallments, calculateFinancingSummary };
  }
})(typeof window !== 'undefined' ? window : globalThis);
