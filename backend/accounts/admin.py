from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class FindMateUserAdmin(UserAdmin):
    list_display = ("email", "first_name", "last_name", "role", "id_number", "is_active")
    list_filter = ("role", "is_active", "is_superuser")
    search_fields = ("email", "first_name", "last_name", "id_number")
    ordering = ("email",)
    fieldsets = UserAdmin.fieldsets + (
        ("FindMate", {"fields": ("role", "id_number", "contact_number", "department")}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("FindMate", {"fields": ("email", "role", "id_number", "contact_number", "department")}),
    )
