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
  ids.modelType.value = html.match(/<select id="modelType">\s*<option value="([^"]+)"/)[1];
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
const row = (table, pos) => table.children[1].children[pos].children.map(n => n.textContent);
const headers = table => table.children[0].children[0].children.map(n => n.textContent);

test('English default and unknown locale load the same original entry point', () => {
  for (const query of ['', '?lang=xx', '?lang=constructor']) {
    const f = fixture(query);
    assert.equal(f.document.documentElement.lang, 'en');
    assert.equal(f.ids.results.hidden, true);
    assert.equal(f.copy.calculate, 'Calculate cost');
    assert.equal(f.selectors['[data-staffing]'].href, 'https://ziontechgroup.com/it-staffing-calculator/');
  }
  assert.doesNotMatch(html, /<form\b|<script\s[^>]*src=|Plans from \$99|99\.97%|SOC 2|40-60%/i);
  assert.match(html, /<a href="https:\/\/ziontechgroup\.com\/it-staffing-calculator\/" data-staffing data-copy="staffing" lang="en" hreflang="en">/);
  assert.doesNotMatch(html, /\/apps\/it-staffing-calculator\//);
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
