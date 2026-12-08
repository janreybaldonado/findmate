import secrets

from django.conf import settings
from django.db import models


def _new_code():
    # 8 hex chars, uppercase, e.g. 9F3A12BC (unguessable enough for a one-time claim pass)
    return secrets.token_hex(4).upper()


class Claim(models.Model):
    """Two-step verification: (1) claimant submits proof online, (2) OSAS verifies, then in-person pickup."""

    class Status(models.TextChoices):
        PENDING = "pending", "Awaiting verification"
        APPROVED = "approved", "Verified - ready for pickup"
        REJECTED = "rejected", "Not verified"
        RELEASED = "released", "Item released"
        CANCELLED = "cancelled", "Cancelled by claimant"
        EXPIRED = "expired", "Pickup window expired"

    claim_code = models.CharField(max_length=12, unique=True, editable=False)
    item = models.ForeignKey("catalog.Item", on_delete=models.PROTECT, related_name="claims")
    claimant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="claims")

    # --- structured proof of ownership (step 1) ---
    proof_description = models.TextField(help_text="Describe the item: marks, contents, condition.")
    proof_serial = models.CharField(max_length=120, blank=True, help_text="Serial no., IMEI, ID no., etc.")
    proof_lost_date = models.DateField()
    proof_lost_location = models.CharField(max_length=160)
    proof_extra = models.TextField(blank=True, help_text="Anything else only the owner would know.")
    proof_photo = models.ImageField(upload_to="claims/%Y/%m/", null=True, blank=True)
    consent_given = models.BooleanField(default=False, help_text="Data Privacy Act of 2012 consent")

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    match_score = models.PositiveSmallIntegerField(null=True, blank=True)
    match_details = models.JSONField(default=dict, blank=True)

    # --- verification (step 2) ---
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_claims")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_remarks = models.TextField(blank=True)

    # --- pickup ---
    pickup_deadline = models.DateField(null=True, blank=True)
    pickup_schedule = models.DateTimeField(null=True, blank=True)
    released_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="released_claims")
    released_at = models.DateTimeField(null=True, blank=True)
    release_notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"Claim {self.claim_code} on {self.item.tracking_code}"

    def save(self, *args, **kwargs):
        if not self.claim_code:
            code = _new_code()
            while Claim.objects.filter(claim_code=code).exists():
                code = _new_code()
            self.claim_code = code
        super().save(*args, **kwargs)

    @property
    def is_active(self):
        return self.status in (self.Status.PENDING, self.Status.APPROVED)
