"""
Assistive match score between a claimant's proof and the item's PRIVATE record.

It never approves anything by itself - it only gives the OSAS reviewer a quick,
explainable indicator ("Specific Objective 3: claim matching accuracy" in the pilot).
"""
import re


def _norm(value):
    return re.sub(r"[^a-z0-9]", "", (value or "").lower())


def _tokens(value):
    return set(re.findall(r"[a-z0-9]{3,}", (value or "").lower()))


def score_claim(item, claim):
    """Return (score 0-100 or None, details dict). Only criteria the item actually has are scored."""
    proof_text = " ".join([claim.proof_description, claim.proof_extra, claim.proof_serial])
    proof_tokens = _tokens(proof_text)
    details = {}
    earned = possible = 0

    if item.serial_number:
        possible += 40
        a, b = _norm(claim.proof_serial), _norm(item.serial_number)
        if a and a == b:
            pts, res = 40, "exact"
        elif a and min(len(a), len(b)) >= 4 and (a in b or b in a):
            pts, res = 20, "partial"
        elif b and b in _norm(proof_text):
            pts, res = 30, "mentioned"
        else:
            pts, res = 0, "none"
        earned += pts
        details["serial"] = {"points": pts, "max": 40, "result": res}

    if item.identifying_marks:
        possible += 40
        marks = _tokens(item.identifying_marks)
        hit = len(marks & proof_tokens)
        ratio = hit / len(marks) if marks else 0
        pts = round(40 * min(1.0, ratio * 1.25))  # naming ~80% of the marks is already a full match
        earned += pts
        details["marks"] = {"points": pts, "max": 40, "matched_terms": hit, "total_terms": len(marks)}

    attr_max = attr_pts = 0
    if item.color:
        attr_max += 10
        if _norm(item.color) in _norm(proof_text):
            attr_pts += 10
    if item.brand:
        attr_max += 10
        if _norm(item.brand) in _norm(proof_text):
            attr_pts += 10
    if attr_max:
        possible += attr_max
        earned += attr_pts
        details["attributes"] = {"points": attr_pts, "max": attr_max}

    # informational consistency checks (not scored)
    loc = _tokens(item.location_found.name)
    details["location_overlap"] = bool(loc & _tokens(claim.proof_lost_location))
    details["lost_before_found"] = claim.proof_lost_date <= item.date_found

    score = round(earned / possible * 100) if possible else None
    return score, details
