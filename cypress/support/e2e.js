/** Videoda ne gösterildiğini anlatan alt yazı. Uzantının parçası değildir. */
Cypress.Commands.add('caption', (text, hold = 2500) => {
  cy.document({ log: false }).then((doc) => {
    let el = doc.getElementById('demo-alt-yazi');
    if (!el) {
      el = doc.createElement('nav');
      el.id = 'demo-alt-yazi';
      el.style.cssText = 'position:fixed;left:24px;bottom:24px;width:720px;z-index:99;background:#17242d;color:#fff;padding:14px 20px;font:600 20px/1.4 system-ui;border-radius:6px';
      doc.body.append(el);
    }
    el.textContent = text;
  });
  cy.wait(hold, { log: false });
});
Cypress.Commands.add('report', () => {
  cy.get('[data-cy=offer] button', { timeout: 15000 }).first().should('have.text', 'Risk raporu çıkar').click();
  cy.get('[data-cy=score]', { timeout: 60000 }).should('be.visible');
});
Cypress.Commands.add('bring', (selector, options = {}) => {
  cy.get(selector).first().scrollIntoView({ duration: 700, offset: { top: -140, left: 0 }, ...options });
});
