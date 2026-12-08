from rest_framework import serializers

from .models import Category, Item, Location
from .privacy import apply_privacy_rules, load_rules

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "is_sensitive", "retention_days"]


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ["id", "name"]


def _rules(serializer):
    ctx = serializer.context
    if "_privacy_rules" not in ctx:
        ctx["_privacy_rules"] = load_rules()
    return ctx["_privacy_rules"]


def public_title(item, rules):
    if item.category.is_sensitive:
        return f"{item.category.name} (details withheld)"
    return apply_privacy_rules(item.title, rules)


def public_photo_visible(item):
    return bool(item.photo) and item.photo_public and not item.category.is_sensitive


class PublicItemSerializer(serializers.ModelSerializer):
    """Conservative public view; identifying attributes and exact locations stay private."""

    title = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    category = CategorySerializer(read_only=True)
    location_found = serializers.SerializerMethodField()
    color = serializers.SerializerMethodField()
    brand = serializers.SerializerMethodField()
    photo = serializers.SerializerMethodField()
    has_serial_number = serializers.SerializerMethodField()
    has_identifying_marks = serializers.SerializerMethodField()
    days_in_custody = serializers.IntegerField(read_only=True)
    claimable = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Item
        fields = [
            "id", "tracking_code", "title", "category", "color", "brand", "description", "location_found",
            "date_found", "photo", "has_serial_number", "has_identifying_marks", "days_in_custody",
            "status", "status_label", "claimable",
        ]

    def get_title(self, obj):
        return public_title(obj, _rules(self))

    def get_location_found(self, obj):
        return "Campus"

    def get_color(self, obj):
        return ""

    def get_brand(self, obj):
        return ""

    def get_description(self, obj):
        if obj.category.is_sensitive:
            return ""
        return apply_privacy_rules(obj.description, _rules(self))

    def get_photo(self, obj):
        if not public_photo_visible(obj):
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(obj.photo.url) if request else obj.photo.url

    def get_has_serial_number(self, obj):
        return bool(obj.serial_number)

    def get_has_identifying_marks(self, obj):
        return bool(obj.identifying_marks)

    def get_claimable(self, obj):
        return obj.status == Item.Status.STORED


class StaffItemSerializer(serializers.ModelSerializer):
    """Full record for OSAS back-office. Security officers get private fields blanked."""

    category_name = serializers.CharField(source="category.name", read_only=True)
    category_is_sensitive = serializers.BooleanField(source="category.is_sensitive", read_only=True)
    location_name = serializers.CharField(source="location_found.name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    logged_by_name = serializers.CharField(source="logged_by.display_name", read_only=True, default="")
    public_title = serializers.SerializerMethodField()
    public_description = serializers.SerializerMethodField()
    retention_days = serializers.IntegerField(read_only=True)
    retention_due_date = serializers.DateField(read_only=True)
    days_until_due = serializers.IntegerField(read_only=True)
    days_in_custody = serializers.IntegerField(read_only=True)
    retention_status = serializers.CharField(read_only=True)
    pending_claims = serializers.SerializerMethodField()
    PRIVATE_FIELDS = ("serial_number", "identifying_marks", "private_notes", "surrendered_by_name", "surrendered_by_contact")

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        if request and request.user.is_authenticated and not request.user.can_review:
            for name in self.PRIVATE_FIELDS:
                fields[name].read_only = True
        return fields

    class Meta:
        model = Item
        fields = [
            "id", "tracking_code", "title", "category", "category_name", "category_is_sensitive", "color", "brand",
            "description", "location_found", "location_name", "date_found", "photo", "photo_public",
            "serial_number", "identifying_marks", "private_notes", "storage_location",
            "surrendered_by_name", "surrendered_by_contact", "status", "status_label",
            "logged_by_name", "created_at", "updated_at", "public_title", "public_description",
            "retention_days", "retention_due_date", "days_until_due", "days_in_custody", "retention_status",
            "disposed_on", "disposal_method", "disposal_remarks", "pending_claims",
        ]
        read_only_fields = ["tracking_code", "status", "created_at", "updated_at", "disposed_on", "disposal_method", "disposal_remarks"]

    def get_public_title(self, obj):
        return public_title(obj, _rules(self))

    def get_public_description(self, obj):
        return "" if obj.category.is_sensitive else apply_privacy_rules(obj.description, _rules(self))

    def get_pending_claims(self, obj):
        return obj.claims.filter(status="pending").count()

    def validate_date_found(self, value):
        from django.utils import timezone
        if value > timezone.localdate():
            raise serializers.ValidationError("Date found cannot be in the future.")
        return value

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.is_authenticated and not request.user.can_review:
            for f in self.PRIVATE_FIELDS:
                data[f] = ""
        return data
