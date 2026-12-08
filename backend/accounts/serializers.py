from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="display_name", read_only=True)
    is_osas = serializers.BooleanField(read_only=True)
    can_review = serializers.BooleanField(read_only=True)
    can_manage_users = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "email", "first_name", "last_name", "full_name", "role", "id_number",
            "contact_number", "department", "is_osas", "can_review", "can_manage_users",
        ]
        read_only_fields = ["id", "email", "role"]


class RegisterSerializer(serializers.ModelSerializer):
    """Public self-registration: students and faculty only. Staff accounts are made by an admin."""

    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=[User.Role.STUDENT, User.Role.FACULTY], default=User.Role.STUDENT)

    class Meta:
        model = User
        fields = ["email", "password", "first_name", "last_name", "role", "id_number", "contact_number", "department"]
        extra_kwargs = {"first_name": {"required": True}, "last_name": {"required": True}, "id_number": {"required": True}}

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        probe = User(email=attrs["email"], first_name=attrs.get("first_name", ""), last_name=attrs.get("last_name", ""))
        validate_password(attrs["password"], probe)
        return attrs

    def create(self, validated):
        password = validated.pop("password")
        user = User(username=validated["email"], **validated)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    password = serializers.CharField(write_only=True)


class AdminUserSerializer(serializers.ModelSerializer):
    """Used by system admins to create/manage any account (incl. OSAS staff and security)."""

    password = serializers.CharField(write_only=True, required=False, min_length=8)
    full_name = serializers.CharField(source="display_name", read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "email", "first_name", "last_name", "full_name", "role", "id_number",
            "contact_number", "department", "is_active", "date_joined", "password",
        ]
        read_only_fields = ["id", "date_joined"]

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, validated):
        password = validated.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Password is required for new accounts."})
        validate_password(password)
        user = User(username=validated["email"], **validated)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated):
        password = validated.pop("password", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        if password:
            validate_password(password, instance)
            instance.set_password(password)
        instance.save()
        return instance
