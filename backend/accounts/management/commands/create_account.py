import os

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User


class Command(BaseCommand):
    help = (
        "Create (or reset) an account, e.g. an OSAS staff login. Safe to run again: "
        "if the email exists, its role, name and password are updated."
    )

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--password", default=os.environ.get("FINDMATE_NEW_PASSWORD", ""))
        parser.add_argument("--role", default="staff", choices=[r for r, _ in User.Role.choices])
        parser.add_argument("--first-name", default="OSAS")
        parser.add_argument("--last-name", default="Staff")
        parser.add_argument("--id-number", default="")

    def handle(self, *args, **o):
        email = o["email"].strip().lower()
        if not o["password"] or len(o["password"]) < 8:
            raise CommandError("Give a password of at least 8 characters (--password).")
        user, created = User.objects.get_or_create(
            email=email, defaults={"username": email, "first_name": o["first_name"], "last_name": o["last_name"]}
        )
        user.role = o["role"]
        user.first_name, user.last_name = o["first_name"], o["last_name"]
        if o["id_number"]:
            user.id_number = o["id_number"]
        user.is_active = True
        user.set_password(o["password"])
        user.save()
        self.stdout.write(self.style.SUCCESS(f"{'Created' if created else 'Updated'} {o['role']} account: {email}"))
