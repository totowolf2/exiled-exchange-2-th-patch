import tempfile
import unittest
from pathlib import Path

from package_renderer import inline_overlay_styles


class InlineOverlayStylesTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.assets = Path(self.directory.name)
        self.link = b'<link rel="stylesheet" crossorigin href="/assets/index.css">'

    def test_inlines_vite_output_and_preserves_font_urls(self):
        (self.assets / "index.css").write_bytes(
            b'@charset "UTF-8";.hidden {display:none} @font-face{src:url(/assets/font.woff2)}'
        )
        page = b'<script src="/assets/index.js"></script>' + self.link
        result = inline_overlay_styles(page, self.assets)
        self.assertNotIn(self.link, result)
        self.assertNotIn(b"@charset", result)
        self.assertIn(b"<style>\n.hidden {display:none}", result)
        self.assertIn(b"url(/assets/font.woff2)", result)
        self.assertIn(b'<script src="/assets/index.js">', result)

    def test_rejects_a_missing_stylesheet_reference(self):
        with self.assertRaises(ValueError):
            inline_overlay_styles(b"<html></html>", self.assets)

    def test_rejects_css_that_could_close_the_style_element(self):
        (self.assets / "index.css").write_bytes(b'/* </STYLE> */')
        with self.assertRaises(ValueError):
            inline_overlay_styles(self.link, self.assets)

    def test_rejects_a_missing_stylesheet_file(self):
        with self.assertRaises(FileNotFoundError):
            inline_overlay_styles(self.link, self.assets)


if __name__ == "__main__":
    unittest.main()
