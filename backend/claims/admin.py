from django.contrib import admin

from .models import Claim


@admin.register(Claim)
class ClaimAdmin(admin.ModelAdmin):
    list_display = ("claim_code", "item", "claimant", "status", "match_score", "created_at")
    list_filter = ("status",)
    search_fields = ("claim_code", "item__tracking_code", "claimant__email")
    readonly_fields = ("claim_code", "match_score", "match_details")
