"""Exercise the calculator's exact checked-out HTML without network navigation."""
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import unittest

from playwright.sync_api import expect, sync_playwright

HTML = Path(__file__).resolve().parents[1] / "index.html"
ORIGIN = "https://ziontechgroup.com"
ENTRY = "/ai-model-cost-calculator/"
LOCALES = {
    "en": ("en", "en-US", "en", "Calculate cost", "Compare all models"),
    "pt-br": ("pt-BR", "pt-BR", "pt", "Calcular custo", "Comparar todos os modelos"),
    "es": ("es", "es-ES", "es", "Calcular coste", "Comparar todos los modelos"),
    "fr": ("fr", "fr-FR", "fr", "Calculer le coût", "Comparer tous les modèles"),
    "de": ("de", "de-DE", "de", "Kosten berechnen", "Alle Modelle vergleichen"),
}


class CalculatorBrowserTest(unittest.TestCase):
    def test_exact_entry_at_both_viewports(self):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            try:
                for width, height in ((390, 640), (1366, 768)):
                    context = browser.new_context(viewport={"width": width, "height": height})
                    try:
                        context.route("**/*", self.serve)
                        page = context.new_page()
                        for key, locale in LOCALES.items():
                            with self.subTest(locale=key, width=width):
                                self.exercise(page, key, locale)
                    finally:
                        context.close()
            finally:
                browser.close()

    @staticmethod
    def serve(route):
        url = urlsplit(route.request.url)
        if url.netloc == "ziontechgroup.com" and url.path == ENTRY:
            route.fulfill(path=HTML, content_type="text/html; charset=utf-8")
            return
        for lang, _, directory, _, _ in LOCALES.values():
            if url.netloc == "ziontechgroup.com" and url.path == f"/zion-app-network/directory-{directory}.html":
                # Verify the navigation request, not the deployed directory content.
                route.fulfill(content_type="text/html; charset=utf-8",
                              body=f'<html lang="{lang}"><main id="directory">Directory</main></html>')
                return
        for key, (lang, _, _, _, _) in LOCALES.items():
            staffing_path = "/it-staffing-calculator/" + ("" if key == "en" else f"index-{key}.html")
            if route.request.method == "GET" and url.netloc == "ziontechgroup.com" and url.path == staffing_path and not url.query:
                route.fulfill(content_type="text/html; charset=utf-8",
                              body=f'<html lang="{lang}"><h1 id="staffing-example">Staffing example fixture</h1></html>')
                return
        for key, (lang, _, directory, _, _) in LOCALES.items():
            finops_path = "/zion-ai-finops/" + ("" if key == "en" else directory + "/")
            if route.request.method == "GET" and route.request.post_data is None and url.netloc == "ziontechgroup.com" and url.path == finops_path and not url.query:
                route.fulfill(content_type="text/html; charset=utf-8",
                              body=f'<html lang="{lang}"><head><link rel="canonical" href="{ORIGIN + finops_path}"></head><main id="main" tabindex="-1"><h1>FinOps fixture</h1></main></html>')
                return
        for key, (lang, _, _, _, _) in LOCALES.items():
            llm_path = "/llm-cost-optimizer/" + ("" if key == "en" else f"index-{key}.html")
            if route.request.method == "GET" and route.request.post_data is None and url.netloc == "ziontechgroup.com" and url.path == llm_path and not url.query:
                route.fulfill(content_type="text/html; charset=utf-8",
                              body=f'<html lang="{lang}"><h2 id="cost-comparison" tabindex="-1">LLM fixture</h2></html>')
                return
        route.abort()

    def exercise(self, page, key, locale):
        lang, formatting, directory, calculate, compare = locale
        page.goto(ORIGIN + ENTRY)
        selector = page.locator(f'[data-language="{key}"]')
        selector.press("Enter")
        url = urlsplit(page.url)
        self.assertEqual(url.path, ENTRY)
        self.assertEqual(parse_qs(url.query), {} if key == "en" else {"lang": [key]})
        expect(page.locator("html")).to_have_attribute("lang", lang)
        expect(selector).to_have_attribute("aria-current", "page")
        expect(page.locator("[data-language][aria-current='page']")).to_have_count(1)

        staffing = page.locator("[data-staffing]")
        staffing_url = ORIGIN + "/it-staffing-calculator/" + ("" if key == "en" else f"index-{key}.html")
        expect(staffing).to_have_attribute("href", staffing_url)
        expect(staffing).to_have_attribute("lang", lang)
        expect(staffing).to_have_attribute("hreflang", lang)
        origin_page = page.url
        page.locator('a[data-copy="cloud"]').press("Tab")
        expect(staffing).to_be_focused()
        staffing.press("Enter")
        expect(page).to_have_url(staffing_url)
        expect(page.locator("html")).to_have_attribute("lang", lang)
        expect(page.locator("#staffing-example")).to_be_visible()
        page.go_back()
        expect(page).to_have_url(origin_page)
        expect(page.locator("html")).to_have_attribute("lang", lang)

        act = page.get_by_role("button", name=calculate, exact=True)
        compare_button = page.get_by_role("button", name=compare, exact=True)
        tokens = page.locator("#tokens")
        calls = page.locator("#apiCalls")
        results = page.locator("#results")
        error = page.locator("#input-error")
        projection = page.locator("#annualProjection")
        expect(results).to_be_hidden()
        expect(tokens).to_have_value("1")
        expect(calls).to_have_value("10000")
        expected_names = ["GPT-4o", "Claude 3.5 Sonnet", "Gemini 2.5 Pro", "Llama 3.3 70B", "Mistral Large 2"]
        expect(page.locator("#modelType option")).to_have_text(expected_names)
        expect(page.locator("#token-method")).to_be_visible()
        expect(page.locator("#token-method")).to_contain_text("GPT-4 Turbo")
        expect(page.locator("#token-method")).to_contain_text("Claude 3 Opus")
        expect(tokens).to_have_attribute("aria-describedby", "token-method")
        expect(page.locator("#modelType")).to_have_attribute("aria-describedby", "token-method")
        expect(page.locator(".card table tbody tr")).to_have_count(7)
        finops = page.locator("#finops-evidence-link")
        finops_url = ORIGIN + "/zion-ai-finops/" + ("" if key == "en" else directory + "/") + "#main"
        expect(finops).to_have_attribute("href", finops_url)
        expect(finops).to_have_attribute("lang", lang)
        expect(finops).to_have_attribute("hreflang", lang)
        expect(finops).to_have_attribute("aria-describedby", "finops-note")
        expect(page.locator("#finops-note")).to_be_visible()
        calls.press("Tab")
        expect(act).to_be_focused()
        page.keyboard.press("Tab")
        expect(compare_button).to_be_focused()
        page.keyboard.press("Tab")
        # Chromium gives a horizontally scrollable reference table its own native
        # keyboard stop on narrow screens. Preserve that accessibility behavior.
        reference_scroll = page.locator(".card .table-scroll:focus")
        if reference_scroll.count():
            self.assertTrue(reference_scroll.evaluate("(e) => e.scrollWidth > e.clientWidth"))
            page.keyboard.press("Tab")
        expect(finops).to_be_focused()
        self.assertEqual(finops.evaluate("(e) => getComputedStyle(e).outlineStyle"), "solid")
        page.keyboard.press("Enter")
        expect(page).to_have_url(finops_url)
        expect(page.locator("html")).to_have_attribute("lang", lang)
        expect(page.locator("link[rel=canonical]")).to_have_attribute("href", finops_url.split("#")[0])
        expect(page.locator("#main")).to_be_focused()
        page.go_back()
        expect(page).to_have_url(origin_page)
        llm = page.locator("#llm-assumptions-link")
        llm_url = ORIGIN + "/llm-cost-optimizer/" + ("" if key == "en" else f"index-{key}.html") + "#cost-comparison"
        expect(llm).to_have_attribute("href", llm_url)
        expect(llm).to_have_attribute("lang", lang)
        expect(llm).to_have_attribute("hreflang", lang)
        expect(llm).to_have_attribute("aria-describedby", "rounding-note")
        expect(page.locator("#rounding-note")).to_contain_text("GPT-4o")
        finops.press("Tab")
        expect(llm).to_be_focused()
        page.keyboard.press("Enter")
        expect(page).to_have_url(llm_url)
        expect(page.locator("html")).to_have_attribute("lang", lang)
        expect(page.locator("#cost-comparison")).to_be_focused()
        page.go_back()
        expect(page).to_have_url(origin_page)
        expect(tokens).to_have_value("1")
        expect(calls).to_have_value("10000")
        expect(page.locator("#modelType")).to_have_value("gpt")
        expect(results).to_be_hidden()
        expect(page.locator("html")).to_have_attribute("lang", lang)
        calls.press("Tab")
        expect(act).to_be_focused()
        page.keyboard.press("Enter")
        expect(results).to_be_visible()
        expect(page.locator("#costTable tbody td").last).to_have_text(self.usd(page, formatting, 20))
        expect(projection).to_contain_text(self.usd(page, formatting, 240))

        calls.fill("17")
        calls.press("Tab")
        expect(act).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#costTable tbody td").last).to_have_text(self.usd(page, formatting, 20))
        expect(projection).to_contain_text("17")

        for model, expected_name, cost in zip(("gpt", "claude", "gemini", "llama", "mistral"),
                                              expected_names, (20, 18, 11.25, 3.2, 8)):
            page.locator("#modelType").select_option(model)
            act.press("Enter")
            expect(page.locator("#costTable tbody th")).to_have_text(expected_name)
            expect(page.locator("#costTable tbody td").last).to_have_text(self.usd(page, formatting, cost))
        page.locator("#modelType").select_option("gemini")
        tokens.fill("0.005")
        calls.fill("")
        act.press("Enter")
        expect(results).to_be_visible()
        expect(error).to_be_hidden()
        expect(projection).to_contain_text(self.number(page, formatting, 0.005))

        page.locator("#modelType").select_option("gpt")
        tokens.fill("0.003")
        act.press("Enter")
        expect(page.locator("#costTable tbody td")).to_have_text([self.usd(page, formatting, x) for x in (0.01, 0.04, 0.05)])
        expect(projection).to_contain_text(self.usd(page, formatting, 0.60))
        compare_button.press("Enter")
        expect(page.locator("#costTable tbody tr").first.locator("td").last).to_have_text(self.usd(page, formatting, 0.60))
        expect(page.locator("#costTable tbody tr").first.locator("td").nth(3)).to_have_text(self.usd(page, formatting, 0.05))
        tokens.fill("0")
        calls.fill("0")
        calls.press("Tab")
        expect(act).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#costTable tbody td").last).to_have_text(self.usd(page, formatting, 0))
        expect(projection).to_contain_text(self.usd(page, formatting, 0))
        page.keyboard.press("Tab")
        expect(compare_button).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("#costTable tbody tr")).to_have_count(5)
        expect(page.locator("#costTable tbody tr").nth(2).locator("td").last).to_have_text(
            self.usd(page, formatting, 0))

        tokens.fill("-1")
        act.press("Enter")
        expect(results).to_be_hidden()
        expect(error).to_be_visible()
        expect(error).not_to_be_empty()
        expect(tokens).to_have_attribute("aria-invalid", "true")
        tokens.fill("1")
        calls.fill("1.5")
        act.press("Enter")
        expect(results).to_be_hidden()
        expect(calls).to_have_attribute("aria-invalid", "true")
        calls.fill("10000")
        act.press("Enter")
        expect(results).to_be_visible()
        expect(error).to_be_hidden()
        self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))

        catalog = page.locator("[data-directory]")
        catalog_url = ORIGIN + f"/zion-app-network/directory-{directory}.html"
        expect(catalog).to_have_count(2)
        expect(catalog.first).to_have_attribute("href", catalog_url)
        expect(catalog.last).to_have_attribute("href", catalog_url)
        catalog.last.press("Enter")
        expect(page).to_have_url(catalog_url)
        expect(page.locator("#directory")).to_be_visible()
        expect(page.locator("html")).to_have_attribute("lang", lang)

    @staticmethod
    def usd(page, locale, value):
        return page.evaluate("([lang, value]) => new Intl.NumberFormat(lang, "
                             "{style: 'currency', currency: 'USD'}).format(value)", [locale, value])

    @staticmethod
    def number(page, locale, value):
        return page.evaluate("([lang, value]) => new Intl.NumberFormat(lang).format(value)", [locale, value])


if __name__ == "__main__":
    unittest.main(verbosity=2)
