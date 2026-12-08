import re
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


def default_retention_days():
    return settings.RETENTION_DEFAULT_DAYS


class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)
    is_sensitive = models.BooleanField(
        default=False,
        help_text="Sensitive categories (IDs, documents, wallets) never show photos, descriptions or titles publicly.",
    )
    retention_days = models.PositiveIntegerField(
        default=default_retention_days,
        help_text="Days an unclaimed item is kept before it is flagged for disposal.",
    )

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Location(models.Model):
    name = models.CharField("location found", max_length=120, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class PrivacyRule(models.Model):
    """Regex-based masking applied to every public title/description (Data Privacy Act of 2012)."""

    name = models.CharField(max_length=80)
    pattern = models.CharField(max_length=300, help_text="Python regular expression")
    replacement = models.CharField(max_length=60, default="[hidden]")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def clean(self):
        try:
            re.compile(self.pattern)
        except re.error as exc:
            raise ValidationError({"pattern": f"Invalid regular expression: {exc}"})

    def __str__(self):
        return self.name


class Item(models.Model):
    class Status(models.TextChoices):
        STORED = "stored", "In custody (available)"
        RESERVED = "reserved", "Claim approved - awaiting pickup"
        RELEASED = "released", "Returned to owner"
        DISPOSED = "disposed", "Disposed / donated"

    class DisposalMethod(models.TextChoices):
        DONATED = "donated", "Donated"
        DISPOSED = "disposed", "Disposed"
        TRANSFERRED = "transferred", "Transferred to another office"

    tracking_code = models.CharField(max_length=20, unique=True, blank=True, editable=False)

    # --- public attributes (masking rules still apply) ---
    title = models.CharField(max_length=120)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="items")
    color = models.CharField(max_length=40, blank=True)
    brand = models.CharField(max_length=60, blank=True)
    description = models.TextField(blank=True)
    location_found = models.ForeignKey(Location, on_delete=models.PROTECT, related_name="items")
    date_found = models.DateField(default=timezone.localdate)
    photo = models.ImageField(upload_to="items/%Y/%m/", null=True, blank=True)
    photo_public = models.BooleanField(default=True)

    # --- private attributes: NEVER exposed by the public API ---
    serial_number = models.CharField(max_length=120, blank=True)
    identifying_marks = models.TextField(blank=True, help_text="Scratches, stickers, engravings, contents, lock-screen, etc.")
    private_notes = models.TextField(blank=True)
    storage_location = models.CharField(max_length=120, blank=True, help_text="Where it is kept inside OSAS")
    surrendered_by_name = models.CharField(max_length=120, blank=True)
    surrendered_by_contact = models.CharField(max_length=60, blank=True)

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.STORED, db_index=True)
    logged_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="logged_items")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # --- disposal audit ---
    disposed_on = models.DateField(null=True, blank=True)
    disposal_method = models.CharField(max_length=12, choices=DisposalMethod.choices, blank=True)
    disposal_remarks = models.TextField(blank=True)
    disposed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="disposed_items")

    class Meta:
        ordering = ["-date_found", "-id"]

    def __str__(self):
        return f"{self.tracking_code} {self.title}"

    # ---- tracking code -------------------------------------------------------
    @staticmethod
    def _next_code():
        prefix = f"FM-{timezone.localdate().year}-"
        last = Item.objects.filter(tracking_code__startswith=prefix).order_by("-tracking_code").first()
        n = int(last.tracking_code.rsplit("-", 1)[1]) + 1 if last else 1
        return f"{prefix}{n:04d}"

    def save(self, *args, **kwargs):
        if not self.tracking_code:
            self.tracking_code = self._next_code()
        super().save(*args, **kwargs)

    # ---- retention tracking (Specific Objective 4) ---------------------------
    @property
    def retention_days(self):
        return self.category.retention_days

    @property
    def retention_due_date(self):
        return self.date_found + timedelta(days=self.retention_days)

    @property
    def days_until_due(self):
        return (self.retention_due_date - timezone.localdate()).days

    @property
    def days_in_custody(self):
        return (timezone.localdate() - self.date_found).days

    @property
    def retention_status(self):
        if self.status == self.Status.STORED:
            d = self.days_until_due
            if d < 0:
                return "overdue"
            if d <= settings.RETENTION_WARNING_DAYS:
                return "due_soon"
            return "ok"
        if self.status == self.Status.RESERVED:
            return "on_hold"
        return "closed"
