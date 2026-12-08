from .models import AuditLog


def _client_ip(request):
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR") or None


def log_action(request, action, obj=None, user=None, **details):
    """Write one audit entry. `request` may be None (e.g. management commands)."""
    actor = user or (getattr(request, "user", None) if request is not None else None)
    if actor is not None and not getattr(actor, "is_authenticated", False):
        actor = None
    target_type = target_id = target_repr = ""
    if obj is not None:
        target_type = obj.__class__.__name__.lower()
        target_id = str(getattr(obj, "pk", ""))
        target_repr = str(obj)[:200]
    return AuditLog.objects.create(
        user=actor,
        user_label=(actor.get_full_name() or actor.email) if actor else "system",
        action=action,
        target_type=target_type,
        target_id=target_id,
        target_repr=target_repr,
        details=details,
        ip_address=_client_ip(request),
    )
