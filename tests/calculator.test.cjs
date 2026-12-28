const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(source.length, 1);
const cases = {
  en: ['en', 'en-US', 'en', 'Calculate cost', 'Compare all models', 'Free online Discovery'],
  'pt-br': ['pt-BR', 'pt-BR', 'pt', 'Calcular custo', 'Comparar todos os modelos', 'Discovery gratuito online'],
  es: ['es', 'es-ES', 'es', 'Calcular coste', 'Comparar todos los modelos', 'Discovery gratuito en línea'],
  fr: ['fr', 'fr-FR', 'fr', 'Calculer le coût', 'Comparer tous les modèles', 'Discovery gratuit en ligne'],
  de: ['de', 'de-DE', 'de', 'Kosten berechnen', 'Alle Modelle vergleichen', 'Kostenloses Online-Discovery']
};

class Element {
  constructor(tag = null) {
    this.tag = tag;
    this.dataset = {};
    this.attrs = new Map();
    this.listeners = new Map();
    this.children = [];
    this.textContent = '';
    this.validity = { badInput: false };
  }
  get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); }
  setAttribute(k, v) { this.attrs.set(k, v); }
  removeAttribute(k) { this.attrs.delete(k); }
  append(...xs) { this.children.push(...xs); }
  replaceChildren(...xs) { this.children = xs; }
  addEventListener(name, fn) { this.listeners.set(name, fn); }
  activate() { this.listeners.get('click')(); }
}

