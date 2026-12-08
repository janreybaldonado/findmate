import csv

from django.http import HttpResponse
from django.utils.dateparse import parse_date
from rest_framework import generics
from rest_framework.views import APIView

from accounts.permissions import CanReview

from .models import AuditLog
from .serializers import AuditLogSerializer


def _filtered(request):
    qs = AuditLog.objects.all()
    p = request.query_params
    if p.get("action"):
        qs = qs.filter(action__startswith=p["action"])
    if p.get("q"):
        q = p["q"]
        qs = qs.filter(user_label__icontains=q) | qs.filter(target_repr__icontains=q)
    if p.get("date_from") and parse_date(p["date_from"]):
        qs = qs.filter(created_at__date__gte=parse_date(p["date_from"]))
    if p.get("date_to") and parse_date(p["date_to"]):
        qs = qs.filter(created_at__date__lte=parse_date(p["date_to"]))
    return qs.order_by("-created_at", "-id")


class AuditLogListView(generics.ListAPIView):
    permission_classes = [CanReview]
    serializer_class = AuditLogSerializer
    filter_backends = []

    def get_queryset(self):
        return _filtered(self.request)


class AuditLogCsvView(APIView):
    permission_classes = [CanReview]

    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="findmate_audit_log.csv"'
        writer = csv.writer(response)
        writer.writerow(["Timestamp", "User", "Action", "Target", "Details", "IP"])
        for row in _filtered(request)[:5000]:
            writer.writerow([
                row.created_at.isoformat(timespec="seconds"), row.user_label, row.action,
                row.target_repr, row.details, row.ip_address or "",
            ])
        return response
