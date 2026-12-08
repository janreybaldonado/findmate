import csv
from collections import defaultdict
from datetime import timedelta
from statistics import mean

from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanReview, IsOsas
from audit.models import AuditLog
from audit.utils import log_action

from .filters import PublicItemFilter, StaffItemFilter
from .models import Category, Item, Location
from .serializers import (
    CategorySerializer, LocationSerializer, PublicItemSerializer, StaffItemSerializer,
)


# ----------------------------------------------------------------------------
# Public (no login): masked catalog
# ----------------------------------------------------------------------------
class PublicItemViewSet(viewsets.ReadOnlyModelViewSet):
    authentication_classes = []  # a stale token must never break the public catalog
    permission_classes = [AllowAny]
    serializer_class = PublicItemSerializer
    filterset_class = PublicItemFilter
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    ordering_fields = ["date_found", "created_at"]
    ordering = ["-date_found", "-id"]

    def get_queryset(self):
        return Item.objects.filter(status__in=[Item.Status.STORED, Item.Status.RESERVED]).select_related(
            "category", "location_found"
        )


class CategoryListView(viewsets.ReadOnlyModelViewSet):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = CategorySerializer
    queryset = Category.objects.all()
    pagination_class = None
    filter_backends = []


class LocationListView(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsOsas]
    serializer_class = LocationSerializer
    queryset = Location.objects.all()
    pagination_class = None
    filter_backends = []


# ----------------------------------------------------------------------------
# Staff: item logging
# ----------------------------------------------------------------------------
class StaffSearchFilter(SearchFilter):
    """Security officers cannot search by private fields (serial, marks, notes)."""

    def get_search_fields(self, view, request):
        fields = ["tracking_code", "title", "brand", "color", "description", "category__name", "location_found__name"]
        if request.user.can_review:
            fields += ["serial_number", "identifying_marks", "surrendered_by_name"]
        return fields


class StaffItemViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [IsOsas]
    serializer_class = StaffItemSerializer
    filterset_class = StaffItemFilter
    filter_backends = [DjangoFilterBackend, StaffSearchFilter, OrderingFilter]
    ordering_fields = ["date_found", "created_at", "tracking_code"]
    ordering = ["-created_at", "-id"]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    # items are never deleted - they are disposed, so the audit trail stays complete

    def get_queryset(self):
        return Item.objects.select_related("category", "location_found", "logged_by")

    def perform_create(self, serializer):
        item = serializer.save(logged_by=self.request.user)
        log_action(self.request, "item.create", item, category=item.category.name)

    def perform_update(self, serializer):
        if serializer.instance.status in (Item.Status.RELEASED, Item.Status.DISPOSED):
            raise ValidationError("Closed items (returned or disposed) can no longer be edited.")
        item = serializer.save()
        log_action(self.request, "item.update", item, fields=sorted(serializer.validated_data.keys()))


# ----------------------------------------------------------------------------
# Retention tracker + disposal (Specific Objective 4)
# ----------------------------------------------------------------------------
class RetentionView(APIView):
    permission_classes = [IsOsas]

    def get(self, request):
        from django.conf import settings

        stored = list(Item.objects.filter(status=Item.Status.STORED).select_related("category", "location_found", "logged_by"))
        overdue = [i for i in stored if i.retention_status == "overdue"]
        due_soon = [i for i in stored if i.retention_status == "due_soon"]
        scope = request.query_params.get("scope", "attention")
        picked = {"overdue": overdue, "due_soon": due_soon, "all": stored}.get(scope, overdue + due_soon)
        picked = sorted(picked, key=lambda i: i.retention_due_date)
        return Response({
            "warning_days": settings.RETENTION_WARNING_DAYS,
            "summary": {
                "in_custody": len(stored), "overdue": len(overdue), "due_soon": len(due_soon),
                "on_hold": Item.objects.filter(status=Item.Status.RESERVED).count(),
                "disposed_total": Item.objects.filter(status=Item.Status.DISPOSED).count(),
            },
            "policy": CategorySerializer(Category.objects.all(), many=True).data,
            "items": StaffItemSerializer(picked, many=True, context={"request": request}).data,
        })


class DisposeView(APIView):
    """Bulk-dispose items that reached their institutional retention limit."""

    permission_classes = [CanReview]

    def post(self, request):
        ids = request.data.get("item_ids") or []
        method = request.data.get("method")
        remarks = (request.data.get("remarks") or "").strip()
        if not isinstance(ids, list) or not ids:
            raise ValidationError({"item_ids": "Select at least one item."})
        if method not in Item.DisposalMethod.values:
            raise ValidationError({"method": "Choose a valid disposal method."})
        if len(remarks) < 5:
            raise ValidationError({"remarks": "Remarks are required (e.g. memo / receiving office / reference no.)."})

        items = list(Item.objects.filter(pk__in=ids).select_related("category"))
        if len(items) != len(set(ids)):
            raise ValidationError({"item_ids": "One or more items were not found."})
        problems = []
        for it in items:
            if it.status != Item.Status.STORED:
                problems.append(f"{it.tracking_code}: not in custody ({it.get_status_display()}).")
            elif it.retention_status != "overdue":
                problems.append(f"{it.tracking_code}: retention period not yet reached (due {it.retention_due_date}).")
            elif it.claims.filter(status="pending").exists():
                problems.append(f"{it.tracking_code}: has a pending claim - resolve it first.")
        if problems:
            raise ValidationError({"detail": problems})

        today = timezone.localdate()
        with transaction.atomic():
            for it in items:
                it.status = Item.Status.DISPOSED
                it.disposed_on = today
                it.disposal_method = method
                it.disposal_remarks = remarks
                it.disposed_by = request.user
                it.save()
                log_action(request, "item.dispose", it, method=method, remarks=remarks)
        return Response({"disposed": len(items)}, status=status.HTTP_200_OK)


