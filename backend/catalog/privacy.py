import re


def load_rules():
    from .models import PrivacyRule

    compiled = []
    for rule in PrivacyRule.objects.filter(is_active=True):
        try:
            compiled.append((re.compile(rule.pattern), rule.replacement))
        except re.error:
            continue  # a bad rule must never break the public catalog
    return compiled


def apply_privacy_rules(text, rules):
    """Mask student numbers, phone numbers, emails, serial-like strings, etc."""
    if not text:
        return text
    for pattern, replacement in rules:
        text = pattern.sub(replacement, text)
    return text
