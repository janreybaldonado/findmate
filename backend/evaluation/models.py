from django.conf import settings
from django.db import models
from django.utils import timezone


class SurveyResponse(models.Model):
    respondent = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="survey_response")
    respondent_type = models.CharField(max_length=12)
    answers = models.JSONField()  # {"fs1": 5, "fs2": 4, ...}
    comments = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class TimeStudySample(models.Model):
    """Processing-time comparison: manual (before) vs FindMate (after)."""

    class Method(models.TextChoices):
        MANUAL = "manual", "Manual (logbook)"
        SYSTEM = "system", "FindMate"

    class Task(models.TextChoices):
        INQUIRY = "inquiry", "Item inquiry"
        CLAIM = "claim", "Claim processing"
        LOGGING = "logging", "Item logging / intake"

    method = models.CharField(max_length=8, choices=Method.choices)
    task = models.CharField(max_length=10, choices=Task.choices)
    minutes = models.DecimalField(max_digits=7, decimal_places=2)
    notes = models.CharField(max_length=200, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class PilotLogEntry(models.Model):
    """Pilot Phase Feedback Log kept by OSAS staff during the 4-week pilot."""

    class Kind(models.TextChoices):
        OBSERVATION = "observation", "Observation"
        ERROR = "error", "Error / bug"
        SUGGESTION = "suggestion", "Suggestion"

    class Severity(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"

    date = models.DateField(default=timezone.localdate)
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.OBSERVATION)
    severity = models.CharField(max_length=6, choices=Severity.choices, default=Severity.LOW)
    description = models.TextField()
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.OPEN)
    logged_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
