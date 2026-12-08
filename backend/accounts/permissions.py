from rest_framework.permissions import BasePermission


class IsOsas(BasePermission):
    """OSAS staff, campus security and administrators."""

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_osas)


class CanReview(BasePermission):
    """OSAS staff and administrators (claim approval, disposal, audit, evaluation)."""

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.can_review)


class IsSystemAdmin(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.can_manage_users)