function fixture(search) {
  const groups = {};
  for (const [selector, pattern] of [
    ['data-copy', /data-copy="([^"]+)"/g],
    ['data-language', /data-language="([^"]+)"/g],
    ['data-usd', /data-usd="([^"]+)"/g],
    ['data-directory', /data-directory(?=[\s>])/g],
  ]) {
    groups['[' + selector + ']'] = [...html.matchAll(pattern)].map((m) => {
      const node = new Element();
      node.dataset[selector.slice(5)] = m[1];
      return node;
    });
  }
  const ids = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map((m) => [m[1], new Element()]));
  for (const name of ['tokens', 'apiCalls']) {
    ids[name].value = html.match(new RegExp('id="' + name + '" value="([^"]+)"'))[1];
  }
  ids.modelType.value = html.match(/<select id="modelType" aria-describedby="token-method">\s*<option value="([^"]+)"/)[1];
  ids.results.hidden = true;
  const selectors = {
    '#language-options': ids['language-options'],
    '[data-home]': new Element(),
    '[data-discovery]': new Element(),
    '[data-staffing]': new Element(),
    'meta[name="description"]': new Element()
  };
  const document = {
    documentElement: new Element(),
    getElementById: id => ids[id],
    createElement: tag => new Element(tag),
    querySelector: selector => selectors[selector],
    querySelectorAll: selector => groups[selector]
  };
  const context = { document, location: { search }, URLSearchParams, Intl, fetch: () => assert.fail('Unexpected request') };
  vm.runInNewContext(source[0][1], context);
  return { document, ids, selectors, groups,
    copy: Object.fromEntries(groups['[data-copy]'].map(n => [n.dataset.copy, n.textContent])) };
}
const exactModelNames={"gpt":"GPT-4o","claude":"Claude 3.5 Sonnet","gemini":"Gemini 2.5 Pro","llama":"Llama 3.3 70B","mistral":"Mistral Large 2"};
const tokenMethodCopy={"en":"The token amount is applied separately to input and output: 1 means one million input plus one million output tokens, not one million combined. Only the five exact models in the selector are calculated. GPT-4 Turbo and Claude 3 Opus appear in the reference table for illustration only; API calls are not priced.","pt-br":"A quantidade de tokens é aplicada separadamente à entrada e à saída: 1 significa um milhão de tokens de entrada mais um milhão de saída, não um milhão no total. Só os cinco modelos exatos do seletor são calculados. GPT-4 Turbo e Claude 3 Opus aparecem na tabela apenas como referência; chamadas de API não são precificadas.","es":"La cantidad de tokens se aplica por separado a la entrada y a la salida: 1 significa un millón de tokens de entrada más un millón de salida, no un millón en total. Solo se calculan los cinco modelos exactos del selector. GPT-4 Turbo y Claude 3 Opus aparecen en la tabla únicamente como referencia; las llamadas a la API no se cobran en la estimación.","fr":"La quantité de jetons s’applique séparément à l’entrée et à la sortie : 1 signifie un million de jetons d’entrée plus un million de sortie, et non un million au total. Seuls les cinq modèles exacts du sélecteur sont calculés. GPT-4 Turbo et Claude 3 Opus figurent dans le tableau à titre indicatif seulement ; les appels API ne sont pas chiffrés.","de":"Die Tokenmenge gilt getrennt für Eingabe und Ausgabe: 1 bedeutet eine Million Eingabetokens plus eine Million Ausgabetokens, nicht eine Million insgesamt. Berechnet werden nur die fünf konkreten Modelle im Auswahlmenü. GPT-4 Turbo und Claude 3 Opus stehen nur zur Orientierung in der Referenztabelle; API-Aufrufe werden nicht bepreist."};
function checkMethod(markup){
 const options=[...markup.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(([,value,name])=>[value,name]);
 assert.deepEqual(options,Object.entries(exactModelNames));
 assert.match(markup,/<input[^>]*id="tokens"[^>]*aria-describedby="token-method"/);
 assert.match(markup,/<select id="modelType" aria-describedby="token-method">/);
 assert.match(markup,/<p id="token-method" data-copy="tokenMethod">/);
}
checkMethod(html);
assert.throws(()=>checkMethod(html.replace('>GPT-4o</option>','>GPT-4 / GPT-4o</option>')));
assert.throws(()=>checkMethod(html.replace('aria-describedby="token-method"','')));
assert.throws(()=>checkMethod(html.replace('id="token-method"','id="missing-method"')));
const finopsLabels={"en":"Review cost per accepted result in FinOps","pt-br":"Revisar o custo por resultado aceito no FinOps","es":"Revisar el coste por resultado aceptado en FinOps","fr":"Examiner le coût par résultat accepté dans FinOps","de":"Kosten pro akzeptiertem Ergebnis im FinOps prüfen"};
const finopsNotes={"en":"A token-cost estimate is not a total cost or a cost per accepted result. Include rejected results, retries and operating costs; compare quality using the same criteria. No usage data is transferred to the separate fictional FinOps example.","pt-br":"A estimativa de custos de tokens não é um custo total nem um custo por resultado aceito. Inclua resultados rejeitados, novas tentativas e custos operacionais; compare a qualidade com os mesmos critérios. Nenhum dado de consumo é transferido ao exemplo fictício separado do FinOps.","es":"Una estimación del coste de tokens no es el coste total ni el coste por resultado aceptado. Incluye resultados rechazados, reintentos y costes operativos; compara la calidad con los mismos criterios. No se transfieren datos de consumo al ejemplo ficticio independiente de FinOps.","fr":"Une estimation du coût des jetons n’est ni le coût total ni le coût par résultat accepté. Incluez les résultats refusés, les nouvelles tentatives et les coûts opérationnels ; comparez la qualité selon les mêmes critères. Aucune donnée de consommation n’est transférée à l’exemple fictif distinct de FinOps.","de":"Eine Schätzung der Tokenkosten ist weder ein Gesamtkostenwert noch ein Kostenwert pro akzeptiertem Ergebnis. Berücksichtigen Sie abgelehnte Ergebnisse, Wiederholungsversuche und Betriebskosten; vergleichen Sie die Qualität anhand derselben Kriterien. Es werden keine Nutzungsdaten an das separate fiktive FinOps-Beispiel übertragen."};
const finopsURL=key=>'https://ziontechgroup.com/zion-ai-finops/'+(key==='en'?'':cases[key][2]+'/')+'#main';
const row = (table, pos) => table.children[1].children[pos].children.map(n => n.textContent);
const headers = table => table.children[0].children[0].children.map(n => n.textContent);

test('English default and unknown locale load the same original entry point', () => {
  for (const query of ['', '?lang=xx', '?lang=constructor']) {
    const f = fixture(query);
    assert.equal(f.document.documentElement.lang, 'en');
    assert.equal(f.ids.results.hidden, true);
    assert.equal(f.copy.calculate, 'Calculate cost');
    assert.equal(f.selectors['[data-staffing]'].href, 'https://ziontechgroup.com/it-staffing-calculator/');
    assert.equal(f.ids['finops-evidence-link'].href,finopsURL('en'));
  }
  assert.doesNotMatch(html, /<form\b|<script\s[^>]*src=|Plans from \$99|99\.97%|SOC 2|40-60%/i);
  assert.match(html, /<a href="https:\/\/ziontechgroup\.com\/it-staffing-calculator\/" data-staffing data-copy="staffing" lang="en" hreflang="en">/);
  assert.doesNotMatch(html, /\/apps\/it-staffing-calculator\//);
  assert.match(html, /<a id="finops-evidence-link" href="https:\/\/ziontechgroup\.com\/zion-ai-finops\/#main" lang="en" hreflang="en" aria-describedby="finops-note" data-copy="finopsLink">/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'..','README.md'),'utf8'),/API pricing, and total cost of ownership calculator/);
  assert.match(html, /<button id="calculate" type="button"/);
  assert.match(html, /<button id="compareAll" type="button"/);
  for (const id of ['tokens', 'modelType', 'apiCalls']) {
    assert.match(html, new RegExp('<label for="' + id + '"'));
  }
});

