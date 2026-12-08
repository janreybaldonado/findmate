from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = ["id", "created_at", "user_label", "action", "target_type", "target_id", "target_repr", "details", "ip_address"]
