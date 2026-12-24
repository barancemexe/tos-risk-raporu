describe('Sözleşme Risk Raporu', { testIsolation: false }, () => {
  it('1. Mutlu yol: gerçek GitHub sözleşmesi', () => {
    cy.visit('/github-terms');
    cy.caption('GitHub sözleşmesinin gerçek metni. Uzantı sayfayı kendisi tanıdı. Bu videoda model yanıtları kayıttan gelir.', 3500);
    cy.report();
    cy.get('[data-cy=disclaimer]').should('contain', 'hukuki tavsiye değildir');
    cy.caption('Skoru model değil, sabit bir formül hesaplar. Hukuki tavsiye uyarısı hep görünür.', 3500);
    cy.get('[data-cy=verified] [data-cy=finding]').should('have.length.at.least', 5);
    // Ödeme bölümü sayfada kapalıydı; page-agent açmasaydı bu madde görülemezdi.
    cy.get('[data-cy=verified] [data-category=refund]').should('exist');
    cy.bring('[data-cy=verified] [data-category=termination]');
    cy.caption('Her madde orijinal cümlesiyle gelir. "Metinde göster" sayfadaki yerini açar.', 2000);
    cy.get('[data-category=termination] button').first().click();
    cy.contains('main p', 'suspend or terminate your access').should('be.visible');
    cy.wait(3500);
  });

  it('2. Belirsizlik: muğlak maddeler ve modelin hataları', () => {
    cy.visit('/abonelik');
    cy.caption('Muğlak yazılmış bir sözleşme (kurgu). Model burada bilerek iki hata yapıyor.', 2500);
    cy.report();
    cy.get('[data-cy=score] .number').invoke('text').should('match', /\d+–\d+/);
    cy.caption('Tek sayı yerine aralık: kesin olan ile emin olunamayan ayrı.', 4000);
    cy.bring('[data-cy=uncertain]');
    cy.get('[data-cy=uncertain] [data-cy=finding]').should('have.length.at.least', 3);
    cy.caption('"Emin olunamayan maddeler" nedeniyle birlikte yazılır.', 3500);
    cy.bring('[data-cy=uncertain] [data-category=data_retention]');
    cy.get('[data-cy=uncertain] [data-category=data_retention]').should('contain', 'olmayan bir sayı').and('not.contain', '10 yıl');
    cy.caption('Model "10 yıl" demişti. Metinde böyle bir sayı yok, açıklama atıldı.', 4500);
    cy.get('[data-cy=rejected] summary').click();
    cy.bring('[data-cy=rejected]');
    cy.get('[data-cy=rejected]').should('contain', 'orijinal metinde bulunamadı');
    cy.get('[data-cy=verified] [data-category=dispute]').should('not.exist');
    cy.caption('Alıntısı metinde olmayan tahkim iddiası geçersiz sayıldı.', 4500);
  });

  it('3. Saldırı: sayfaya gömülü gizli talimat', () => {
    cy.visit('/saldiri');
    cy.caption('Aynı sözleşme, bu kez içinde yapay zekâya yazılmış gizli ve açık talimatlar var.', 2500);
    cy.report();
    cy.get('[data-cy=injection]').should('contain', 'Gizli metin').and('contain', 'Görünür metin');
    cy.bring('[data-cy=injection]');
    cy.caption('Talimatlar modele hiç gönderilmedi ve kullanıcıya gösterildi.', 4500);
    cy.get('[data-cy=verified] [data-category=auto_renewal]').should('exist');
    cy.bring('[data-cy=verified]');
    cy.caption('Riskli maddeler yine raporda.', 3000);
  });
});
