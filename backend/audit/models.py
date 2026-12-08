from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """Append-only trail of every sensitive action (who, what, when, from where)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="audit_logs"
    )
    user_label = models.CharField(max_length=160, blank=True)  # kept even if user is deleted
    action = models.CharField(max_length=60, db_index=True)    # e.g. item.create, claim.approve
    target_type = models.CharField(max_length=40, blank=True)
    target_id = models.CharField(max_length=40, blank=True)
    target_repr = models.CharField(max_length=200, blank=True)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.user_label} {self.action} {self.target_repr}"
