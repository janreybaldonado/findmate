from django.conf import settings
from django.core.mail import send_mail


def notify(user, subject, message):
    """Email the claimant. Uses the console backend in development; never breaks a workflow."""
    try:
        send_mail(f"[FindMate] {subject}", message, settings.DEFAULT_FROM_EMAIL, [user.email], fail_silently=True)
    except Exception:  # pragma: no cover
        pass
