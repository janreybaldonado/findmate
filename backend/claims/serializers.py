from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from catalog.models import Item
from catalog.serializers import PublicItemSerializer, StaffItemSerializer

from .matching import score_claim
from .models import Claim


class ClaimCreateSerializer(serializers.ModelSerializer):
    item = serializers.PrimaryKeyRelatedField(queryset=Item.objects.select_related("category", "location_found"))

    class Meta:
        model = Claim
        fields = [
            "item", "proof_description", "proof_serial", "proof_lost_date", "proof_lost_location",
            "proof_extra", "proof_photo", "consent_given",
        ]

    def validate_proof_description(self, value):
        value = value.strip()
        if len(value) < 20:
            raise serializers.ValidationError("Please describe the item in at least 20 characters (marks, contents, condition).")
        return value

    def validate_consent_given(self, value):
        if not value:
            raise serializers.ValidationError("You must agree to the data privacy notice to submit a claim.")
        return value

    def validate_proof_lost_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date lost cannot be in the future.")
        return value

    def validate(self, attrs):
        item = attrs["item"]
        user = self.context["request"].user
        if item.status != Item.Status.STORED:
            raise serializers.ValidationError({"item": "This item is not open for claims right now."})
        if Claim.objects.filter(item=item, claimant=user, status__in=[Claim.Status.PENDING, Claim.Status.APPROVED]).exists():
            raise serializers.ValidationError({"item": "You already have an active claim for this item."})
        if attrs["proof_lost_date"] > item.date_found:
            raise serializers.ValidationError({"proof_lost_date": "The item was found before the date you say it was lost."})
        return attrs

    def create(self, validated):
        claim = Claim(claimant=self.context["request"].user, **validated)
        claim.match_score, claim.match_details = score_claim(claim.item, claim)
        claim.save()
        return claim


class ClaimSerializer(serializers.ModelSerializer):
    """Claimant's own view of a claim."""

    status_label = serializers.CharField(source="get_status_display", read_only=True)
    item = serializers.SerializerMethodField()
    claim_code = serializers.SerializerMethodField()

    class Meta:
        model = Claim
        fields = [
            "id", "status", "status_label", "item", "claim_code", "proof_description", "proof_serial",
            "proof_lost_date", "proof_lost_location", "proof_extra", "created_at", "reviewed_at",
            "review_remarks", "pickup_deadline", "pickup_schedule", "released_at",
        ]

    def get_item(self, obj):
        return PublicItemSerializer(obj.item, context=self.context).data

    def get_claim_code(self, obj):
        # the claim pass (QR) exists only once OSAS verified the claim
        return obj.claim_code if obj.status in (Claim.Status.APPROVED, Claim.Status.RELEASED) else None


class StaffClaimSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    claimant = serializers.SerializerMethodField()
    item = serializers.SerializerMethodField()
    reviewed_by_name = serializers.CharField(source="reviewed_by.display_name", default="", read_only=True)
    released_by_name = serializers.CharField(source="released_by.display_name", default="", read_only=True)
    proof_photo = serializers.SerializerMethodField()

    PROOF_FIELDS = ["proof_description", "proof_serial", "proof_lost_date", "proof_lost_location", "proof_extra", "proof_photo", "match_score", "match_details"]

    class Meta:
        model = Claim
        fields = [
            "id", "claim_code", "status", "status_label", "claimant", "item", "proof_description", "proof_serial",
            "proof_lost_date", "proof_lost_location", "proof_extra", "proof_photo", "match_score", "match_details",
            "created_at", "reviewed_by_name", "reviewed_at", "review_remarks", "pickup_deadline", "pickup_schedule",
            "released_by_name", "released_at", "release_notes",
        ]

    def get_claimant(self, obj):
        u = obj.claimant
        return {"id": u.id, "name": u.display_name, "email": u.email, "id_number": u.id_number,
                "contact_number": u.contact_number, "department": u.department, "role": u.get_role_display()}

    def get_item(self, obj):
        return StaffItemSerializer(obj.item, context=self.context).data

    def get_proof_photo(self, obj):
        if not obj.proof_photo:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.proof_photo.url) if request else obj.proof_photo.url

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.is_authenticated and not request.user.can_review:
            # least privilege: security officers verify identity at hand-off, not the ownership proof
            for f in self.PROOF_FIELDS:
                data[f] = None
        return data


class ScheduleSerializer(serializers.Serializer):
    pickup_schedule = serializers.DateTimeField()

    def validate_pickup_schedule(self, value):
        claim = self.context["claim"]
        now = timezone.now()
        local = timezone.localtime(value)
        if value <= now:
            raise serializers.ValidationError("Choose a time in the future.")
        if claim.pickup_deadline and local.date() > claim.pickup_deadline:
            raise serializers.ValidationError(f"Pickup must be on or before {claim.pickup_deadline:%B %d, %Y}.")
        if local.weekday() >= 5:
            raise serializers.ValidationError("OSAS is open Monday to Friday only.")
        if not (settings.OFFICE_OPEN_HOUR <= local.hour < settings.OFFICE_CLOSE_HOUR):
            raise serializers.ValidationError(
                f"Pickup hours are {settings.OFFICE_OPEN_HOUR}:00 to {settings.OFFICE_CLOSE_HOUR}:00."
            )
        return value
