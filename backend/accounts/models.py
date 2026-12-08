from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """FindMate user. Role drives what the person may do (see accounts/permissions.py)."""

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        FACULTY = "faculty", "Faculty / Employee"
        STAFF = "staff", "OSAS Staff"
        SECURITY = "security", "Campus Security Officer"
        ADMIN = "admin", "System Administrator"

    email = models.EmailField("email address", unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    id_number = models.CharField("student / employee no.", max_length=30, blank=True)
    contact_number = models.CharField(max_length=20, blank=True)
    department = models.CharField("college / department / program", max_length=120, blank=True)

    REQUIRED_FIELDS = ["email"]

    def save(self, *args, **kwargs):
        if self.role == self.Role.ADMIN:
            self.is_staff = True  # lets system admins open the Django admin site
        super().save(*args, **kwargs)

    # --- capability flags used by permissions + frontend ---------------------
    @property
    def is_osas(self):
        """Any back-office user: OSAS staff, security officer, admin."""
        return self.is_superuser or self.role in (self.Role.STAFF, self.Role.SECURITY, self.Role.ADMIN)

    @property
    def can_review(self):
        """May approve/reject claims, dispose items, read audit trail & evaluation."""
        return self.is_superuser or self.role in (self.Role.STAFF, self.Role.ADMIN)

    @property
    def can_manage_users(self):
        return self.is_superuser or self.role == self.Role.ADMIN

    @property
    def display_name(self):
        return self.get_full_name().strip() or self.email

    def __str__(self):
        return self.display_name
