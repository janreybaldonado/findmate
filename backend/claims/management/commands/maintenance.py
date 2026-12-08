from django.core.management.base import BaseCommand
from django.utils import timezone

from audit.utils import log_action
from catalog.models import Item
from claims.models import Claim


class Command(BaseCommand):
    help = (
        "Daily housekeeping: expire approved claims that were not picked up in time (item goes back to "
        "the public catalog) and print the retention / disposal summary. Schedule it daily "
        "(Windows Task Scheduler or cron)."
    )

    def handle(self, *args, **options):
        today = timezone.localdate()
        expired = 0
        for claim in Claim.objects.filter(status=Claim.Status.APPROVED, pickup_deadline__lt=today).select_related("item"):
            claim.status = Claim.Status.EXPIRED
            claim.save(update_fields=["status", "updated_at"])
            if claim.item.status == Item.Status.RESERVED:
                claim.item.status = Item.Status.STORED
                claim.item.save(update_fields=["status", "updated_at"])
            log_action(None, "claim.expire", claim, item=claim.item.tracking_code)
            expired += 1

        stored = list(Item.objects.filter(status=Item.Status.STORED).select_related("category"))
        overdue = [i for i in stored if i.retention_status == "overdue"]
        soon = [i for i in stored if i.retention_status == "due_soon"]
        self.stdout.write(f"Expired claims: {expired}")
        self.stdout.write(f"Items past retention limit (for disposal): {len(overdue)}")
        for i in overdue:
            self.stdout.write(f"  - {i.tracking_code} {i.title} (due {i.retention_due_date}, {-i.days_until_due} days overdue)")
        self.stdout.write(f"Items due within the warning window: {len(soon)}")
        if overdue or soon:
            log_action(None, "retention.scan", None, overdue=len(overdue), due_soon=len(soon))