class DisposalReportCsvView(APIView):
    """Disposal report generator: ?type=pending (items due for disposal) or ?type=disposed (history)."""

    permission_classes = [CanReview]

    def get(self, request):
        kind = request.query_params.get("type", "pending")
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="findmate_disposal_{kind}_{timezone.localdate()}.csv"'
        w = csv.writer(response)
        if kind == "disposed":
            qs = Item.objects.filter(status=Item.Status.DISPOSED).select_related("category", "location_found", "disposed_by")
            df, dt = parse_date(request.query_params.get("date_from", "") or ""), parse_date(request.query_params.get("date_to", "") or "")
            if df:
                qs = qs.filter(disposed_on__gte=df)
            if dt:
                qs = qs.filter(disposed_on__lte=dt)
            w.writerow(["Tracking code", "Item", "Category", "Location found", "Date found", "Disposed on", "Method", "Authorized by", "Remarks"])
            for i in qs.order_by("-disposed_on"):
                w.writerow([i.tracking_code, i.title, i.category.name, i.location_found.name, i.date_found, i.disposed_on,
                            i.get_disposal_method_display(), i.disposed_by.display_name if i.disposed_by else "", i.disposal_remarks])
        else:
            w.writerow(["Tracking code", "Item", "Category", "Location found", "Date found", "Retention (days)", "Due date", "Days overdue", "Storage location"])
            stored = Item.objects.filter(status=Item.Status.STORED).select_related("category", "location_found")
            for i in sorted((x for x in stored if x.retention_status == "overdue"), key=lambda x: x.retention_due_date):
                w.writerow([i.tracking_code, i.title, i.category.name, i.location_found.name, i.date_found,
                            i.retention_days, i.retention_due_date, -i.days_until_due, i.storage_location])
        return response


# ----------------------------------------------------------------------------
# Dashboard
# ----------------------------------------------------------------------------
def _hours(delta):
    return delta.total_seconds() / 3600


class DashboardView(APIView):
    permission_classes = [IsOsas]

    def get(self, request):
        from claims.models import Claim

        today = timezone.localdate()
        items = list(Item.objects.select_related("category"))
        by_status = defaultdict(int)
        for i in items:
            by_status[i.status] += 1
        total = len(items)
        released = by_status[Item.Status.RELEASED]

        stored = [i for i in items if i.status == Item.Status.STORED]
        overdue = sum(1 for i in stored if i.retention_status == "overdue")
        due_soon = sum(1 for i in stored if i.retention_status == "due_soon")

        claims = list(Claim.objects.all())
        reviewed = [_hours(c.reviewed_at - c.created_at) for c in claims if c.reviewed_at]
        done = [_hours(c.released_at - c.created_at) for c in claims if c.released_at]

        cat = defaultdict(lambda: {"total": 0, "returned": 0})
        for i in items:
            cat[i.category.name]["total"] += 1
            if i.status == Item.Status.RELEASED:
                cat[i.category.name]["returned"] += 1

        weeks = []
        monday = today - timedelta(days=today.weekday())
        for k in range(7, -1, -1):
            start = monday - timedelta(weeks=k)
            end = start + timedelta(days=6)
            weeks.append({
                "label": start.strftime("%b %d"),
                "found": sum(1 for i in items if start <= i.date_found <= end),
                "returned": sum(1 for c in claims if c.released_at and start <= timezone.localtime(c.released_at).date() <= end),
            })

        recent = AuditLog.objects.all()[:8]
        return Response({
            "totals": {
                "logged": total, "in_custody": by_status[Item.Status.STORED], "reserved": by_status[Item.Status.RESERVED],
                "returned": released, "disposed": by_status[Item.Status.DISPOSED],
                "recovery_rate": round(released / total * 100, 1) if total else 0.0,
            },
            "claims": {
                "pending": sum(1 for c in claims if c.status == "pending"),
                "awaiting_pickup": sum(1 for c in claims if c.status == "approved"),
                "avg_review_hours": round(mean(reviewed), 1) if reviewed else None,
                "avg_release_hours": round(mean(done), 1) if done else None,
            },
            "retention": {"overdue": overdue, "due_soon": due_soon},
            "by_category": sorted(({"name": k, **v} for k, v in cat.items()), key=lambda r: -r["total"]),
            "weekly": weeks,
            "recent_activity": [
                {"id": r.id, "created_at": r.created_at, "user": r.user_label, "action": r.action, "target": r.target_repr}
                for r in recent
            ],
        })
