"""The FR/EN toggle must never show a missing translation."""
import re

from i18n import SUPPORTED_LANGS, load_catalog, translate


def test_all_languages_have_the_same_keys():
    reference = set(load_catalog("en"))
    for lang in SUPPORTED_LANGS:
        assert set(load_catalog(lang)) == reference, f"{lang}.json keys differ from en.json"


def test_placeholders_match_between_languages():
    placeholder = re.compile(r"\{(\w+)")
    en = load_catalog("en")
    for lang in SUPPORTED_LANGS:
        catalog = load_catalog(lang)
        for key, text in en.items():
            assert set(placeholder.findall(text)) == set(placeholder.findall(catalog[key])), key


def test_translate_formats_and_falls_back():
    assert translate("common.coming_soon", "fr", day=3).endswith("jour 3).")
    assert translate("app.name", "xx") == "PyBI Studio"  # unknown language -> English
    assert translate("does.not.exist", "fr") == "does.not.exist"  # missing key -> key itself