for (const [key, [lang, format, dir, calculate, compare, discovery]] of Object.entries(cases)) {
  test('localized results and same-language catalog: ' + lang, () => {
    const f = fixture('?lang=' + key);
    const formatUsd = x => new Intl.NumberFormat(format, { style: 'currency', currency: 'USD' }).format(x);
    assert.equal(f.document.documentElement.lang, lang);
    assert.ok(f.document.title.startsWith(f.copy.title));
    assert.equal(f.selectors['meta[name="description"]'].attrs.get('content'), f.copy.intro);
    assert.equal(f.selectors['#language-options'].attrs.get('aria-label'), ({en:'Languages', 'pt-br':'Idiomas', es:'Idiomas', fr:'Langues', de:'Sprachen'})[key]);
    assert.equal(f.copy.calculate, calculate);
    assert.equal(f.copy.compare, compare);
    assert.equal(f.copy.discovery, discovery);
    const active = f.groups['[data-language]'].filter(n => n.attrs.get('aria-current') === 'page');
    assert.equal(active.length, 1);
    assert.equal(active[0].dataset.language, key);
    const navLink = key === 'en' ? '?' : '?lang=' + key;
    assert.ok(html.includes('href="' + navLink + '" lang="' + lang + '" hreflang="' + lang + '"'));
    assert.ok(f.groups['[data-directory]'].length === 2);
    for (const a of f.groups['[data-directory]']) {
      assert.equal(a.href, 'https://ziontechgroup.com/zion-app-network/directory-' + dir + '.html');
    }
    assert.equal(f.selectors['[data-discovery]'].href, 'https://ziontechgroup.com/' + (dir === 'pt' ? '' : dir + '/') + 'discovery/');
    const staffing = f.selectors['[data-staffing]'];
    assert.equal(staffing.href, 'https://ziontechgroup.com/it-staffing-calculator/' + (key === 'en' ? '' : 'index-' + key + '.html'));
    assert.equal(staffing.attrs.get('lang'), lang);
    assert.equal(staffing.attrs.get('hreflang'), lang);
    const finops=f.ids['finops-evidence-link'];
    assert.equal(finops.href,finopsURL(key));
    assert.equal(finops.attrs.get('lang'),lang);
    assert.equal(finops.attrs.get('hreflang'),lang);
    assert.equal(f.copy.finopsLink,finopsLabels[key]);
    assert.equal(f.copy.finopsNote,finopsNotes[key]);
    assert.equal(f.copy.tokenMethod,tokenMethodCopy[key]);
    assert.ok(fs.readFileSync(path.join(__dirname,'..','README.md'),'utf8').includes(finopsURL(key)));
    assert.ok(f.groups['[data-copy]'].every(n => typeof n.textContent === 'string' && n.textContent.length));
    assert.equal(f.groups['[data-usd]'][0].textContent, formatUsd(5));

    f.ids.calculate.activate();
    assert.equal(f.ids.results.hidden, false);
    const table = f.ids.costTable.children[0];
    assert.deepEqual(row(table, 0), ['GPT-4o', formatUsd(5), formatUsd(15), formatUsd(20)]);
    assert.equal(headers(table)[0], f.copy.model);
    assert.ok(f.ids.annualProjection.children[0].textContent.includes(formatUsd(240)));
    assert.ok(f.ids.recommendation.children[0].textContent.includes('Llama 3.3 70B'));
    f.ids.apiCalls.value = '23456';
    f.ids.calculate.activate();
    assert.deepEqual(row(f.ids.costTable.children[0], 0), row(table, 0));
    assert.ok(f.ids.annualProjection.children[1].textContent.includes(new Intl.NumberFormat(format).format(23456)));

    for(const [model,expected] of Object.entries({gpt:[5,15,20],claude:[3,15,18],gemini:[1.25,10,11.25],llama:[0.7,2.5,3.2],mistral:[2,6,8]})){
      f.ids.modelType.value=model;
      f.ids.calculate.activate();
      assert.deepEqual(row(f.ids.costTable.children[0],0),[exactModelNames[model],...expected.map(formatUsd)]);
    }
    f.ids.modelType.value = 'gemini';
    f.ids.tokens.value = '1.25';
    f.ids.calculate.activate();
    assert.deepEqual(row(f.ids.costTable.children[0], 0), ['Gemini 2.5 Pro', formatUsd(1.56), formatUsd(12.5), formatUsd(14.06)]);
    f.ids.compareAll.activate();
    const all = f.ids.costTable.children[0];
    assert.equal(all.children[1].children.length, 5);
    assert.deepEqual(row(all, 2), ['Gemini 2.5 Pro', formatUsd(1.25), formatUsd(10), formatUsd(11.25), formatUsd(14.06), formatUsd(168.72)]);
    assert.deepEqual(headers(all).slice(0, 3), [f.copy.model, f.copy.input, f.copy.output]);

    f.ids.tokens.value = '0';
    f.ids.apiCalls.value = '0';
    f.ids.calculate.activate();
    assert.deepEqual(row(f.ids.costTable.children[0], 0), ['Gemini 2.5 Pro', formatUsd(0), formatUsd(0), formatUsd(0)]);
    assert.ok(f.ids.annualProjection.children[0].textContent.includes(formatUsd(0)));
    assert.ok(f.ids.annualProjection.children[1].textContent.includes(new Intl.NumberFormat(format).format(0)));
    f.ids.compareAll.activate();
    assert.deepEqual(row(f.ids.costTable.children[0], 2).slice(-2), [formatUsd(0), formatUsd(0)]);

    f.ids.tokens.value = '0.005';
    f.ids.apiCalls.value = '';
    f.ids.calculate.activate();
    assert.equal(f.ids.results.hidden, false);
    assert.ok(f.ids.annualProjection.children[1].textContent.includes(new Intl.NumberFormat(format, { maximumSignificantDigits: 15 }).format(0.005)));
    assert.equal(f.ids['input-error'].hidden, true);
    for (const invalid of ['', '-1', 'garbage', '1e308']) {
      f.ids.tokens.value = invalid;
      for (const action of ['calculate', 'compareAll']) {
        f.ids[action].activate();
        assert.equal(f.ids.results.hidden, true);
        assert.equal(f.ids.tokens.attrs.get('aria-invalid'), 'true');
        assert.equal(f.ids['input-error'].hidden, false);
        assert.ok(f.ids['input-error'].textContent.length);
      }
    }
    f.ids.tokens.value = '1';
    for (const invalid of ['-2', '1.5']) {
      f.ids.apiCalls.value = invalid;
      f.ids.calculate.activate();
      assert.equal(f.ids.results.hidden, true);
      assert.equal(f.ids.apiCalls.attrs.get('aria-invalid'), 'true');
    }
    f.ids.apiCalls.value = '10000';
    f.ids.calculate.activate();
    assert.equal(f.ids['input-error'].hidden, true);
    assert.equal(f.ids.tokens.attrs.has('aria-invalid'), false);
    assert.equal(f.ids.apiCalls.attrs.has('aria-invalid'), false);
  });
}

