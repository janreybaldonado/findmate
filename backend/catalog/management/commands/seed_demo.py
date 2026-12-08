from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import User
from catalog.models import Category, Item, Location, PrivacyRule

CATEGORIES = [
    ("Electronics", "electronics", False),
    ("Accessories", "accessories", False),
    ("Documents & IDs", "documents-ids", True),
    ("Bags & Wallets", "bags-wallets", True),
    ("Drinkware & Containers", "drinkware", False),
    ("Books & School Supplies", "school-supplies", False),
    ("Clothing", "clothing", False),
    ("Keys", "keys", False),
]

# Generic campus areas - edit them in the Django admin (/admin) to match the real campus map.
LOCATIONS = [
    "College of Computer Studies (CCS) Building", "Library", "Cafeteria / Canteen", "Gymnasium / Covered Court",
    "Administration Building", "Main Gate / Security Post", "Classroom Building", "Open Grounds / Walkways",
]

PRIVACY_RULES = [
    ("Student / employee numbers", r"\b\d{2,4}-\d{3,6}\b", "[ID no. hidden]"),
    ("PH mobile numbers", r"\b(?:\+?63|0)9\d{9}\b", "[number hidden]"),
    ("Email addresses", r"[\w.+-]+@[\w-]+\.[\w.-]+", "[email hidden]"),
    ("Serial-like codes", r"\b(?=[A-Za-z0-9-]*\d)(?=[A-Za-z0-9-]*[A-Za-z])[A-Za-z0-9-]{8,}\b", "[serial hidden]"),
]

# (title, category slug, color, brand, description, location, days ago, serial, marks)
SAMPLE_ITEMS = [
    ("Black wireless earbuds with charging case", "electronics", "Black", "Soundcore", "Found beside a charging station.", 0, 3, "SC-A3948-77XK", "Small white sticker with a star on the case lid"),
    ("Scientific calculator", "school-supplies", "Gray", "Casio", "Left on a desk after an exam.", 6, 9, "CS991EX-4421", "Initials 'M.R.' written in marker at the back"),
    ("Stainless steel tumbler", "drinkware", "Blue", "Hydro Flask", "Found near the water station.", 2, 14, "", "Dent on the bottom; a sunflower sticker"),
    ("Flash drive 32GB", "electronics", "Red", "Kingston", "Plugged into a lab PC.", 0, 21, "KT32-0098123", "Keychain with a small turtle charm"),
    ("Student ID card", "documents-ids", "White", "", "Handed in at the guard house.", 5, 4, "", "Name on front; laminated edge peeling"),
    ("Brown leather wallet", "bags-wallets", "Brown", "", "Found in the library.", 1, 28, "", "Contains a folded receipt and a blue pen"),
    ("Prescription eyeglasses", "accessories", "Black", "", "Left on a bench.", 7, 40, "", "Thin gold temple tips; case has a ribbon"),
    ("Umbrella", "accessories", "Navy", "", "Found in the hallway.", 6, 172, "", "Wooden curved handle, tag reading 'Dela'"),
    ("Gray hoodie", "clothing", "Gray", "Uniqlo", "Found on the bleachers.", 3, 195, "", "Hood string missing; small tear on left sleeve"),
    ("House key with lanyard", "keys", "Green", "", "Found on the walkway.", 7, 188, "", "Green lanyard with a paw print"),
]


class Command(BaseCommand):
    help = "Create categories, locations, privacy rules, demo accounts and sample items."

    def add_arguments(self, parser):
        parser.add_argument("--password", default="FindMate#2027", help="Password for the demo accounts")
        parser.add_argument("--no-samples", action="store_true", help="Skip sample items and demo students")

    def handle(self, *args, **opts):
        for name, slug, sensitive in CATEGORIES:
            Category.objects.get_or_create(slug=slug, defaults={"name": name, "is_sensitive": sensitive})
        for name in LOCATIONS:
            Location.objects.get_or_create(name=name)
        for name, pattern, repl in PRIVACY_RULES:
            PrivacyRule.objects.get_or_create(name=name, defaults={"pattern": pattern, "replacement": repl})

        pw = opts["password"]
        accounts = [
            ("admin@findmate.local", "System", "Administrator", User.Role.ADMIN, "", True),
            ("osas.staff@findmate.local", "Maria", "Santos", User.Role.STAFF, "EMP-0001", False),
            ("security@findmate.local", "Roberto", "Reyes", User.Role.SECURITY, "EMP-0002", False),
        ]
        if not opts["no_samples"]:
            accounts += [
                ("student@findmate.local", "Juan", "Dela Cruz", User.Role.STUDENT, "2024-00123", False),
                ("faculty@findmate.local", "Ana", "Lopez", User.Role.FACULTY, "EMP-0100", False),
            ]
        for email, first, last, role, idno, superuser in accounts:
            user, created = User.objects.get_or_create(email=email, defaults={
                "username": email, "first_name": first, "last_name": last, "role": role, "id_number": idno,
                "is_staff": role == User.Role.ADMIN, "is_superuser": superuser,
            })
            if created:
                user.set_password(pw)
                user.save()

        if not opts["no_samples"] and not Item.objects.exists():
            staff = User.objects.get(email="osas.staff@findmate.local")
            locs = list(Location.objects.order_by("id"))
            today = timezone.localdate()
            for title, slug, color, brand, desc, loc_i, days, serial, marks in SAMPLE_ITEMS:
                Item.objects.create(
                    title=title, category=Category.objects.get(slug=slug), color=color, brand=brand, description=desc,
                    location_found=locs[loc_i % len(locs)], date_found=today - timedelta(days=days),
                    serial_number=serial, identifying_marks=marks, storage_location="OSAS cabinet A",
                    logged_by=staff, photo_public=True,
                )
        self.stdout.write(self.style.SUCCESS(
            f"Seed complete. Demo accounts use password: {pw}  (admin@findmate.local, osas.staff@findmate.local, "
            f"security@findmate.local, student@findmate.local, faculty@findmate.local)"
        ))
