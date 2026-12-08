"""
ISO/IEC 25010 evaluation instrument for FindMate (Specific Objective 5).

Five-point Likert scale, 8 product-quality characteristics. Target from DOST Form 2B-1:
n = 30 respondents and an overall mean >= 4.20.
"""

SCALE = [
    (5, "Strongly Agree"),
    (4, "Agree"),
    (3, "Neutral"),
    (2, "Disagree"),
    (1, "Strongly Disagree"),
]

CHARACTERISTICS = [
    ("functional_suitability", "Functional Suitability", [
        ("fs1", "The system provides all the functions I need to log, search and claim lost items."),
        ("fs2", "The functions work correctly and give the results I expect."),
        ("fs3", "The claim verification steps are appropriate for confirming real ownership."),
    ]),
    ("performance_efficiency", "Performance Efficiency", [
        ("pe1", "Pages and search results load quickly."),
        ("pe2", "The system lets me finish a task faster than the manual logbook process."),
    ]),
    ("compatibility", "Compatibility", [
        ("co1", "The system works well on the devices and browsers I use (phone, tablet, computer)."),
        ("co2", "The QR/barcode scanning works with the camera or scanner available at the office."),
    ]),
    ("usability", "Usability", [
        ("us1", "The system is easy to learn and use without help."),
        ("us2", "The screens, buttons and messages are clear and easy to understand."),
        ("us3", "The system helps me avoid and recover from mistakes."),
    ]),
    ("reliability", "Reliability", [
        ("re1", "The system is available whenever I need it."),
        ("re2", "The system handles errors without losing my data."),
    ]),
    ("security", "Security", [
        ("se1", "Private details (serial numbers, marks, personal data) are protected from public view."),
        ("se2", "Only authorized people can access staff and administrative functions."),
        ("se3", "The system keeps a record of who did what (audit trail)."),
    ]),
    ("maintainability", "Maintainability", [
        ("ma1", "The system is easy to update, e.g. adding categories, locations and privacy rules."),
        ("ma2", "The reports and logs make it easy to find and fix problems."),
    ]),
    ("portability", "Portability", [
        ("po1", "The system can easily be used by other offices or campuses without major changes."),
        ("po2", "The system can be installed and set up in a new environment with little effort."),
    ]),
]

RESPONDENT_TYPES = [
    ("osas", "OSAS personnel"),
    ("security", "Campus security officer"),
    ("student", "Student"),
    ("faculty", "Faculty / employee"),
    ("it_expert", "IT expert"),
]

BANDS = [
    (4.21, "Excellent"),
    (3.41, "Very Good"),
    (2.61, "Good"),
    (1.81, "Fair"),
    (1.00, "Poor"),
]


def interpret(mean):
    if mean is None:
        return None
    for floor, label in BANDS:
        if mean >= floor:
            return label
    return "Poor"


def all_item_codes():
    return [code for _, _, items in CHARACTERISTICS for code, _ in items]