const roundingCopy={"en":["Both views add the separately rounded input and output costs (USD cents), then multiply the monthly total by 12 for the annual illustration. For 0.003 million tokens in each direction, the GPT-4o example displays USD 0.01 + 0.04 = 0.05 per month, or USD 0.60 for 12 identical months. For unequal volumes, use a separate scenario; do not add the two calculators’ totals. These are rounded illustrations, not exact billing amounts. No usage data is transferred.","Explore separate input/output assumptions in the LLM Cost Optimizer"],"pt-br":["As duas visualizações somam os custos de entrada e saída arredondados separadamente (centavos de USD) e multiplicam o total mensal por 12 para ilustrar o ano. Com 0,003 milhão de tokens em cada direção, o exemplo GPT-4o exibe USD 0,01 + 0,04 = 0,05 por mês, ou USD 0,60 em 12 meses iguais. Para volumes diferentes, use um cenário separado; não some os totais das duas calculadoras. São exemplos arredondados, não valores exatos de faturamento. Nenhum dado de consumo é transferido.","Explorar premissas separadas de entrada e saída no LLM Cost Optimizer"],"es":["Ambas vistas suman los costes de entrada y salida redondeados por separado (centavos de USD) y multiplican el total mensual por 12 para ilustrar el año. Con 0,003 millones de tokens en cada dirección, el ejemplo GPT-4o muestra USD 0,01 + 0,04 = 0,05 al mes, o USD 0,60 en 12 meses idénticos. Para volúmenes distintos, utilice otro escenario; no sume los totales de las dos calculadoras. Son ejemplos redondeados, no importes exactos de facturación. No se transfieren datos de consumo.","Explorar supuestos separados de entrada y salida en LLM Cost Optimizer"],"fr":["Les deux vues additionnent les coûts d’entrée et de sortie arrondis séparément (centimes de USD), puis multiplient le total mensuel par 12 pour illustrer l’année. Pour 0,003 million de jetons dans chaque sens, l’exemple GPT-4o affiche USD 0,01 + 0,04 = 0,05 par mois, soit USD 0,60 pour 12 mois identiques. Pour des volumes différents, utilisez un scénario distinct ; n’additionnez pas les totaux des deux calculateurs. Ce sont des exemples arrondis, non des montants de facturation exacts. Aucune donnée d’utilisation n’est transférée.","Explorer les hypothèses distinctes d’entrée et de sortie dans LLM Cost Optimizer"],"de":["Beide Ansichten addieren die getrennt gerundeten Eingabe- und Ausgabekosten (US-Cent) und multiplizieren den Monatswert für das Jahresbeispiel mit 12. Bei 0,003 Millionen Tokens je Richtung zeigt das GPT-4o-Beispiel USD 0,01 + 0,04 = 0,05 pro Monat, also USD 0,60 für 12 identische Monate. Verwenden Sie bei unterschiedlichen Mengen ein separates Szenario; addieren Sie die Summen beider Rechner nicht. Dies sind gerundete Beispiele, keine exakten Abrechnungsbeträge. Es werden keine Nutzungsdaten übertragen.","Getrennte Eingabe- und Ausgabeannahmen im LLM Cost Optimizer erkunden"]};
for(const [key,[lang,locale]] of Object.entries(cases)) {
  test('consistent cent-rounded monthly and annual comparison: '+lang,()=>{
    const f=fixture('?lang='+key);
    const usd=x=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(x);
    const link=f.ids['llm-assumptions-link'];
    assert.equal(link.href,'https://ziontechgroup.com/llm-cost-optimizer/'+(key==='en'?'':'index-'+key+'.html')+'#cost-comparison');
    assert.equal(link.attrs.get('lang'),lang);
    assert.equal(link.attrs.get('hreflang'),lang);
    assert.equal(f.copy.roundingNote,roundingCopy[key][0]);
    assert.equal(f.copy.llmLink,roundingCopy[key][1]);
    assert.match(html,/<a id="llm-assumptions-link"[^>]*aria-describedby="rounding-note"/);
    f.ids.tokens.value='0.003';
    f.ids.calculate.activate();
    assert.deepEqual(row(f.ids.costTable.children[0],0),['GPT-4o',usd(.01),usd(.04),usd(.05)]);
    assert.ok(f.ids.annualProjection.children[0].textContent.includes(usd(.60)));
    const inputs=['0','0.001','0.003','0.017','0.025','1','1.25','1000000'];
    for(const tokens of inputs) {
      f.ids.tokens.value=tokens;
      f.ids.compareAll.activate();
      const all=f.ids.costTable.children[0];
      for(const [i,model] of Object.keys(exactModelNames).entries()) {
        f.ids.modelType.value=model;
        f.ids.calculate.activate();
        const monthly=row(f.ids.costTable.children[0],0).at(-1);
        assert.equal(monthly,row(all,i).at(-2));
        assert.ok(f.ids.annualProjection.children[0].textContent.includes(row(all,i).at(-1)));
      }
    }
  });
}
