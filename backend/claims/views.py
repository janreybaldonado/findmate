import re

from django.db import transaction
from django.utils import timezone
from django.conf import settings
from datetime import timedelta
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanReview, IsOsas
from audit.utils import log_action
from catalog.models import Item
from catalog.serializers import StaffItemSerializer

from .models import Claim
from .notifications import notify
from .serializers import ClaimCreateSerializer, ClaimSerializer, ScheduleSerializer, StaffClaimSerializer


# ----------------------------------------------------------------------------
# Claimant (student / faculty)
# ----------------------------------------------------------------------------
class ClaimViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [OrderingFilter]
    ordering = ["-created_at"]

    def get_queryset(self):
        return Claim.objects.filter(claimant=self.request.user).select_related("item__category", "item__location_found")

    def get_serializer_class(self):
        return ClaimCreateSerializer if self.action == "create" else ClaimSerializer

    def create(self, request, *args, **kwargs):
        ser = ClaimCreateSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        claim = ser.save()
        log_action(request, "claim.submit", claim, item=claim.item.tracking_code)
        return Response(ClaimSerializer(claim, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        claim = self.get_object()
        if not claim.is_active:
            raise ValidationError("This claim can no longer be cancelled.")
        with transaction.atomic():
            if claim.status == Claim.Status.APPROVED:
                claim.item.status = Item.Status.STORED
                claim.item.save(update_fields=["status", "updated_at"])
            claim.status = Claim.Status.CANCELLED
            claim.save(update_fields=["status", "updated_at"])
            log_action(request, "claim.cancel", claim)
        return Response(ClaimSerializer(claim, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def schedule(self, request, pk=None):
        claim = self.get_object()
        if claim.status != Claim.Status.APPROVED:
            raise ValidationError("Pickup can only be scheduled after OSAS verifies your claim.")
        ser = ScheduleSerializer(data=request.data, context={"claim": claim})
        ser.is_valid(raise_exception=True)
        claim.pickup_schedule = ser.validated_data["pickup_schedule"]
        claim.save(update_fields=["pickup_schedule", "updated_at"])
        log_action(request, "claim.schedule", claim, when=claim.pickup_schedule.isoformat())
        return Response(ClaimSerializer(claim, context={"request": request}).data)


# ----------------------------------------------------------------------------
# OSAS back-office
# ----------------------------------------------------------------------------
class StaffClaimViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = StaffClaimSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["status", "item"]
    search_fields = ["claim_code", "claimant__first_name", "claimant__last_name", "claimant__email", "item__tracking_code", "item__title"]
    ordering_fields = ["created_at", "match_score"]
    ordering = ["-created_at"]

    def get_permissions(self):
        if self.action in ("approve", "reject"):
            return [CanReview()]
        return [IsOsas()]

    def get_queryset(self):
        return Claim.objects.select_related("item__category", "item__location_found", "claimant", "reviewed_by", "released_by")

    def _out(self, claim, request):
        return Response(StaffClaimSerializer(claim, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        claim = self.get_object()
        remarks = (request.data.get("remarks") or "").strip()
        with transaction.atomic():
            claim = Claim.objects.select_for_update().select_related("item").get(pk=claim.pk)
            item = Item.objects.select_for_update().get(pk=claim.item_id)
            if claim.status != Claim.Status.PENDING:
                raise ValidationError("Only pending claims can be approved.")
            if item.status != Item.Status.STORED:
                raise ValidationError("This item is no longer in custody (already reserved, returned or disposed).")
            now = timezone.now()
            claim.status = Claim.Status.APPROVED
            claim.reviewed_by, claim.reviewed_at, claim.review_remarks = request.user, now, remarks
            claim.pickup_deadline = timezone.localdate() + timedelta(days=settings.CLAIM_PICKUP_DEADLINE_DAYS)
            claim.save()
            item.status = Item.Status.RESERVED
            item.save(update_fields=["status", "updated_at"])
            log_action(request, "claim.approve", claim, item=item.tracking_code, match_score=claim.match_score)
            # competing claims on the same item are closed - only one owner can be verified
            for other in Claim.objects.filter(item=item, status=Claim.Status.PENDING).exclude(pk=claim.pk):
                other.status = Claim.Status.REJECTED
                other.reviewed_by, other.reviewed_at = request.user, now
                other.review_remarks = "Another claim for this item was verified first."
                other.save()
                log_action(request, "claim.reject", other, reason="superseded by verified claim")
                notify(other.claimant, "Claim not verified", f"Your claim for {item.tracking_code} was not verified: {other.review_remarks}")
        notify(
            claim.claimant, "Your claim was verified",
            f"Your claim for {item.tracking_code} was verified. Open FindMate > My Claims to schedule your pickup "
            f"before {claim.pickup_deadline:%B %d, %Y} and show your claim pass (QR) with your school ID.",
        )
        return self._out(claim, request)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        claim = self.get_object()
        remarks = (request.data.get("remarks") or "").strip()
        if len(remarks) < 5:
            raise ValidationError({"remarks": "Give the claimant a reason (at least 5 characters)."})
        if claim.status != Claim.Status.PENDING:
            raise ValidationError("Only pending claims can be rejected.")
        claim.status = Claim.Status.REJECTED
        claim.reviewed_by, claim.reviewed_at, claim.review_remarks = request.user, timezone.now(), remarks
        claim.save()
        log_action(request, "claim.reject", claim, reason=remarks)
        notify(claim.claimant, "Claim not verified", f"Your claim for {claim.item.tracking_code} was not verified.\nReason: {remarks}")
        return self._out(claim, request)

    @action(detail=True, methods=["post"])
    def release(self, request, pk=None):
        """In-person hand-off after scanning the claim pass and checking the claimant's school ID."""
        claim = self.get_object()
        if str(request.data.get("id_verified")).lower() not in ("true", "1"):
            raise ValidationError({"id_verified": "Confirm that you checked the claimant's school ID."})
        with transaction.atomic():
            claim = Claim.objects.select_for_update().select_related("item").get(pk=claim.pk)
            if claim.status != Claim.Status.APPROVED:
                raise ValidationError(f"This claim cannot be released (status: {claim.get_status_display()}).")
            claim.status = Claim.Status.RELEASED
            claim.released_by, claim.released_at = request.user, timezone.now()
            claim.release_notes = (request.data.get("notes") or "").strip()
            claim.save()
            claim.item.status = Item.Status.RELEASED
            claim.item.save(update_fields=["status", "updated_at"])
            log_action(request, "claim.release", claim, item=claim.item.tracking_code)
        notify(claim.claimant, "Item released", f"{claim.item.tracking_code} was released to you. Thank you for using FindMate.")
        return self._out(claim, request)


class ScanView(APIView):
    """Resolve a scanned/typed QR or barcode: item label (FM-ITEM:..) or claim pass (FM-CLAIM:..)."""

    permission_classes = [IsOsas]

    def post(self, request):
        raw = (request.data.get("code") or "").strip()
        if not raw:
            raise ValidationError({"code": "Nothing scanned."})
        upper = raw.upper()
        kind, key = None, raw
        if upper.startswith("FM-CLAIM:"):
            kind, key = "claim", raw.split(":", 1)[1].strip()
        elif upper.startswith("FM-ITEM:"):
            kind, key = "item", raw.split(":", 1)[1].strip()
        elif re.fullmatch(r"FM-\d{4}-\d{4}", upper):
            kind, key = "item", upper

        ctx = {"request": request}
        result = None
        if kind in (None, "claim"):
            claim = Claim.objects.select_related("item__category", "item__location_found", "claimant").filter(claim_code__iexact=key).first()
            if claim:
                result = {"type": "claim", "claim": StaffClaimSerializer(claim, context=ctx).data}
        if result is None and kind in (None, "item"):
            item = Item.objects.select_related("category", "location_found", "logged_by").filter(tracking_code__iexact=key).first()
            if item:
                result = {"type": "item", "item": StaffItemSerializer(item, context=ctx).data}
        if result is None:
            log_action(request, "scan.not_found", None, code=raw[:60])
            raise NotFound("No item or claim pass matches this code.")
        log_action(request, "scan.lookup", None, kind=result["type"], code=raw[:60])
        return Response(result)
