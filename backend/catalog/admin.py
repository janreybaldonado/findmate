from django.contrib import admin

from .models import Category, Item, Location, PrivacyRule


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "is_sensitive", "retention_days")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin):
    search_fields = ("name",)


@admin.register(PrivacyRule)
class PrivacyRuleAdmin(admin.ModelAdmin):
    list_display = ("name", "pattern", "replacement", "is_active")
    list_editable = ("is_active",)


@admin.register(Item)
class ItemAdmin(admin.ModelAdmin):
    list_display = ("tracking_code", "title", "category", "date_found", "status")
    list_filter = ("status", "category")
    search_fields = ("tracking_code", "title")
    readonly_fields = ("tracking_code",)
